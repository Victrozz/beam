import { DurableObject } from 'cloudflare:workers';
import { generateVapidKeys, sendPush } from './push.js';

const TTL_MS = 24 * 3600 * 1000;      // items vanish after a day
const CHUNK = 1024 * 1024;            // SQLite rows max out at 2 MB
const MAX_SIZE = 50 * 1024 * 1024;
const MAX_TEXT = 100 * 1024;
const PAIR_MS = 10 * 60 * 1000;
const INVITE_MS = 14 * 24 * 3600 * 1000;
const INVITE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I to misread
const DEVICES = ['phone', 'laptop'];
const RELEASES = 'https://github.com/Victrozz/beam/releases'; // where laptops get new versions
const LANGS = ['es', 'en'];           // the first one is everyone's until they switch
const ANY = 'any';                    // to_dev of things sent to a friend: they reach all their devices

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
  },
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const hex = (bytes) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const newId = () => hex(crypto.getRandomValues(new Uint8Array(9)));
const sha256 = async (s) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const inviteCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => INVITE_ABC[b % 32]).join('');
const cleanInvite = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const PUSH = {
  es: { laptop: 'Desde tu portátil', from: n => `De ${n}`, items: n => `${n} cosas`, test: 'Las notificaciones funcionan 🎉', ask: n => `Solicitud de amistad de ${n}`, answer: 'Toca para responder' },
  en: { laptop: 'From your laptop', from: n => `From ${n}`, items: n => `${n} items`, test: 'Notifications work 🎉', ask: n => `Friend request from ${n}`, answer: 'Tap to answer' },
};
// How a laptop says it's doing (desktop/health.js). Only the fields we know, in the shape they should have: it comes from
// someone else's laptop and ends up on the owner's screen.
function cleanHealth(r) {
  const n = (x, max = 1e6) => (Number.isFinite(x) ? Math.max(0, Math.min(max, Math.round(x))) : 0), s = (x, ok) => (typeof x === 'string' && ok.test(x) ? x : '');
  return {
    windows: s(r.windows, /^\d{1,5}(\.\d{1,6}){1,3}$/), ram: n(r.ram, 4096), cores: n(r.cores, 1024), graphics: s(r.graphics, /^(auto|full|light)$/),
    light: r.light === true, pop: r.pop === true, notices: r.notices === true, version: s(r.version, VERSION),
    drags: n(r.drags), late: n(r.late), up: n(r.up), drops: n(r.drops), window: n(r.window), ms: n(r.ms, 6e5), slowest: n(r.slowest, 6e5),
    errors: (Array.isArray(r.errors) ? r.errors : []).slice(0, 8).map(e => ({ at: s(e?.at, /^[\w-]{1,20}\.js:\d{1,5}$/), what: String(e?.what || '').replace(/[^\x20-\x7e…]/g, '').slice(0, 140), n: n(e?.n, 999) })).filter(e => e.what),
    day: today(),
  };
}
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(-[a-z0-9.]{1,12})?$/;
const today = () => Math.floor(Date.now() / 864e5);
const HEALTH_DAYS = 30;
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40);

