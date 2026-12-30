// What open devices hear at once: that something arrived (once, and never where), and that a friend is writing.
// Run against `npx wrangler dev`, like friends.test.mjs: node test/live.test.mjs [http://127.0.0.1:8787]
import { readFileSync } from 'node:fs';
const BASE = process.argv[2] || 'http://127.0.0.1:8787', OWNER = readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(/^TOKEN=(.*)$/m)[1].trim();
let failed = 0;
const check = (what, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ' ' + extra}`); if (!ok) failed++; };
const call = async (p, token, method = 'GET', body, headers = {}) => (await fetch(BASE + p, { method, headers: { authorization: `Bearer ${token}`, ...headers }, body })).json();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const inv = await call('/api/invites', OWNER, 'POST');
const friend = await (await fetch(BASE + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: inv.code, name: 'Got' }) })).json();
const got = [], ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/api/ws?t=' + OWNER);
ws.onmessage = (e) => { const m = String(e.data); if (m.includes('"got"')) got.push(JSON.parse(m)); };
await new Promise((r) => { ws.onopen = r; });
const text = { 'x-kind': 'text', 'content-type': 'text/plain' };
const send = () => call(`/api/send?user=${friend.user.id}&from=laptop`, OWNER, 'POST', 'hola', text);
const a = await send();
check('waiting: nobody has it yet', a.reached === false && !got.length, JSON.stringify([a, got]));
await call(`/api/items/${a.ids[0]}/ack`, friend.token, 'POST'); await wait(200);
check('the sender hears it arrived on the laptop', got.length === 1 && got[0].ids.join() === a.ids[0], JSON.stringify(got));
check('and only which things, never where or who', got[0] && Object.keys(got[0]).sort().join() === 'ids,type', JSON.stringify(got[0]));
await call(`/api/items/${a.ids[0]}/ack`, friend.token, 'POST'); await call('/api/items', friend.token); await wait(200);
check('told once, even if the phone has it later', got.length === 1, JSON.stringify(got));
const b = await send(), c = await send(); await call('/api/items', friend.token); await wait(200);
check('the phone counts too, several at once', got.length === 2 && got[1].ids.sort().join() === [b.ids[0], c.ids[0]].sort().join(), JSON.stringify(got));
await call(`/api/items/${b.ids[0]}/ack`, OWNER, 'POST'); await wait(150);
check('the sender\'s own ack says nothing', got.length === 2, JSON.stringify(got));
ws.close();

const listen = async (token, dev = '') => { const heard = [], s = new WebSocket(`${BASE.replace(/^http/, 'ws')}/api/ws?t=${token}${dev}`); s.onmessage = (e) => { try { heard.push(JSON.parse(e.data)); } catch {} }; await new Promise((r) => { s.onopen = r; }); return { s, heard, of: (type) => heard.filter((m) => m.type === type) }; };
const inv2 = await call('/api/invites', friend.token, 'POST');
const stranger = await (await fetch(BASE + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: inv2.code, name: 'Other' }) })).json(); // friends with Got, not with the owner
const me = (await call('/api/status', OWNER)).me;
const mine = await listen(OWNER), phone = await listen(friend.token, '&dev=phone'), other = await listen(stranger.user ? stranger.token : OWNER);
mine.s.send(JSON.stringify({ type: 'typing', to: friend.user.id })); await wait(200);
check('a friend\'s open phone hears you\'re writing', phone.of('typing').length === 1 && phone.of('typing')[0].from === me.id, JSON.stringify(phone.heard));
check('nobody else does', !other.of('typing').length && !mine.of('typing').length);
other.s.send(JSON.stringify({ type: 'typing', to: me.id })); await wait(200);
check('someone who isn\'t your friend can\'t say it', !mine.of('typing').length, JSON.stringify(mine.heard));
mine.s.send(JSON.stringify({ type: 'typing', to: friend.user.id, from: stranger.user.id, text: 'secret' })); await wait(200);
check('it can\'t be faked or carry anything', phone.of('typing').length === 2 && phone.of('typing')[1].from === me.id && Object.keys(phone.of('typing')[1]).length === 2, JSON.stringify(phone.heard));
for (const junk of ['nope', '{', '[]', 'null', '{"type":"typing"}', '{"type":"typing","to":5}']) mine.s.send(junk);
await wait(200);
const d = await send();
check('an open phone counts as reached, and hears about it at once', d.reached === true && phone.of('item').length === 1, JSON.stringify([d, phone.heard]));
check('a phone isn\'t taken for a laptop', (await call('/api/status', friend.token)).laptopOnline === false);
for (const x of [mine, phone, other]) x.s.close();
console.log(failed ? `${failed} failed` : 'all good');
process.exit(failed ? 1 : 0);
