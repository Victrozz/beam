// End-to-end check of accounts, invites, pairing and sending between friends.
// Run against `npx wrangler dev` (uses TOKEN from .dev.vars): node test/friends.test.mjs [http://127.0.0.1:8787]
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const VARS = readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8');
const OWNER = VARS.match(/^TOKEN=(.*)$/m)[1].trim();
const RELEASES = VARS.match(/^RELEASES=(.*)$/m)?.[1].trim(); // a local address: this test then plays GitHub there

let failed = 0;
function check(what, ok, extra = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ' ' + extra}`);
  if (!ok) failed++;
}
async function call(path, { token, method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body && typeof body === 'object' ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body && typeof body === 'object' ? JSON.stringify(body) : body,
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data };
}

const me = await call('/api/status', { token: OWNER });
check('owner token still works', me.status === 200, JSON.stringify(me.data));
const owner = me.data.me;

check('unknown token rejected', (await call('/api/status', { token: 'nope' })).status === 401);

const inv = await call('/api/invites', { token: OWNER, method: 'POST' });
check('invite created', inv.status === 200 && /^[A-Z2-9]{8}$/.test(inv.data.code), JSON.stringify(inv.data));
check('invite url points at /join', inv.data.url.endsWith(`/join?c=${inv.data.code}`));

const look = await call(`/api/invites/${inv.data.code.slice(0, 4)}-${inv.data.code.slice(4).toLowerCase()}`);
check('invite lookup names the inviter (dashes / case ignored)', look.status === 200 && look.data.from === owner.name, JSON.stringify(look.data));

check('join without a name refused', (await call('/api/join', { method: 'POST', body: { code: inv.data.code } })).status === 400);
const joined = await call('/api/join', { method: 'POST', body: { code: inv.data.code, name: '  Diego  ' } });
check('join creates an account', joined.status === 200 && joined.data.user.name === 'Diego' && joined.data.token, JSON.stringify(joined.data));
const DIEGO = joined.data.token;
const diego = joined.data.user;
check('invite is single use', (await call('/api/join', { method: 'POST', body: { code: inv.data.code, name: 'Eve' } })).status === 400);

const ownerLogin = await call('/api/join', { method: 'POST', body: { code: OWNER } });
check('server key signs in as the owner', ownerLogin.status === 200 && ownerLogin.data.user.id === owner.id, JSON.stringify(ownerLogin.data));

const fr = await call('/api/friends', { token: OWNER });
check('owner sees Diego as a friend', fr.data.some((f) => f.id === diego.id && f.name === 'Diego'), JSON.stringify(fr.data));
check('friends are only a name, no devices', fr.data.every((f) => Object.keys(f).sort().join() === 'id,name'), JSON.stringify(fr.data));
const fr2 = await call('/api/friends', { token: DIEGO });
check('Diego sees the owner', fr2.data.some((f) => f.id === owner.id), JSON.stringify(fr2.data));

// Owner's laptop -> Diego, on every device
const s1 = await call(`/api/send?user=${diego.id}&from=laptop`, { token: OWNER, method: 'POST', body: 'hola diego', headers: { 'x-kind': 'text', 'content-type': 'text/plain' } });
check('send text to a friend', s1.status === 200 && s1.data.ok, JSON.stringify(s1.data));
check('nobody noticed yet: no laptop connected, no notifications', s1.data.reached === false, JSON.stringify(s1.data));
const pend = await call('/api/pending', { token: DIEGO });
const got = pend.data.find((i) => i.id === s1.data.ids[0]);
check('it is pending on Diego\'s laptop, from the owner', got && got.text === 'hola diego' && got.from_name === owner.name && got.from_dev === 'laptop', JSON.stringify(pend.data));
check('owner\'s own pending does not include it', !(await call('/api/pending', { token: OWNER })).data.some((i) => i.id === s1.data.ids[0]));

// The same item is on Diego's phone, and the phone having it doesn't take it away from the laptop
const onPhone = (await call('/api/items', { token: DIEGO })).data.find((i) => i.id === s1.data.ids[0]);
check('it is on Diego\'s phone too, as incoming', onPhone && onPhone.incoming && onPhone.from_name === owner.name, JSON.stringify(onPhone));
check('and still pending on the laptop', (await call('/api/pending', { token: DIEGO })).data.some((i) => i.id === s1.data.ids[0]));

// Sent from the owner's phone: "delivered" once any of Diego's devices has it
const s4 = await call(`/api/send?user=${diego.id}&from=phone`, { token: OWNER, method: 'POST', body: 'desde el movil', headers: { 'x-kind': 'text' } });
const sentItem = async () => (await call('/api/items', { token: OWNER })).data.find((i) => i.id === s4.data.ids[0]);
check('not delivered before Diego has it', (await sentItem()).delivered === 0 && !(await sentItem()).incoming);
await call('/api/items', { token: DIEGO });
check('delivered once Diego\'s phone has it', (await sentItem()).delivered === 1);

// Diego's laptop -> owner, asking for the phone the way Beam 3.1 does (file)
const s2 = await call(`/api/send?to=phone&user=${owner.id}&from=laptop`, { token: DIEGO, method: 'POST', body: 'PNGDATA', headers: { 'x-kind': 'file', 'x-name': encodeURIComponent('foto ñ.png'), 'content-type': 'image/png' } });
check('send file to a friend from an older Beam', s2.status === 200 && 'pushed' in s2.data, JSON.stringify(s2.data));
const feed = await call('/api/items', { token: OWNER });
const f2 = feed.data.find((i) => i.id === s2.data.ids[0]);
check('it is in the owner\'s phone feed as incoming from Diego', f2 && f2.incoming && f2.from_name === 'Diego' && f2.name === 'foto ñ.png', JSON.stringify(f2));
check('owner can download it', (await call(`/api/items/${s2.data.ids[0]}`, { token: OWNER })).data === 'PNGDATA');
const diegoFeed = await call('/api/items', { token: DIEGO });
check('a device picked by an older Beam is ignored: it is on the laptop as well', (await call('/api/pending', { token: OWNER })).data.some((i) => i.id === s2.data.ids[0]));
check('it is not in Diego\'s phone feed (sent from his laptop)', !diegoFeed.data.some((i) => i.id === s2.data.ids[0]));

// Owner's phone -> own laptop, the old way (no from/user params)
const s3 = await call('/api/send?to=laptop', { token: OWNER, method: 'POST', body: 'note to self', headers: { 'x-kind': 'text' } });
const ownerPending = await call('/api/pending', { token: OWNER });
check('old-style send to own laptop still works', ownerPending.data.some((i) => i.id === s3.data.ids[0] && i.from_user === owner.id));
check('Diego can\'t read the owner\'s item', (await call(`/api/items/${s3.data.ids[0]}`, { token: DIEGO })).status === 404);
check('Diego can\'t delete the owner\'s item', (await call(`/api/items/${s3.data.ids[0]}`, { token: DIEGO, method: 'DELETE' })).status === 404);
check('sending to a device you\'re sending from is refused', (await call('/api/send?to=laptop&from=laptop', { token: OWNER, method: 'POST', body: 'x', headers: { 'x-kind': 'text' } })).status === 400);
check('sending to a non-user is refused', (await call('/api/send?to=laptop&user=ffff', { token: OWNER, method: 'POST', body: 'x', headers: { 'x-kind': 'text' } })).status === 404);

// Acks
await call(`/api/items/${s1.data.ids[0]}/ack`, { token: OWNER, method: 'POST' });
check('sender\'s ack does not mark delivered', (await call('/api/pending', { token: DIEGO })).data.some((i) => i.id === s1.data.ids[0]));
await call(`/api/items/${s1.data.ids[0]}/ack`, { token: DIEGO, method: 'POST' });
check('recipient\'s ack does', !(await call('/api/pending', { token: DIEGO })).data.some((i) => i.id === s1.data.ids[0]));

// Pairing Diego's phone
const before = (await call('/api/status', { token: DIEGO })).data.devices;
const pc = await call('/api/pair/start', { token: DIEGO, method: 'POST' });
check('pair code made', /^\d{6}$/.test(pc.data.code), JSON.stringify(pc.data));
const wrong = await call('/api/pair/claim', { method: 'POST', body: { code: pc.data.code === '000000' ? '000001' : '000000' } });
check('wrong pair code refused', wrong.status === 400);
const claim = await call('/api/pair/claim', { method: 'POST', body: { code: pc.data.code } });
check('pair code gives Diego a token', claim.status === 200 && claim.data.user.id === diego.id, JSON.stringify(claim.data));
const phone = await call('/api/status', { token: claim.data.token });
check('the phone is signed in as Diego', phone.data.me.id === diego.id);
check('device count went up', phone.data.devices === before + 1, `${before} -> ${phone.data.devices}`);
check('pair code is single use', (await call('/api/pair/claim', { method: 'POST', body: { code: pc.data.code } })).status === 400);

// Language
check('accounts start in Spanish', me.data.me.lang === 'es' && joined.data.user.lang === 'es' && claim.data.user.lang === 'es');
check('switching it returns the account', (await call('/api/me', { token: DIEGO, method: 'POST', body: { lang: 'en' } })).data.lang === 'en');
check('it\'s the account\'s, so the phone has it too, with the name as it was', await (async () => { const m = (await call('/api/status', { token: claim.data.token })).data.me; return m.lang === 'en' && m.name === 'Diego'; })());
check('and nobody else\'s', (await call('/api/status', { token: OWNER })).data.me.lang === 'es');
check('a language it doesn\'t speak changes nothing', (await call('/api/me', { token: DIEGO, method: 'POST', body: { lang: 'fr' } })).status === 400 && (await call('/api/me', { token: DIEGO })).data.lang === 'en');

// Renaming
await call('/api/me', { token: DIEGO, method: 'POST', body: { name: 'Diego G' } });
check('rename shows up for friends', (await call('/api/friends', { token: OWNER })).data.some((f) => f.id === diego.id && f.name === 'Diego G'));

// Friends come in pairs: someone Diego invites is Diego's friend, not the owner's
const send = (token, to, body) => call(`/api/send?user=${to}&from=laptop`, { token, method: 'POST', body, headers: { 'x-kind': 'text' } });
const names = async (token) => (await call('/api/friends', { token })).data.map((f) => f.name).sort().join();
const dInv = (await call('/api/invites', { token: DIEGO, method: 'POST' })).data;
const eve = (await call('/api/join', { method: 'POST', body: { code: dInv.code, name: 'Eve' } })).data;
check('Eve only sees Diego', await names(eve.token) === 'Diego G', await names(eve.token));
check('Diego sees both', await names(DIEGO) === `Eve,${owner.name}`.split(',').sort().join(), await names(DIEGO));
check('the owner doesn\'t see Eve', !(await call('/api/friends', { token: OWNER })).data.some((f) => f.id === eve.user.id));
check('and neither can send to the other', (await send(OWNER, eve.user.id, 'x')).status === 404 && (await send(eve.token, owner.id, 'x')).status === 404);
check('Diego can send to Eve', (await send(DIEGO, eve.user.id, 'x')).status === 200);

// Requests
const ask = (token, id) => call(`/api/friends/${id}`, { token, method: 'POST' });
const drop = (token, id) => call(`/api/friends/${id}`, { token, method: 'DELETE' });
const stands = async (token, id) => (await call('/api/status', { token })).data.people.find((p) => p.id === id)?.state;
check('Eve sees the owner\'s name, not as a friend', await stands(eve.token, owner.id) === 'none');
check('Eve asks', (await ask(eve.token, owner.id)).data.state === 'sent');
check('it waits for the owner', await stands(eve.token, owner.id) === 'sent' && await stands(OWNER, eve.user.id) === 'received');
check('asking isn\'t being friends: nothing can be sent yet', (await send(eve.token, owner.id, 'x')).status === 404 && (await send(OWNER, eve.user.id, 'x')).status === 404);
check('asking twice changes nothing', (await ask(eve.token, owner.id)).data.state === 'sent' && await stands(OWNER, eve.user.id) === 'received');
await drop(OWNER, eve.user.id);
check('the owner says no', await stands(eve.token, owner.id) === 'none' && await stands(OWNER, eve.user.id) === 'none');
await ask(eve.token, owner.id);
await drop(eve.token, owner.id);
check('Eve can take it back', await stands(OWNER, eve.user.id) === 'none');
await ask(eve.token, owner.id);
check('the owner accepts', (await ask(OWNER, eve.user.id)).data.state === 'friend' && await stands(eve.token, owner.id) === 'friend');
check('now it works both ways', (await send(OWNER, eve.user.id, 'hi')).status === 200 && (await send(eve.token, owner.id, 'hi')).status === 200);
check('asking a friend changes nothing', (await ask(eve.token, owner.id)).data.state === 'friend');
check('you can\'t ask yourself or nobody', (await ask(eve.token, eve.user.id)).status === 404 && (await ask(eve.token, 'ffff')).status === 404);

// Removing
await drop(eve.token, owner.id);
check('removed for both', await stands(eve.token, owner.id) === 'none' && await stands(OWNER, eve.user.id) === 'none');
check('neither can send anymore', (await send(OWNER, eve.user.id, 'x')).status === 404 && (await send(eve.token, owner.id, 'x')).status === 404);
check('Diego and Eve are still friends', (await send(DIEGO, eve.user.id, 'x')).status === 200);

// The owner's friends manager
const linkPeople = (token, a, b, on) => call('/api/people/link', { token, method: 'POST', body: { a, b, on } });
const people = (await call('/api/status', { token: OWNER })).data.people;
check('the owner sees everyone and who they\'re friends with', people?.find((p) => p.id === eve.user.id)?.friends.join() === diego.id, JSON.stringify(people));
check('nobody else sees who is friends with whom', (await call('/api/status', { token: DIEGO })).data.people.every((p) => Object.keys(p).sort().join() === 'id,name,state'));
const versionOf = async () => (await call('/api/status', { token: OWNER })).data.people.find((p) => p.id === diego.id).version;
const connects = (version) => call('/api/pending', { token: DIEGO, headers: version ? { 'x-beam': version } : {} });
check('no version until their laptop connects', await versionOf() === null || await versionOf() === '', String(await versionOf()));
await connects();
check('a laptop that doesn\'t say its version is an older one', await versionOf() === '', String(await versionOf()));
await connects('4.0.2');
check('one that does shows up with it', await versionOf() === '4.0.2', String(await versionOf()));
await call('/api/items', { token: DIEGO });
check('their phone doesn\'t change it', await versionOf() === '4.0.2');
await connects('<b>9</b>');
check('only a version counts as one', await versionOf() === '', String(await versionOf()));
check('nobody else gets versions', (await call('/api/status', { token: DIEGO })).data.people.every((p) => !('version' in p)) && !('version' in (await call('/api/status', { token: DIEGO })).data.me));
const reports = (report) => call('/api/health', { token: DIEGO, method: 'POST', body: typeof report === 'string' ? report : JSON.stringify(report) });
const healthOf = async () => (await call('/api/status', { token: OWNER })).data.people.find((p) => p.id === diego.id).health;
await reports({ version: '4.0.4', windows: '10.0.22631', ram: 8, cores: 4, graphics: 'auto', light: true, pop: true, notices: true, drags: 6, late: 2, up: 3, drops: 2, window: 1, ms: 210, slowest: 900, secret: 'photo.jpg', errors: [{ at: 'pieces.js:12', what: 'TypeError: x', n: 2, file: 'C:/a.jpg' }, { at: '<b>', what: 'y\u202e<i>', n: -4 }, 7] });
const h = await healthOf();
check('the owner sees how a laptop is doing', h?.drags === 6 && h.late === 2 && h.ms === 210 && h.light && h.notices && h.windows === '10.0.22631', JSON.stringify(h));
check('and only what a report should have', !JSON.stringify(h).includes('photo.jpg') && !JSON.stringify(h).includes('a.jpg') && h.errors.length === 2 && h.errors[1].at === '' && h.errors[1].what === 'y<i>' && h.errors[1].n === 0, JSON.stringify(h));
check('nobody else does', (await call('/api/status', { token: DIEGO })).data.people.every((p) => !('health' in p)));
check('nonsense is refused', (await reports('nope')).status === 400 && (await reports('[1]')).status === 400 && (await reports(JSON.stringify({ a: 'x'.repeat(9000) }))).status === 400 && (await healthOf())?.drags === 6);
await reports('null');
check('turned off, there\'s none left', await healthOf() === null, JSON.stringify(await healthOf()));
check('nor can they connect people', (await linkPeople(DIEGO, eve.user.id, owner.id, true)).status === 403);
await linkPeople(OWNER, eve.user.id, diego.id, false);
check('the owner can disconnect two people', await names(eve.token) === '' && (await send(DIEGO, eve.user.id, 'x')).status === 404);
await linkPeople(OWNER, eve.user.id, diego.id, true);
check('a request between them is settled too', await (async () => { await ask(eve.token, owner.id); await linkPeople(OWNER, eve.user.id, owner.id, true); const s = await stands(eve.token, owner.id); await linkPeople(OWNER, eve.user.id, owner.id, false); return s; })() === 'friend');
check('and connect them again', await names(eve.token) === 'Diego G' && (await send(DIEGO, eve.user.id, 'x')).status === 200);
check('not with someone who doesn\'t exist, nor with themselves', (await linkPeople(OWNER, eve.user.id, 'ffff', true)).status === 400 && (await linkPeople(OWNER, eve.user.id, eve.user.id, true)).status === 400);

// WebSocket ping
const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/api/ws?t=' + DIEGO);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
check('Diego sees their own laptop online', (await call('/api/status', { token: DIEGO })).data.laptopOnline === true);
check('friends can\'t tell', !JSON.stringify((await call('/api/status', { token: OWNER })).data.friends).includes('true'));
const msg = new Promise((r) => { ws.onmessage = (e) => r(String(e.data)); });
const s5 = await call(`/api/send?user=${diego.id}&from=phone`, { token: OWNER, method: 'POST', body: 'ping', headers: { 'x-kind': 'text' } });
check('the sender knows it reached Diego, not where', s5.data.reached === true && s5.data.laptopOnline === true && s5.data.pushed === 1, JSON.stringify(s5.data));
check('Diego\'s laptop is told about new items live', (await msg).includes('"item"'));
ws.close();

// A new version is announced to laptops that are connected, and to the others when they come back
if (RELEASES) {
  let latest = 'version: 7.1.0\nfiles: []\n';
  const github = createServer((q, r) => { r.statusCode = latest ? 200 : 404; r.end(latest); }).listen(new URL(RELEASES).port, '127.0.0.1');
  const laptop = async () => {
    const w = new WebSocket(BASE.replace(/^http/, 'ws') + '/api/ws?t=' + DIEGO);
    const got = [];
    w.onmessage = (e) => got.push(JSON.parse(String(e.data)));
    await new Promise((r, j) => { w.onopen = r; w.onerror = j; });
    return { close: () => w.close(), told: async () => { await new Promise((r) => setTimeout(r, 400)); return got.filter((m) => m.type === 'update').map((m) => m.version).join(); } };
  };
  const released = async () => { await new Promise((r) => setTimeout(r, 5100)); return call('/api/released', { method: 'POST' }); }; // it looks at most every 5 s
  const on = await laptop();
  check('a release is looked up, by anyone who asks', (await call('/api/released', { method: 'POST' })).data.version === '7.1.0');
  check('a connected laptop is told', await on.told() === '7.1.0', await on.told());
  const back = await laptop();
  check('one that was off is told when it connects', await back.told() === '7.1.0', await back.told());
  await released();
  check('the same version isn\'t announced twice', await on.told() === '7.1.0', await on.told());
  latest = '';
  check('without a release to read, nothing is announced', (await released()).status === 502 && await on.told() === '7.1.0');
  latest = 'version: 7.2.0\nfiles: []\n';
  await released();
  check('the next one is', await on.told() === '7.1.0,7.2.0', await on.told());
  on.close(); back.close(); github.close(); github.closeAllConnections();
}

console.log(failed ? `\n${failed} FAILED` : '\nall good');
process.exit(failed ? 1 : 0);