function sameSecret(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// One instance holds everything: users, items, file chunks, push subscriptions, laptop sockets.
// Everyone on the server sees everyone's name, but things only go between friends. Friends come in pairs: an invite
// connects whoever made it with whoever uses it, and anyone else takes a request that the other one accepts.
export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY, dir TEXT NOT NULL, kind TEXT NOT NULL, name TEXT, mime TEXT,
        size INTEGER NOT NULL DEFAULT 0, text TEXT, created INTEGER NOT NULL, delivered INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS chunks (id TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, idx));
      CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tokens (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, by_user TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS requests (a TEXT NOT NULL, b TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS pairs (code TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL);
    `);
    this.addColumns('items', ['from_user', 'to_user', 'from_dev', 'to_dev', 'phone_got']);
    this.addColumns('subs', ['user_id']);
    this.addColumns('users', ['lang', 'version', 'health']);
    // Laptop keepalives are answered without waking the object up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { await this.adoptOwner(); this.splitFriends(); });
  }

  addColumns(table, cols) {
    const have = new Set(this.sql.exec(`PRAGMA table_info(${table})`).toArray().map(c => c.name));
    for (const c of cols) if (!have.has(c)) this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${c} TEXT`);
  }

  // Beam started single-user with one shared TOKEN. That key becomes the first account, so
  // devices paired before friends existed keep working and everything they had is theirs.
  async adoptOwner() {
    if (!this.env.TOKEN) return;
    const hash = await sha256(this.env.TOKEN);
    this.owner = this.sql.exec('SELECT user_id FROM tokens WHERE hash = ?', hash).toArray()[0]?.user_id;
    if (this.owner) return;
    const id = this.owner = newId();
    this.sql.exec('INSERT INTO users (id, name, created) VALUES (?, ?, ?)', id, cleanName(this.env.OWNER_NAME) || 'Me', Date.now());
    this.sql.exec('INSERT INTO tokens (hash, user_id, created) VALUES (?, ?, ?)', hash, id, Date.now());
    this.sql.exec(`UPDATE items SET from_user = ?, to_user = ?, to_dev = substr(dir, 4),
      from_dev = CASE dir WHEN 'to_phone' THEN 'laptop' ELSE 'phone' END WHERE to_user IS NULL`, id, id);
    this.sql.exec('UPDATE subs SET user_id = ? WHERE user_id IS NULL', id);
  }

  // Up to 3.2 everyone on the server was friends with everyone. Who invited whom wasn't kept, so the accounts from
  // then stay friends with the owner only, who can connect them in the friends manager.
  splitFriends() {
    if (!this.owner || this.kvGet('friends')) return;
    for (const u of this.sql.exec('SELECT id FROM users WHERE id != ? ORDER BY created', this.owner).toArray()) this.link(this.owner, u.id);
    this.kvSet('friends', '1');
  }

  link(x, y) {
    this.unlink(x, y);
    for (const [a, b] of [[x, y], [y, x]]) this.sql.exec('INSERT INTO friends (a, b, created) VALUES (?, ?, ?)', a, b, Date.now());
  }
  unlink(x, y) { // also drops a request between them that nobody answered
    for (const t of ['friends', 'requests']) this.sql.exec(`DELETE FROM ${t} WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)`, x, y, y, x);
  }

  kvGet(k) { return this.sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray()[0]?.v; }
  kvSet(k, v) { this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, v); }

  async vapid() {
    const stored = this.kvGet('vapid');
    if (stored) return JSON.parse(stored);
    const keys = await generateVapidKeys();
    this.kvSet('vapid', JSON.stringify(keys));
    return keys;
  }

  async userFor(token) {
    if (!token) return null;
    const id = this.sql.exec('SELECT user_id FROM tokens WHERE hash = ?', await sha256(token)).toArray()[0]?.user_id;
    return id ? this.account(id) : null;
  }
  account(id) {
    const u = this.sql.exec('SELECT id, name, lang FROM users WHERE id = ?', id).toArray()[0];
    return u && { ...u, lang: u.lang || LANGS[0] };
  }

  async issueToken(userId) {
    const token = hex(crypto.getRandomValues(new Uint8Array(24)));
    this.sql.exec('INSERT INTO tokens (hash, user_id, created) VALUES (?, ?, ?)', await sha256(token), userId, Date.now());
    return token;
  }

  // Codes are guessable one at a time, so wrong guesses from anyone count against one shared budget.
  tooManyFails() {
    const f = JSON.parse(this.kvGet('fails') || '{"n":0,"since":0}');
    return Date.now() - f.since < 10 * 60 * 1000 && f.n >= 30;
  }
  fail(msg) {
    let f = JSON.parse(this.kvGet('fails') || '{"n":0,"since":0}');
    if (Date.now() - f.since >= 10 * 60 * 1000) f = { n: 0, since: Date.now() };
    f.n++;
    this.kvSet('fails', JSON.stringify(f));
    return json({ error: msg }, 400);
  }

  // Saying no before reading an upload breaks the next request on the same connection, so the rest is read and dropped.
  async fetch(req) {
    const res = await this.handle(req);
    if (req.body && !req.bodyUsed) await req.body.pipeTo(new WritableStream()).catch(() => {});
    return res;
  }

  async handle(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    const m = req.method;

    // Unauthenticated: the VAPID public key, invites and pairing codes.
    if (path === '/api/vapid') return json({ publicKey: (await this.vapid()).publicKey });
    if (path === '/api/pair/claim' && m === 'POST') return this.claimPair(req);
    if (path === '/api/join' && m === 'POST') return this.join(req);
    if (path === '/api/released' && m === 'POST') return this.released();
    const invMatch = path.match(/^\/api\/invites\/([A-Za-z0-9-]+)$/);
    if (invMatch && m === 'GET') {
      if (this.tooManyFails()) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
      const inv = this.sql.exec('SELECT u.name FROM invites i JOIN users u ON u.id = i.by_user WHERE i.code = ? AND i.expires > ?',
        cleanInvite(invMatch[1]), Date.now()).toArray()[0];
      return inv ? json({ from: inv.name }) : this.fail('This invite has expired or was already used. Ask for a new one.');
    }

    const me = await this.userFor((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('t'));
    if (!me) return json({ error: 'unauthorized' }, 401);

    if (path === '/api/ws') {
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426);
      const [client, server] = Object.values(new WebSocketPair());
      // An open phone app is connected too, so things and "writing…" show up at once; only a laptop gets versions.
      const dev = url.searchParams.get('dev') === 'phone' ? 'phone' : 'laptop';
      this.ctx.acceptWebSocket(server, [dev, `${dev}:${me.id}`]);
      const version = dev === 'laptop' && this.kvGet('release'); // a laptop that was off or asleep missed the announcement
      if (version) server.send(JSON.stringify({ type: 'update', version }));
      return new Response(null, { status: 101, webSocket: client });
    }
    if (path === '/api/me') {
      if (m === 'POST') {
        const body = await req.json().catch(() => ({}));
        if (LANGS.includes(body.lang)) {
          this.sql.exec('UPDATE users SET lang = ? WHERE id = ?', body.lang, me.id);
          this.friendsChanged(me.id); // the laptop switches too when it's changed on the phone
          return json(this.account(me.id));
        }
        const name = cleanName(body.name);
        if (!name) return json({ error: 'Type a name' }, 400);
        this.sql.exec('UPDATE users SET name = ? WHERE id = ?', name, me.id);
        me.name = name;
        this.friendsChanged();
      }
      return json(me);
    }
    if (path === '/api/friends' && m === 'GET') return json(this.friends(me));
    const friendMatch = path.match(/^\/api\/friends\/([0-9a-f]+)$/);
    if (friendMatch && m === 'POST') return this.askFriend(me, friendMatch[1], url.origin);
    if (friendMatch && m === 'DELETE') { // stops being friends, takes back a request or says no to one
      this.unlink(me.id, friendMatch[1]);
      this.friendsChanged(me.id, friendMatch[1]);
      return json({ ok: true });
    }
    if (path === '/api/people/link' && m === 'POST') {
      if (me.id !== this.owner) return json({ error: 'Only the owner can do that' }, 403);
      const { a, b, on } = await req.json().catch(() => ({}));
      if (a === b || !this.isUser(a) || !this.isUser(b)) return json({ error: 'Those two can\'t be connected' }, 400);
      if (on) this.link(a, b); else this.unlink(a, b);
      this.friendsChanged(a, b);
      return json({ ok: true });
    }
    if (path === '/api/invites' && m === 'POST') {
      const code = inviteCode();
      this.sql.exec('INSERT INTO invites (code, by_user, expires) VALUES (?, ?, ?)', code, me.id, Date.now() + INVITE_MS);
      await this.armCleanup();
      return json({ code, url: `${url.origin}/join?c=${code}`, expires: Date.now() + INVITE_MS });
    }
    if (path === '/api/pair/start' && m === 'POST') {
      let code;
      do code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
      while (this.sql.exec('SELECT 1 FROM pairs WHERE code = ?', code).toArray().length);
      this.sql.exec('DELETE FROM pairs WHERE user_id = ?', me.id);
      this.sql.exec('INSERT INTO pairs (code, user_id, expires) VALUES (?, ?, ?)', code, me.id, Date.now() + PAIR_MS);
      await this.armCleanup();
      return json({ code, expires: Date.now() + PAIR_MS });
    }
    if (path === '/api/subscribe' && m === 'POST') {
      const { subscription } = await req.json();
      if (!subscription?.endpoint || !subscription?.keys?.p256dh) return json({ error: 'bad subscription' }, 400);
      this.sql.exec('INSERT OR REPLACE INTO subs (endpoint, json, user_id) VALUES (?, ?, ?)', subscription.endpoint, JSON.stringify(subscription), me.id);
      return json({ ok: true });
    }
    if (path === '/api/test-push' && m === 'POST') {
      const sent = await this.pushTo(me.id, { title: 'Beam', body: PUSH[me.lang].test }, url.origin);
      return json({ sent });
    }
    if (path === '/api/health' && m === 'POST') {
      // The last report of theirs, over the one before. Null when they turn it off in Settings: then there's none.
      const text = await req.text();
      let report;
      try { report = text.length < 8000 ? JSON.parse(text) : undefined; } catch {}
      if (report === undefined || typeof report !== 'object' || Array.isArray(report)) return json({ error: 'bad report' }, 400);
      this.sql.exec('UPDATE users SET health = ? WHERE id = ?', report && JSON.stringify(cleanHealth(report)), me.id);
      if (me.id !== this.owner) this.tell(this.owner, { type: 'presence' });
      await this.armCleanup();
      return json({ ok: true });
    }
    if (path === '/api/status' && m === 'GET') {
      return json({
        me,
        subs: this.subCount(me.id),
        devices: this.sql.exec('SELECT COUNT(*) AS n FROM tokens WHERE user_id = ?', me.id).one().n,
        laptopOnline: this.laptopOnline(me.id),
        friends: this.friends(me),
        owner: me.id === this.owner,
        people: this.people(me),
      });
    }
    if (path === '/api/send' && m === 'POST') return this.receive(req, url, me);
    if (path === '/api/items' && m === 'GET') {
      // The phone's feed: what reached this user's phone, and what their phone sent.
      // Things from friends also wait for the laptop, so the phone having them is noted apart from the laptop's ack.
      this.tellGot(this.sql.exec('UPDATE items SET phone_got = 1 WHERE to_user = ? AND to_dev = ? AND phone_got IS NULL RETURNING id, from_user, delivered', me.id, ANY).toArray().filter(i => !i.delivered));
      return json(this.sql.exec(`
        SELECT i.id, i.kind, i.name, i.mime, i.size, i.text, i.created, (i.delivered OR i.phone_got IS NOT NULL) AS delivered,
          i.from_user, i.to_user, i.from_dev, i.to_dev, f.name AS from_name, t.name AS to_name
        FROM items i LEFT JOIN users f ON f.id = i.from_user LEFT JOIN users t ON t.id = i.to_user
        WHERE (i.to_user = ? AND i.to_dev IN ('phone', '${ANY}')) OR (i.from_user = ? AND i.from_dev = 'phone')
        ORDER BY i.created DESC LIMIT 60`, me.id, me.id).toArray()
        .map(i => {
          const incoming = i.to_user === me.id && i.to_dev !== 'laptop';
          return { ...i, incoming, dir: incoming ? 'to_phone' : 'to_laptop' };
        }));
    }
    if (path === '/api/pending' && m === 'GET') {
      this.noteVersion(me.id, req.headers.get('x-beam')); // only laptops ask for this, each time they connect
      return json(this.sql.exec(`
        SELECT i.id, i.kind, i.name, i.mime, i.size, i.text, i.created, i.from_user, i.from_dev, f.name AS from_name
        FROM items i LEFT JOIN users f ON f.id = i.from_user
        WHERE i.to_user = ? AND i.to_dev IN ('laptop', '${ANY}') AND i.delivered = 0 ORDER BY i.created`, me.id).toArray());
    }

    const itemMatch = path.match(/^\/api\/items\/([0-9a-f]+)(\/ack)?$/);
    if (itemMatch) {
      const [, id, ack] = itemMatch;
      const item = this.sql.exec('SELECT * FROM items WHERE id = ? AND (to_user = ? OR from_user = ?)', id, me.id, me.id).toArray()[0];
      if (!item) return json({ error: 'not found' }, 404);
      if (ack && m === 'POST') {
        if (item.to_user === me.id) {
          this.sql.exec('UPDATE items SET delivered = 1 WHERE id = ?', id);
          if (item.to_dev === ANY && !item.delivered && item.phone_got === null) this.tellGot([item]);
        }
        return json({ ok: true });
      }
      if (m === 'DELETE') {
        this.sql.exec('DELETE FROM chunks WHERE id = ?', id);
        this.sql.exec('DELETE FROM items WHERE id = ?', id);
        return json({ ok: true });
      }
      if (m === 'GET') {
        if (item.kind === 'text') return new Response(item.text, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
        const body = new Uint8Array(item.size);
        let o = 0;
        for (const row of this.sql.exec('SELECT data FROM chunks WHERE id = ? ORDER BY idx', id)) {
          const part = new Uint8Array(row.data);
          body.set(part, o);
          o += part.length;
        }
        return new Response(body, {
          headers: {
            'content-type': item.mime || 'application/octet-stream',
            'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(item.name || 'file')}`,
          },
        });
      }
    }
    return json({ error: 'not found' }, 404);
  }

  // GitHub calls this when it has published a version, and every connected laptop is told to go and get it. Anyone can
  // call it, because it believes nobody: it looks up the latest version itself, and laptops check what they download.
  async released() {
    if (Date.now() - (this.lookedAt || 0) < 5000) return json({ version: this.kvGet('release') || null });
    this.lookedAt = Date.now();
    const yml = await fetch(`${this.env.RELEASES || RELEASES}/latest/download/latest.yml`, { signal: AbortSignal.timeout(10000) })
      .then(r => (r.ok ? r.text() : ''), () => '');
    const version = yml.match(/^version: *(\d+\.\d+\.\d+)\s*$/m)?.[1];
    if (!version) return json({ error: 'Couldn\'t read the latest version' }, 502);
    if (version !== this.kvGet('release')) {
      this.kvSet('release', version);
      for (const ws of this.ctx.getWebSockets('laptop')) try { ws.send(JSON.stringify({ type: 'update', version })); } catch {}
    }
    return json({ version });
  }

  subCount(userId) { return this.sql.exec('SELECT COUNT(*) AS n FROM subs WHERE user_id = ?', userId).one().n; }
  // Tells whoever sent these that they've arrived, so what was waiting gets its second check. Once per thing, on the first of
  // the friend's devices to have it: when it arrived, never which device. (4.0 listens for this; older laptops ignore it.)
  tellGot(items) {
    const byUser = new Map();
    for (const i of items) if (i.from_user) byUser.set(i.from_user, [...(byUser.get(i.from_user) || []), i.id]);
    for (const [user, ids] of byUser) this.tell(user, { type: 'got', ids });
  }

  // Every device this person has open right now. Says whether there was one.
  tell(userId, message) {
    const sockets = [...this.ctx.getWebSockets(`laptop:${userId}`), ...this.ctx.getWebSockets(`phone:${userId}`)];
    for (const ws of sockets) try { ws.send(JSON.stringify(message)); } catch {}
    return sockets.length > 0;
  }

  laptopOnline(userId) { return this.ctx.getWebSockets(`laptop:${userId}`).length > 0; }

  // Only names: which devices a friend has, and whether they're on, is nobody else's business.
  friends(me) {
    return this.sql.exec('SELECT u.id, u.name FROM friends f JOIN users u ON u.id = f.b WHERE f.a = ? ORDER BY f.created, u.created', me.id).toArray();
  }

  isUser(id) { return this.sql.exec('SELECT 1 FROM users WHERE id = ?', String(id)).toArray().length > 0; }

  // Everyone else on Beam and where you stand with them: friend, received (they asked), sent (you asked) or none.
  // The owner also gets who is friends with whom and which Beam their laptop has and how it's doing, for the friends manager.
  people(me) {
    const links = this.sql.exec('SELECT a, b FROM friends').toArray();
    const asks = this.sql.exec('SELECT a, b FROM requests').toArray();
    const has = (rows, a, b) => rows.some(r => r.a === a && r.b === b);
    return this.sql.exec('SELECT id, name, version, health FROM users WHERE id != ? ORDER BY created', me.id).toArray().map(({ version, health, ...u }) => ({
      ...u,
      state: has(links, me.id, u.id) ? 'friend' : has(asks, u.id, me.id) ? 'received' : has(asks, me.id, u.id) ? 'sent' : 'none',
      ...(me.id === this.owner ? { friends: links.filter(l => l.a === u.id).map(l => l.b), version, health: health && JSON.parse(health) } : {}),
    }));
  }

  // Which Beam the last laptop of theirs to connect has, so the owner can see who has updated. Laptops say it since 4.0.2:
  // '' is one that doesn't, so older, and NULL that none has connected yet. Only the version: not when it was, nor which laptop.
  noteVersion(id, said) {
    const version = VERSION.test(said || '') ? said : '';
    if (this.sql.exec('UPDATE users SET version = ? WHERE id = ? AND version IS NOT ? RETURNING id', version, id, version).toArray().length) this.tell(this.owner, { type: 'presence' });
  }

  // Asks someone to be friends; if they had already asked you, that's a yes.
  async askFriend(me, id, origin) {
    const state = this.people(me).find(p => p.id === id)?.state;
    if (!state) return json({ error: 'That person isn\'t on Beam anymore' }, 404);
    if (state === 'received') this.link(me.id, id);
    if (state === 'none') this.sql.exec('INSERT INTO requests (a, b, created) VALUES (?, ?, ?)', me.id, id, Date.now());
    if (state === 'received' || state === 'none') this.friendsChanged(me.id, id);
    const say = PUSH[this.account(id).lang];
    if (state === 'none') await this.pushTo(id, { title: say.ask(me.name), body: say.answer, tab: 'friends' }, origin);
    return json({ state: state === 'received' || state === 'friend' ? 'friend' : 'sent' });
  }

  // Tells open laptops to refresh their list of people ("presence" is what 3.x listens for): these people's and the
  // owner's, whose friends manager shows everyone; or everybody's when a name changes or someone joins.
  friendsChanged(...ids) {
    const tags = ids.length ? [...new Set([...ids, this.owner])].flatMap(id => [`laptop:${id}`, `phone:${id}`]) : ['laptop', 'phone'];
    for (const tag of tags) for (const ws of this.ctx.getWebSockets(tag)) {
      try { ws.send(JSON.stringify({ type: 'presence' })); } catch {}
    }
  }

  async claimPair(req) {
    if (this.tooManyFails()) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
    const { code } = await req.json().catch(() => ({}));
    const pair = this.sql.exec('SELECT user_id FROM pairs WHERE code = ? AND expires > ?',
      String(code || '').replace(/\D/g, ''), Date.now()).toArray()[0];
    if (!pair) return this.fail('Wrong or expired code. Make a new one on the laptop.');
    this.sql.exec('DELETE FROM pairs WHERE code = ?', String(code).replace(/\D/g, ''));
    return json({ token: await this.issueToken(pair.user_id), user: this.account(pair.user_id) });
  }

  // Redeems an invite into a new account, friends with whoever made the invite. The server's own TOKEN works too: it signs in as the owner,
  // which is how a fresh install of whoever runs the server gets set up.
  async join(req) {
    if (this.tooManyFails()) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
    const body = await req.json().catch(() => ({}));
    const raw = String(body.code || '').trim();
    if (this.env.TOKEN && sameSecret(raw, this.env.TOKEN)) {
      return json({ token: this.env.TOKEN, user: await this.userFor(this.env.TOKEN) });
    }
    const code = cleanInvite(raw);
    const inv = this.sql.exec('SELECT by_user FROM invites WHERE code = ? AND expires > ?', code, Date.now()).toArray()[0];
    if (!inv) return this.fail('This invite has expired or was already used. Ask for a new one.');
    const name = cleanName(body.name);
    if (!name) return json({ error: 'Type your name' }, 400);
    this.sql.exec('DELETE FROM invites WHERE code = ?', code);
    const id = newId();
    this.sql.exec('INSERT INTO users (id, name, created) VALUES (?, ?, ?)', id, name, Date.now());
    this.link(inv.by_user, id);
    this.friendsChanged();
    return json({ token: await this.issueToken(id), user: this.account(id) });
  }

  // Accepts raw bytes (X-Name / X-Kind headers), multipart forms (iOS Shortcuts, web app) or JSON {text}.
  // ?to=phone|laptop picks which of your own devices, ?from= the sending one. With ?user= it goes to a friend,
  // on every device they have: a device picked by an older Beam (up to 3.1) is ignored.
  async receive(req, url, me) {
    const asked = url.searchParams.get('to') === 'laptop' ? 'laptop' : 'phone';
    const toUser = url.searchParams.get('user') || me.id;
    const target = toUser === me.id ? me : this.friends(me).find(f => f.id === toUser);
    if (!target) return json({ error: 'You\'re not friends on Beam anymore' }, 404);
    const fromParam = url.searchParams.get('from');
    const from = DEVICES.includes(fromParam) ? fromParam : asked === 'phone' ? 'laptop' : 'phone';
    const to = target.id === me.id ? asked : ANY;
    if (target.id === me.id && from === to) return json({ error: 'That\'s this device' }, 400);

    const ct = req.headers.get('content-type') || '';
    const entries = [];
    if (ct.startsWith('multipart/form-data') || ct.startsWith('application/x-www-form-urlencoded')) {
      const form = await req.formData();
      for (const [, v] of form.entries()) {
        if (typeof v === 'string') { if (v.trim()) entries.push({ kind: 'text', text: v }); }
        else entries.push({ kind: 'file', name: v.name || 'file', mime: v.type, data: new Uint8Array(await v.arrayBuffer()) });
      }
    } else if (ct.startsWith('application/json')) {
      const body = await req.json();
      if (body.text) entries.push({ kind: 'text', text: String(body.text) });
    } else {
      const data = new Uint8Array(await req.arrayBuffer());
      if ((req.headers.get('x-kind') || 'file') === 'text') entries.push({ kind: 'text', text: new TextDecoder().decode(data) });
      else entries.push({ kind: 'file', name: decodeURIComponent(req.headers.get('x-name') || 'file'), mime: ct, data });
    }
    if (!entries.length) return json({ error: 'nothing to send' }, 400);

    const items = [];
    for (const e of entries) {
      if (e.kind === 'file' && e.data.length > MAX_SIZE) return json({ error: 'File too big (50 MB max)' }, 413);
      if (e.kind === 'text' && e.text.length > MAX_TEXT) return json({ error: 'Text too long' }, 413);
      const item = {
        id: newId(), dir: `to_${to}`, kind: e.kind, name: e.kind === 'file' ? e.name : null,
        mime: e.kind === 'file' ? (e.mime || 'application/octet-stream') : 'text/plain',
        size: e.kind === 'file' ? e.data.length : e.text.length, text: e.kind === 'text' ? e.text : null, created: Date.now(),
      };
      this.sql.exec(`INSERT INTO items (id, dir, kind, name, mime, size, text, created, from_user, to_user, from_dev, to_dev)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        item.id, item.dir, item.kind, item.name, item.mime, item.size, item.text, item.created, me.id, target.id, from, to);
      if (e.kind === 'file') {
        for (let i = 0, idx = 0; i < e.data.length || idx === 0; i += CHUNK, idx++) {
          this.sql.exec('INSERT INTO chunks (id, idx, data) VALUES (?, ?, ?)', item.id, idx, e.data.slice(i, i + CHUNK));
        }
      }
      items.push(item);
    }

    await this.armCleanup();
    const ids = items.map(i => i.id);
    let laptopOnline = false, phoneOpen = false, pushed = 0;
    if (to !== 'phone') {
      const sockets = this.ctx.getWebSockets(`laptop:${target.id}`);
      laptopOnline = sockets.length > 0;
      for (const ws of sockets) {
        try { ws.send(JSON.stringify({ type: 'item' })); } catch {}
      }
    }
    if (to !== 'laptop') {
      for (const ws of this.ctx.getWebSockets(`phone:${target.id}`)) try { ws.send(JSON.stringify({ type: 'item' })); phoneOpen = true; } catch {}
      const n = items.length;
      const first = items[0];
      const say = PUSH[this.account(target.id).lang];
      const body = n > 1 ? say.items(n) : first.kind === 'text' ? first.text.slice(0, 180) : first.name;
      const title = target.id === me.id ? say.laptop : say.from(me.name);
      pushed = await this.pushTo(target.id, { title, body, id: first.id }, url.origin);
    }
    // Tell the sender whether anyone will actually notice, so it can warn instead of failing silently.
    // For a friend that's one answer for the person, never which device; 3.1 and older read it from the other two fields.
    if (to === ANY) {
      const reached = laptopOnline || phoneOpen || pushed > 0;
      return json({ ok: true, ids, reached, laptopOnline: reached, pushed: reached ? 1 : 0 });
    }
    return json({ ok: true, ids, ...(to === 'phone' ? { pushed } : { laptopOnline }) });
  }

  async pushTo(userId, payload, origin) {
    const vapid = await this.vapid();
    let sent = 0;
    for (const { endpoint, json: raw } of this.sql.exec('SELECT endpoint, json FROM subs WHERE user_id = ?', userId).toArray()) {
      try {
        const res = await sendPush(JSON.parse(raw), payload, vapid, origin);
        if (res.status === 404 || res.status === 410) this.sql.exec('DELETE FROM subs WHERE endpoint = ?', endpoint);
        else if (res.ok) sent++;
        else console.log('push failed', res.status, await res.text());
      } catch (err) {
        console.log('push error', String(err));
      }
    }
    return sent;
  }

  async armCleanup() {
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 3600 * 1000);
  }

  async alarm() {
    const now = Date.now();
    const cutoff = now - TTL_MS;
    this.sql.exec('DELETE FROM chunks WHERE id IN (SELECT id FROM items WHERE created < ?)', cutoff);
    this.sql.exec('DELETE FROM items WHERE created < ?', cutoff);
    this.sql.exec('DELETE FROM pairs WHERE expires < ?', now);
    this.sql.exec('DELETE FROM invites WHERE expires < ?', now);
    this.sql.exec("UPDATE users SET health = NULL WHERE json_extract(health, '$.day') < ?", today() - HEALTH_DAYS);
    const left = this.sql.exec('SELECT (SELECT COUNT(*) FROM items) + (SELECT COUNT(*) FROM invites) AS n').one().n;
    if (left) await this.ctx.storage.setAlarm(now + 3600 * 1000);
    else if (this.sql.exec('SELECT 1 FROM users WHERE health IS NOT NULL LIMIT 1').toArray().length) await this.ctx.storage.setAlarm(now + 24 * 3600 * 1000);
  }

  // The only thing a device says here (pings are answered on their own) is that you're writing to a friend. It's passed on
  // to them and kept nowhere. Friends only, and it carries who, not what.
  webSocketMessage(ws, message) {
    let m;
    try { m = JSON.parse(message); } catch { return; }
    if (m?.type !== 'typing' || typeof m.to !== 'string') return;
    const me = this.ctx.getTags(ws).find(tag => tag.includes(':'))?.replace(/^\w+:/, '');
    if (me && this.friends({ id: me }).some(f => f.id === m.to)) this.tell(m.to, { type: 'typing', from: me });
  }
  webSocketClose(ws, code) {
    try { ws.close(code, 'bye'); } catch {}
  }
}
