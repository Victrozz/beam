// Beam on the phone: home with a row per person, and a conversation with each of them.
const PREFETCH_MAX = 20 * 1024 * 1024;
const LAPTOP = 'laptop'; // the conversation with your own laptop; the others go by the friend's id
const params = new URLSearchParams(location.search);
const DEMO = !!window.BEAM_DEMO || params.has('demo'); // made-up people, nothing leaves the page (demo.js)

// ---------- state ----------
const state = {
  token: DEMO ? 'demo' : load('beam.token'),
  status: JSON.parse(load('beam.status') || 'null'), // as it was last time, so the people are there from the first moment
  offline: false,
  items: [], // what the server has, newest first
  out: [], // what's on its way from here, or didn't make it
  blobs: new Map(), // id -> { blob, url } so Save opens the share sheet instantly (iOS needs the tap); null while it loads
  chat: null, // whose conversation is open
  seen: JSON.parse(load('beam.seen') || '{}'), // person -> when the last thing you've seen from them was sent
  drafts: new Map(),
  viewing: null,
  skipInstall: false,
  openItem: params.get('item'), // tapped a notification
  openFriends: params.get('tab') === 'friends', // tapped a friend request's notification
  news: false, // whether the card about the new look is on home
};
const NEWS = '4'; // the version What's new talks about
state.news = DEMO || (!!state.token && load('beam.news') !== NEWS); // only for whoever already had Beam on this phone
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const notSafari = isIOS && /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|Instagram|FBAN|FBAV/.test(navigator.userAgent); // iPhone browsers that aren't Safari
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const keyboard = matchMedia('(hover: hover) and (pointer: fine)').matches; // a real one, where Enter sends

function load(k) { if (DEMO) return null; try { return localStorage.getItem(k); } catch { return null; } }
function store(k, v) { if (DEMO) return; try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }
const cleanUrl = () => { if (!DEMO) history.replaceState(history.state, '', '/'); };

// Everything that leaves the page goes through here, so the demo can stand in for the server.
const net = {
  fetch: (path, opts) => fetch(path, opts),
  socket: () => new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/ws?dev=phone&t=${encodeURIComponent(state.token)}`),
  // XHR instead of fetch so we get upload progress.
  upload: (path, body, headers, onProgress) => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => { let data = {}; try { data = JSON.parse(xhr.responseText); } catch {} resolve({ status: xhr.status, data }); };
    xhr.onerror = () => reject(new Error('No connection'));
    xhr.send(body);
  }),
};
const JSON_TYPE = { 'content-type': 'application/json' };

async function api(path, opts = {}) {
  const res = await net.fetch(path, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${state.token}` } });
  if (res.status === 401) { unpair(); throw new Error('This phone is no longer paired'); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Error ${res.status}`);
  return res;
}

// ---------- language ----------
// It's the account's, so the laptop and the phone match; until there's an account, what the laptop's QR code says.
function useLanguage(l) {
  setLang(l);
  store('beam.lang', lang);
  paintIcons();
  for (const b of document.querySelectorAll('#langSeg button')) b.classList.toggle('on', b.dataset.lang === lang);
  if (state.token) { setupNotifications(); render(); }
}

// ---------- what's on top ----------
// A conversation, a sheet, a photo or a menu is a layer over what was there, and each one is a step in the browser's history,
// so the phone's back gesture or button closes the top one like in any app.
const layers = [];
let steps = Promise.resolve(); // history takes a moment to go back, so these go one at a time
let ours = null; // set while a step back is one of ours: its layer is already closed
function openLayer(el, gone) {
  endTip(true);
  const layer = { el, gone };
  layers.push(layer);
  el.classList.remove('now');
  el.hidden = false;
  el.offsetWidth; // so it starts from where it was
  el.classList.add('open');
  const n = layers.length;
  steps = steps.then(() => { try { history.pushState({ n }, ''); layer.step = true; } catch {} });
}
function shut(layer, now = false) {
  const { el } = layer;
  el.classList.toggle('now', now);
  el.classList.remove('open');
  if (now || still) el.hidden = true;
  else setTimeout(() => { if (!el.classList.contains('open')) el.hidden = true; }, 380);
  layer.gone?.(now);
}
function closeLayers(n = 1) {
  const closed = layers.splice(Math.max(0, layers.length - n)).reverse();
  for (const l of closed) shut(l);
  if (closed.length) steps = steps.then(() => {
    const back = closed.filter((l) => l.step).length;
    if (back) return new Promise((done) => { ours = done; setTimeout(done, 400); history.go(-back); });
  }).then(() => { ours = null; });
}
addEventListener('popstate', (e) => {
  if (ours) return ours();
  if (e.hasUAVisualTransition && layers.at(-1)?.el === chat) learned('slide');
  while (layers.length > (e.state?.n || 0)) shut(layers.pop(), !!e.hasUAVisualTransition);
});

// ---------- closing with the finger ----------
// Like in any iPhone app: a conversation slides back to the right, from anywhere on it; a sheet pulls down when it's at the top;
// a photo is dragged away. Each follows the finger, and where and how fast you let go decides. The browser's own gesture isn't
// always there (inside another page it never is) and can't be followed, so at the edge of a conversation ours takes its place.
let pull = null, settle = () => {};
const follows = (el) => (el.id === 'chat' ? 'x' : el.classList.contains('sheet') || el.id === 'viewer' ? 'y' : '');
addEventListener('touchstart', (e) => {
  if (pull?.on) return letGo(false); // a second finger
  pull = null;
  const el = layers.at(-1)?.el, way = el && follows(el), { clientX: x, clientY: y } = e.touches[0];
  if (!way || e.touches.length > 1 || e.target.closest('textarea')) return;
  if (way === 'x' && x < 26 && !e.target.closest('button, a') && e.cancelable) e.preventDefault();
  if (way === 'x' || el.scrollTop <= 0) { settle(); pull = { el, way, x, y, d: 0, v: 0, t: e.timeStamp, on: false }; }
}, { passive: false });
addEventListener('touchmove', (e) => {
  if (!pull) return;
  const { clientX, clientY } = e.touches[0], dx = clientX - pull.x, dy = clientY - pull.y, d = pull.way === 'x' ? dx : dy, off = Math.abs(pull.way === 'x' ? dy : dx);
  if (!pull.on) {
    // Down has to be claimed at the first movement: once the browser starts scrolling with it, it's too late.
    if (Math.hypot(dx, dy) < (pull.way === 'x' ? 8 : 2)) return;
    if (d < off * 1.2 || !e.cancelable) { pull = null; return; } // scrolling, or going the other way
    Object.assign(pull, { on: true, from: d }); // it starts under the finger, without a jump
    clearTimeout(hold);
  }
  e.preventDefault();
  const now = Math.max(0, d - pull.from), dt = Math.max(1, e.timeStamp - pull.t);
  Object.assign(pull, { v: pull.v * 0.4 + (now - pull.d) / dt * 0.6, d: now, side: pull.way === 'y' ? dx : 0, t: e.timeStamp });
  drawPull();
}, { passive: false });
function drawPull() {
  const { el, way, d, side } = pull, size = way === 'x' ? innerWidth : innerHeight, p = Math.min(1, d / size), home = $('#main');
  el.style.transition = 'none';
  if (el.id === 'viewer') {
    el.classList.add('drag'); // its buttons step aside
    el.style.background = `rgb(3 20 27 / ${0.98 * (1 - Math.min(1, p * 1.6))})`;
    Object.assign($('#viewerImg').style, { transition: 'none', transform: `translate(${side}px, ${d}px) scale(${1 - p * 0.35})` });
    return;
  }
  el.style.transform = way === 'x' ? `translateX(${d}px)` : `translateY(${d}px)`;
  if (way === 'x') Object.assign(home.style, { transition: 'none', visibility: 'visible', transform: `translateX(${-16 * (1 - p)}%)` });
}
function letGo(ok = true) {
  const { el, way, d, v, t, on } = pull;
  pull = null;
  if (!on) return;
  const size = way === 'x' ? innerWidth : innerHeight, speed = performance.now() - t > 90 ? 0 : v, big = el.id === 'viewer' ? 0.14 : 0.36;
  const go = ok && (speed > 0.35 || (d / size > big && speed > -0.15));
  // The rest of the way goes at the speed it had, within reason.
  const ms = still ? 0 : Math.round(Math.max(160, Math.min(320, (go ? size - d : d) / Math.max(Math.abs(speed), 0.9)))), ease = `${ms}ms cubic-bezier(0.2, 0.75, 0.3, 1)`;
  const moved = [el, $('#main'), $('#viewerImg')];
  for (const x of moved) x.style.transition = `transform ${ease}, background ${ease}, opacity ${ease}`;
  el.offsetWidth; // from where the finger left it
  for (const x of moved) x.style.transform = x.style.background = '';
  if (go && way === 'x') learned('slide');
  if (go) closeLayers(); else el.classList.remove('drag');
  const end = setTimeout(() => settle(), ms + 30);
  settle = () => { clearTimeout(end); settle = () => {}; for (const x of moved) x.style.transition = x.style.visibility = ''; el.classList.remove('drag'); };
}
addEventListener('touchend', () => { if (pull) letGo(); });
addEventListener('touchcancel', () => { if (pull) letGo(false); });

// What you can do with something, or a question: `options` are { label, icon, danger, run }. They run inside the tap, which iOS
// asks for before it opens the share sheet.
function menu(options, question = '') {
  const card = $('#menuCard');
  card.classList.toggle('ask', !!question);
  card.innerHTML = (question ? `<p>${esc(question)}</p>` : '') + options.map((o, i) => `<button data-i="${i}"${o.danger ? ' class="danger"' : ''}>${ICONS[o.icon] || ''}${t(o.label)}</button>`).join('');
  $('#menu').onclick = (e) => {
    const b = e.target.closest('button');
    if ((!b && card.contains(e.target)) || justHeld()) return; // the finger that was holding the bubble may be over it now
    closeLayers();
    if (b) options[b.dataset.i].run?.();
  };
  openLayer($('#menu'));
}
const ask = (question, yes, run) => menu([{ label: yes, danger: true, run }, { label: 'Cancel' }], question);

// ---------- which screen ----------
const SCREENS = ['install', 'pair', 'notify', 'addapp', 'main'];
function showScreen(id) { for (const s of SCREENS) $('#' + s).hidden = s !== id; }

// The laptop's setup shows a QR code that opens Beam with the pairing code filled in.
const pairParam = params.get('pair');
const langParam = params.get('lang');
if (pairParam) { $('#code').value = pairParam.replace(/\D/g, '').slice(0, 6); cleanUrl(); }

const canNotify = !DEMO && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const putOff = (what) => Date.now() - Number(load(`beam.later.${what}`) || 0) < 7 * 24 * 3600 * 1000; // "Not now" lasts a week
const later = (what) => { store(`beam.later.${what}`, String(Date.now())); route(); };
let installPrompt = null; // Chrome on Android hands over its "add to Home screen" dialog

function route() {
  if (isIOS && !standalone && !state.skipInstall && !state.token) {
    $('#notSafari').hidden = !notSafari;
    $('#inSafari').hidden = notSafari;
    $('#skipInstall').textContent = t(notSafari ? 'Continue here instead, without notifications' : 'Continue in Safari instead');
    return showScreen('install');
  }
  if (!state.token) return showScreen('pair');
  refreshStatus();
  if (canNotify && Notification.permission === 'default' && !putOff('notify')) return showScreen('notify');
  if (!DEMO && /Android/.test(navigator.userAgent) && !standalone && !putOff('app')) {
    $('#addNow').hidden = !installPrompt;
    $('#addHow').hidden = !!installPrompt;
    return showScreen('addapp');
  }
  showScreen('main');
  render();
  homeTip();
  if (state.openFriends) { state.openFriends = false; cleanUrl(); openFriends(); }
  refresh();
  connect();
  setupNotifications();
}

// ---------- pairing ----------
async function pair() {
  const code = $('#code').value.replace(/\D/g, '');
  if (code.length !== 6) return toast('Enter the 6-digit code');
  $('#pairBtn').disabled = true;
  try {
    const res = await net.fetch('/api/pair/claim', { method: 'POST', headers: JSON_TYPE, body: JSON.stringify({ code }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Pairing failed');
    state.token = data.token;
    store('beam.token', data.token);
    store('beam.news', NEWS); // it has always looked like this to them
    state.news = false;
    useLanguage(data.user.lang);
    toast('Paired ✓');
    route();
  } catch (e) {
    toast(e.message);
  } finally {
    $('#pairBtn').disabled = false;
  }
}

function unpair() {
  state.token = state.status = null;
  state.items = [];
  state.out = [];
  store('beam.token', null);
  store('beam.status', null);
  disconnect();
  closeLayers(layers.length);
  route();
}

// ---------- notifications ----------
function b64uToBytes(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await (await fetch('/api/vapid')).json();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) });
  }
  await api('/api/subscribe', { method: 'POST', headers: JSON_TYPE, body: JSON.stringify({ subscription: sub.toJSON() }) });
}

function setupNotifications() {
  const sub = $('#notifSub');
  const btn = $('#notifBtn');
  btn.hidden = true;
  if (!canNotify) {
    sub.textContent = t(DEMO ? 'Not in the demo' : isIOS && !standalone ? 'Open Beam from your Home Screen to enable' : 'Not supported in this browser');
    return;
  }
  if (Notification.permission === 'granted') {
    sub.textContent = t('On');
    subscribe().catch(() => { sub.textContent = t('On, but registration failed. Reopen the app'); });
  } else if (Notification.permission === 'denied') {
    sub.textContent = t(isIOS ? 'Blocked. Turn on in iPhone Settings → Notifications → Beam' : 'Blocked. Allow them in your browser\'s settings for this site');
  } else {
    sub.textContent = t('Off');
    btn.hidden = false;
  }
}

async function enableNotifications() {
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') { await subscribe(); toast('Notifications on ✓'); }
  } catch (e) {
    toast(e.message);
  }
  setupNotifications();
}

// ---------- live connection ----------
// While Beam is on screen the server says at once what's new and who's writing. Without it, refresh() asks every 8 s.
const live = { ws: null, up: false, tries: 0, heard: true, retry: null };
function connect() {
  clearTimeout(live.retry);
  if (!state.token || document.hidden || live.ws) return;
  const ws = live.ws = net.socket();
  ws.onopen = () => { live.up = live.heard = true; live.tries = 0; refresh(); };
  ws.onclose = ws.onerror = () => { if (live.ws === ws) lost(); };
  ws.onmessage = (e) => {
    live.heard = true;
    let m = {};
    try { m = JSON.parse(e.data); } catch {} // "pong"
    if (m.type === 'item' || m.type === 'got') refresh();
    else if (m.type === 'presence') refreshStatus();
    else if (m.type === 'typing') writing(m.from);
  };
}
function disconnect() {
  clearTimeout(live.retry);
  const { ws } = live;
  live.ws = null;
  live.up = false;
  if (ws) { ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null; ws.close(); }
}
function lost() {
  disconnect();
  if (state.token && !document.hidden) live.retry = setTimeout(connect, Math.min(30, 2 ** live.tries++) * 1000 * (0.8 + Math.random() * 0.4));
}
setInterval(() => {
  if (!live.up) return;
  if (!live.heard) return lost(); // no answer to the last ping: a phone that changed networks isn't told that the line is dead
  live.heard = false;
  live.ws.send('ping');
}, 25000);

// Someone is writing to you: three dots, for 4 s after the last we heard of it. Only in the conversation with them.
let dots = null;
function writing(from) {
  if (from !== state.chat || from === LAPTOP) return;
  clearTimeout(dots?.timer);
  dots = { timer: setTimeout(() => { dots = null; renderChat(); }, 4000) };
  renderChat();
}
function stopDots() { clearTimeout(dots?.timer); dots = null; }
// And the other way round, while you write to a friend.
let saidAt = 0;
function sayWriting() {
  if (!live.up || state.chat === LAPTOP || Date.now() - saidAt < 3000) return;
  saidAt = Date.now();
  live.ws.send(JSON.stringify({ type: 'typing', to: state.chat }));
}

// ---------- status: you, your laptop and your friends ----------
async function refreshStatus() {
  if (!state.token || document.hidden) return;
  try {
    state.status = await (await api('/api/status')).json();
    state.offline = false;
    store('beam.status', JSON.stringify({ ...state.status, laptopOnline: undefined }));
  } catch {
    if (!state.token) return;
    state.offline = true;
  }
  if (state.status && state.status.me.lang !== lang) useLanguage(state.status.me.lang); // switched on the laptop
  else render();
  // The laptop doesn't announce that it picked something up, so while it owes you a check, look.
  if (state.status?.laptopOnline && state.items.some((i) => !i.incoming && !i.delivered && withWhom(i) === LAPTOP)) refresh();
}
const laptopOff = () => state.status?.laptopOnline === false;

function renderSettings() {
  const sub = $('#laptopSub');
  sub.hidden = !state.offline && !laptopOff();
  sub.textContent = t(state.offline ? 'Can\'t reach the server' : 'It\'s off. Things wait up to 24 h until it\'s back');
  if (!state.status) return;
  $('#meName').textContent = t('Signed in as {name}', { name: state.status.me.name });
  const face = $('#meFace'), { id } = state.status.me;
  if (face.dataset.id !== id) { face.dataset.id = id; face.innerHTML = marble(id); }
}

// ---------- friends ----------
// Everyone on Beam, by where you stand with them. Opened from "Add friends" and from a request's notification.
const STANDING = {
  received: { sub: 'Wants to be friends', acts: [['no', 'No', 'quiet'], ['yes', 'Accept', 'primary']] },
  friend: { sub: '', acts: [['remove', 'Remove', 'quiet']] },
  sent: { sub: 'Request sent', acts: [['no', 'Cancel', 'quiet']] },
  none: { sub: '', acts: [['yes', 'Add', 'primary']] },
};
let peopleShown = '';
function renderPeople() {
  const people = state.status?.people || [];
  const asking = people.filter((p) => p.state === 'received').length; // requests waiting for an answer
  $('#askBadge').hidden = !asking;
  $('#askBadge').textContent = asking;
  const now = JSON.stringify([people, lang]);
  if (now === peopleShown) return;
  peopleShown = now;
  const group = (title, states, empty) => {
    const rows = people.filter((p) => states.includes(p.state)).map((p) => {
      const { sub, acts } = STANDING[p.state];
      return `<div class="item" data-id="${esc(p.id)}"><span class="face">${marble(p.id)}</span><div class="item-main"><div>${esc(p.name)}</div>${sub ? `<div class="item-sub">${t(sub)}</div>` : ''}</div>
        ${acts.map(([act, label, cls]) => `<button class="btn small ${cls}" data-friend="${act}">${t(label)}</button>`).join('')}</div>`;
    }).join('') || (empty ? `<div class="item"><div class="item-main"><div class="item-sub">${t(empty)}</div></div></div>` : '');
    return rows && `<h3 class="group-title">${t(title)}</h3><div class="group glass">${rows}</div>`;
  };
  $('#people').innerHTML = group('Requests', ['received'])
    + group('Add friends', ['none', 'sent'], people.length ? 'Everyone else on Beam is already here' : 'Nobody else yet. Invite someone from Beam on your laptop')
    + group('Your friends', ['friend']);
}
function openFriends() {
  if (!state.token) return;
  if (!$('#friendsSheet').classList.contains('open')) openLayer($('#friendsSheet'));
  refreshStatus();
}
function answerFriend(btn) {
  const act = btn.dataset.friend;
  const p = state.status.people.find((x) => x.id === btn.closest('[data-id]').dataset.id);
  const go = async () => {
    btn.disabled = true;
    try {
      await api(`/api/friends/${p.id}`, { method: act === 'yes' ? 'POST' : 'DELETE' });
      if (act === 'yes') toast(t(p.state === 'received' ? 'You and {name} are friends now' : 'Request sent to {name}', { name: p.name }));
      await refreshStatus();
    } catch (e) {
      toast(e.message);
    }
    btn.disabled = false;
  };
  if (act === 'remove') ask(t('Remove {name}? You won\'t be able to send each other things.', { name: p.name }), 'Remove', go);
  else go();
}

// ---------- what's new ----------
function newsSeen() {
  state.news = false;
  store('beam.news', NEWS);
  $('#news').hidden = true;
}
function openNews() {
  newsSeen();
  tips.quiet = 1; // they've just been told: the next conversation is left in peace
  storeTips();
  const sheet = $('#newsSheet'), id = state.status?.me.id;
  if (!$('.ck', sheet)) {
    for (const el of sheet.querySelectorAll('[data-checks]')) { el.innerHTML = CHECKS; mark(el, Number(el.dataset.checks)); }
    for (const el of sheet.querySelectorAll('[data-who]')) el.innerHTML = marble(el.dataset.who);
  }
  $('.yours', sheet).hidden = !id;
  if (id) $('#myMarble').innerHTML = marble(id);
  sheet.scrollTop = 0;
  openLayer(sheet);
}

// ---------- tips ----------
// One line next to what it explains, one at a time. Each shows up twice at most, and never again once you've done the thing.
const TIPS = { hold: 'Hold a message to save or delete it', slide: 'Slide right to go back', photo: 'Send a photo in one tap' };
const TWICE = 2, KNOWN = 9;
const tips = JSON.parse(load('beam.tips') || '{}'); // tip -> how many times it's been shown, or KNOWN; `quiet`: see openNews
const storeTips = () => store('beam.tips', JSON.stringify(tips));
let tip = null;
const writingNow = () => document.activeElement === field || (state.chat && field.value.trim()) || state.out.some((o) => !o.id && !o.failed);
// Of the ones that fit here, the one they've seen least. `put` places it; it appears in a moment, if nothing else is going on.
function offerTip(ids, put) {
  endTip(true);
  const id = ids.filter((x) => (tips[x] || 0) < TWICE).sort((a, b) => (tips[a] || 0) - (tips[b] || 0))[0];
  if (!id || writingNow()) return;
  const el = node('nudge', esc(t(TIPS[id])));
  put(el);
  tip = { id, el, timer: setTimeout(() => {
    if (document.hidden || writingNow()) return endTip(true);
    el.textContent = t(TIPS[id]); // the account's language may have just arrived
    el.classList.add('show');
    tips[id] = (tips[id] || 0) + 1;
    storeTips();
    tip.timer = setTimeout(endTip, 6000);
  }, 800) };
}
function endTip(now = false) {
  if (!tip) return;
  const { el, timer } = tip, inChat = $('.foot').contains(el);
  clearTimeout(timer);
  tip = null;
  const out = () => {
    const h = inChat ? el.offsetHeight + 9 : 0;
    el.remove();
    if (!inChat) return;
    grow();
    // The conversation takes back the line it had left for it, without a jump.
    if (now !== true && !still && atEnd) bubbles.animate([{ transform: `translateY(${-h}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  };
  el.classList.remove('show');
  if (now === true || still) out(); else setTimeout(out, 350);
}
function learned(id) {
  if (tips[id] === KNOWN) return;
  tips[id] = KNOWN;
  storeTips();
  if (tip?.id === id) endTip();
}
function homeTip() {
  if (state.chat || state.news || tips.quiet || $('#main').hidden) return;
  const row = $('#rows .row');
  if (row) offerTip(['photo'], (el) => row.append(el));
}
function chatTip(who) {
  if (tips.quiet) { delete tips.quiet; return storeTips(); }
  if (keyboard) return; // both are for a finger
  offerTip([...(messages(who).length ? ['hold'] : []), 'slide'], (el) => { $('.foot').prepend(el); grow(); });
}

// ---------- the conversations ----------
const withWhom = (i) => (i.from_user === i.to_user ? LAPTOP : i.incoming ? i.from_user : i.to_user);
const inOut = (o) => !o.id || !state.items.some((i) => i.id === o.id); // once the server lists it, that's the one that counts
const messages = (who) => [...state.items.filter((i) => withWhom(i) === who).reverse(), ...state.out.filter((o) => o.to === who && inOut(o))];
const unread = (who) => state.items.some((i) => i.incoming && withWhom(i) === who && i.created > seenOf(who));
const seenOf = (who) => state.seen[who] ?? Number(load('beam.lastSeen') || 0); // up to 3.x there was one inbox for everybody
const checksOf = (m) => (m.to ? (m.id ? 1 : 0) : m.delivered ? 2 : 1); // `to` is only on what's still in `out`

// Your laptop first, then your friends by the last thing between you.
function people() {
  const list = (state.status?.friends || []).map((f) => ({ key: f.id, name: f.name, friend: true }));
  for (const i of state.items) { // not a friend anymore, but there's still something of theirs
    const key = withWhom(i);
    if (key !== LAPTOP && !list.some((p) => p.key === key)) list.push({ key, name: (i.incoming ? i.from_name : i.to_name) || '?', friend: !state.status });
  }
  for (const p of list) p.last = messages(p.key).at(-1);
  list.sort((a, b) => (b.last?.created || 0) - (a.last?.created || 0));
  return [{ key: LAPTOP, name: t('My laptop'), friend: true, last: messages(LAPTOP).at(-1) }, ...list];
}
const faceOf = (who) => (who === LAPTOP ? laptopArt() : marble(who));

function markSeen(who) {
  const newest = Math.max(0, ...state.items.filter((i) => i.incoming && withWhom(i) === who).map((i) => i.created));
  if (newest <= seenOf(who)) return;
  state.seen[who] = newest;
  store('beam.seen', JSON.stringify(state.seen));
}

let refreshing = false, again = false;
async function refresh() {
  if (!state.token || document.hidden) return;
  if (refreshing) { again = true; return; }
  refreshing = true;
  try {
    take(await (await api('/api/items')).json());
  } catch (e) {
    console.warn(e);
  }
  refreshing = false;
  if (again) { again = false; refresh(); }
}
function take(items) {
  const had = new Set(state.items.map((i) => i.id));
  if (dots && items.some((i) => i.incoming && !had.has(i.id) && withWhom(i) === state.chat)) stopDots(); // that's what they were writing
  state.items = items;
  state.offline = false;
  state.out = state.out.filter(inOut);
  const alive = new Set([...items, ...state.out].map((i) => i.id));
  for (const [id, b] of state.blobs) if (!alive.has(id)) { if (b) URL.revokeObjectURL(b.url); state.blobs.delete(id); }
  if (state.chat) markSeen(state.chat);
  render();
  for (const item of items) if (item.kind === 'file' && item.size <= PREFETCH_MAX && !state.blobs.has(item.id)) prefetch(item);
  if (state.openItem) {
    const item = items.find((i) => i.id === state.openItem);
    state.openItem = null;
    cleanUrl();
    if (item) openChat(withWhom(item), item.id);
  }
}

async function prefetch(item) {
  state.blobs.set(item.id, null);
  renderChat();
  try {
    const blob = await (await api(`/api/items/${item.id}`)).blob();
    state.blobs.set(item.id, { blob, url: URL.createObjectURL(blob) });
  } catch {
    state.blobs.delete(item.id);
  }
  renderChat();
}
const blobOf = (m) => m.file || state.blobs.get(m.id);

function render() {
  $('#net').hidden = !state.offline;
  $('#news').hidden = !state.news;
  renderHome();
  renderPeople();
  renderSettings();
  renderChat();
}

// Puts `want` in `box`, in order, without touching what's already in its place.
function arrange(box, want) {
  let at = box.firstElementChild;
  for (const el of want) if (el === at) at = at.nextElementSibling; else box.insertBefore(el, at);
  while (at) { const next = at.nextElementSibling; at.remove(); at = next; }
}

// ---------- home ----------
const rows = new Map(); // person -> their row
function renderHome() {
  arrange($('#rows'), people().map((p) => {
    let row = rows.get(p.key);
    if (!row) {
      row = document.createElement('div');
      row.className = 'row glass';
      row.dataset.key = p.key;
      row.innerHTML = `<button class="row-open"><span class="face">${faceOf(p.key)}</span><span class="row-main"><span class="row-top"><b></b><time></time></span>
        <span class="row-last">${CHECKS}<span class="last"></span><i class="dot"></i></span></span></button><button class="round" data-pick>${ICONS.photo}</button>`;
      rows.set(p.key, row);
    }
    const m = p.last, fresh = unread(p.key), last = $('.last', row);
    $('b', row).textContent = p.name;
    $('time', row).textContent = m ? shortTime(m.created) : '';
    last.textContent = !m ? (p.key === LAPTOP && laptopOff() ? t('Off. It\'ll get it when it\'s back') : '')
      : m.failed ? t('Couldn\'t send') : m.kind === 'text' ? m.text.trim().replace(/\s+/g, ' ').slice(0, 90) : isPhoto(m) ? t('Photo') : m.name;
    last.classList.toggle('bad', !!m?.failed);
    last.classList.toggle('hint', !m);
    $('.row-last', row).hidden = !last.textContent;
    $('.ck', row).hidden = !m || m.incoming || !!m.failed || !checksOf(m);
    if (m) mark(row, checksOf(m));
    $('.dot', row).hidden = !fresh;
    row.classList.toggle('new', fresh);
    const pick = $('[data-pick]', row);
    pick.hidden = !p.friend;
    pick.setAttribute('aria-label', t('Send {name} photos or files', { name: p.name }));
    return row;
  }));
}
// The phone's own way of writing the time, 14:05 or 2:05 PM, whatever language Beam is in.
const clock = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const daysAgo = (ts) => Math.round((new Date(new Date().toDateString()) - new Date(new Date(ts).toDateString())) / 86400000);
const dayName = (ts) => (daysAgo(ts) === 1 ? t('Yesterday') : new Date(ts).toLocaleDateString(lang, { weekday: 'long' }));
const shortTime = (ts) => (daysAgo(ts) < 1 ? clock(ts) : dayName(ts));
const fullTime = (ts) => (daysAgo(ts) < 1 ? clock(ts) : `${dayName(ts)} ${clock(ts)}`);
const fmtSize = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;

// ---------- a conversation ----------
const chat = $('#chat'), log = $('#log'), bubbles = $('#bubbles'), field = $('#text'), say = $('#say');
const mate = Object.assign(document.createElement('span'), { id: 'mate' }); // their marble, next to the last thing they said
const parts = new Map(); // what's drawn in the open conversation, by message
const names = new Map(); // server id -> the key its bubble had while it was on its way, so it stays the same bubble
let atEnd = true, lively = false;

function openChat(who, item) {
  if (state.chat !== who) {
    closeLayers(layers.length);
    stopDots();
    saidAt = 0;
    parts.clear();
    bubbles.replaceChildren();
    state.chat = who;
    mate.innerHTML = faceOf(who);
    $('#chatFace').innerHTML = faceOf(who);
    field.value = state.drafts.get(who) || '';
    atEnd = true;
    lively = false;
    openLayer(chat, (now) => {
      state.drafts.set(who, field.value);
      field.blur();
      $('#main').classList.toggle('now', !!now);
      $('#main').classList.remove('under');
      $('#main').inert = false;
      if (state.chat === who) state.chat = null;
      stopDots();
      renderHome();
      homeTip();
    });
    $('#main').classList.remove('now');
    $('#main').classList.add('under');
    $('#main').inert = true;
    grow();
  }
  markSeen(who);
  render();
  if (!lively) chatTip(who);
  lively = true; // from here on, what's new comes in with a bounce
  toEnd();
  const el = item && parts.get(names.get(item) || item)?.el;
  if (el) {
    atEnd = false;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 2500);
  }
}
const toEnd = () => { log.scrollTop = log.scrollHeight; };
log.addEventListener('scroll', () => { atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 70; }, { passive: true });
// A photo that has just loaded, or a bubble that grew: whoever was at the end stays there.
new ResizeObserver(() => { if (atEnd) toEnd(); }).observe(bubbles);

function renderChat() {
  const who = state.chat;
  if (!who) return;
  const p = people().find((x) => x.key === who);
  $('#chatName').textContent = p?.name || $('#chatName').textContent;
  $('#chatSub').hidden = who !== LAPTOP || !laptopOff();
  $('#chatSub').textContent = t('Off. It\'ll get it when it\'s back');
  field.placeholder = who === LAPTOP ? t('For your laptop') : t('Message {name}', { name: p?.name || '' });
  field.setAttribute('aria-label', field.placeholder);
  say.hidden = p?.friend === false;
  $('#gone').hidden = !say.hidden;

  const list = messages(who), want = [];
  let before = 0, theirs = null;
  const part = (key, sig, make) => {
    let it = parts.get(key);
    if (!it || it.sig !== sig) {
      const el = make();
      if (lively && !it) el.classList.add('born');
      parts.set(key, it = { el, sig });
    }
    want.push(it.el);
    return it.el;
  };
  for (const m of list) {
    const key = names.get(m.id) || m.key || m.id, b = blobOf(m);
    if (m.created - before > 3600000) part(`t${key}`, fullTime(m.created), () => node('when', esc(fullTime(m.created))));
    before = m.created;
    const el = part(key, JSON.stringify([m.kind === 'text' ? m.text : m.name, b === undefined ? 0 : b ? 1 : 2, b?.bad, m.failed || '', lang]), () => bubble(m, b));
    el.dataset.id = m.key || m.id;
    if (m.incoming) theirs = el;
    else {
      mark(el, m.failed ? 0 : checksOf(m));
      el.classList.toggle('going', !!m.to && !m.id && !m.failed);
      $('.up circle:last-child', el)?.setAttribute('stroke-dasharray', `${Math.round((m.p || 0) * 100)} 100`);
    }
  }
  if (dots) theirs = part('dots', '', () => node('line in dots', '<div class="bub"><p><i></i><i></i><i></i></p></div>'));
  else parts.delete('dots');
  if (!want.length) part('hush', `${who}${p?.name}${lang}`, () => node('hush', `<span class="face">${faceOf(who)}</span><p>${t(who === LAPTOP
    ? 'Copy something on your laptop, press <b>Ctrl+Alt+B</b> and choose your phone. It shows up here.' : 'What you send each other shows up here, and is gone after 24 hours.')}</p>`));
  if (theirs) { if (mate.parentNode !== theirs) theirs.append(mate); } else mate.remove();
  const stay = atEnd;
  arrange(bubbles, want);
  if (stay) toEnd();
}
const node = (cls, html) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; return el; };

// ---------- bubbles ----------
const CHECKS = '<span class="ck"><svg viewBox="0 0 20 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 6.8 5 10.2 13 1.6"/><path d="M8.6 9.7 9.1 10.2 17.8 1.6"/></svg></span>';
// One check: sent. Two: it reached them. Never blue: Beam doesn't know whether they read it.
const mark = (el, n) => { const c = $('.ck', el); if (c) c.className = `ck${n > 1 ? ' two' : n ? ' one' : ''}`; };
const RING = (cls = '') => `<svg class="ring ${cls}" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="14.5" stroke="currentColor" opacity=".25"/><circle cx="17" cy="17" r="14.5" stroke="currentColor" pathLength="100" stroke-dasharray="${cls ? 28 : 0} 100"/></svg>`;
const isPhoto = (m) => m.kind === 'file' && /^image\//.test(m.mime);
const withLinks = (text) => text.split(/(https?:\/\/[^\s<>"]*[^\s<>"'.,;:!?)\]}])/).map((s, i) => (i % 2 ? `<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(s)}</a>` : esc(s))).join('');

function bubble(m, b) {
  const checks = m.incoming ? '' : CHECKS, up = m.incoming ? '' : `<span class="up">${RING()}</span>`;
  const failed = m.failed ? `<span class="failed">${t('{why} · tap to retry', { why: esc(tError(m.failed)) })}</span>` : '';
  let cls = '', html;
  if (m.kind === 'text') html = `<p>${withLinks(m.text)}${checks}</p>${failed}`;
  else if (isPhoto(m) && !b?.bad && (b || m.size <= PREFETCH_MAX)) {
    cls = b ? 'pic' : 'pic wait';
    html = (b ? `<img src="${b.url}" alt="${esc(m.name)}" draggable="false">` : RING('spin')) + up + checks + failed;
  } else {
    const [, type = ''] = /\.(?=\d*[a-z])([a-z0-9]{1,4})$/i.exec(m.name) || [];
    cls = 'doc';
    html = `<span class="tile${type.length > 3 ? ' long' : ''}">${type.toUpperCase() || ICONS.file}</span><div class="doc-main"><div class="doc-name">${esc(m.name)}</div><div class="doc-size">${b === null ? t('Loading…') : fmtSize(m.size)}</div>${failed}</div>`
      + (m.incoming ? ICONS.download : up + checks);
  }
  const line = node(`line ${m.incoming ? 'in' : 'me'}`, `<div class="bub ${cls}" tabindex="0">${html}</div>`);
  // A picture this browser can't show (an iPhone's HEIC on Android, say) is a file like any other.
  const img = $('.pic > img', line);
  if (img) img.onerror = () => { const x = blobOf(m); if (x) { x.bad = true; renderChat(); } };
  return line;
}

const messageAt = (el) => { const id = el.closest?.('.line[data-id]')?.dataset.id; return state.out.find((o) => o.key === id) || state.items.find((i) => i.id === id); };
const copy = async (text) => toast((await copyText(text)) ? 'Copied ✓' : 'Couldn\'t copy');

function save(m) {
  const b = blobOf(m);
  if (b === null) return toast('Still loading…');
  if (!b) return prefetch(m); // too big to have been fetched on its own
  const file = new File([b.blob], m.name, { type: m.mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file] }).catch((e) => { if (e.name !== 'AbortError') toast(e.message); });
  } else {
    Object.assign(document.createElement('a'), { href: b.url, download: m.name }).click();
  }
}

async function remove(m) {
  if (m.to) { state.out = state.out.filter((o) => o !== m); return render(); } // it never left
  try {
    await api(`/api/items/${m.id}`, { method: 'DELETE' });
    state.items = state.items.filter((i) => i.id !== m.id);
    render();
  } catch (e) {
    toast(e.message);
  }
}

function openViewer(m) {
  state.viewing = m;
  $('#viewerImg').src = blobOf(m).url;
  openLayer($('#viewer'), () => { state.viewing = null; });
}

function tapped(m) {
  if (m.failed) return send(m);
  if (m.kind === 'text') return copy(m.text);
  const b = blobOf(m);
  if (isPhoto(m) && b && !b.bad) openViewer(m); else save(m);
}
function options(m) {
  menu([
    m.kind === 'text' ? { label: 'Copy', icon: 'copy', run: () => copy(m.text) } : { label: 'Save / Share', icon: 'download', run: () => save(m) },
    ...(m.to && !m.failed ? [] : [{ label: 'Delete', icon: 'trash', danger: true, run: () => remove(m) }]),
  ]);
}

// Holding a bubble opens what you can do with it. iOS says nothing about a long press, so it's timed here; Android and a mouse
// send "contextmenu".
let hold = null, holding = false, heldAt = 0;
const justHeld = () => holding || Date.now() - heldAt < 400; // letting go isn't a tap, however late it comes
const held = (el) => { clearTimeout(hold); heldAt = Date.now(); const m = messageAt(el); if (m) { learned('hold'); options(m); } };
bubbles.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || !messageAt(e.target)) return;
  const { target, clientX: x, clientY: y } = e;
  clearTimeout(hold);
  hold = setTimeout(() => { holding = true; held(target); }, 460);
  bubbles.onpointermove = (ev) => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 10) clearTimeout(hold); };
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { clearTimeout(hold); if (holding) { holding = false; heldAt = Date.now(); } }, true);
bubbles.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!justHeld() && !$('#menu').classList.contains('open')) held(e.target); });
bubbles.addEventListener('click', (e) => {
  if (justHeld()) return e.preventDefault();
  if (e.target.closest('a')) return;
  const m = messageAt(e.target);
  if (m && e.target.closest('.bub')) tapped(m);
});
bubbles.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.target.closest('a')) { const m = messageAt(e.target); if (m) tapped(m); } });

// ---------- sending ----------
let seq = 0;
// Your bubble is there at once; its check comes when the server has it.
function add(to, m) {
  const o = { key: `o${++seq}`, to, created: Date.now(), p: 0, failed: '', ...m };
  state.out.push(o);
  endTip(true);
  return o;
}
async function send(o) {
  o.failed = '';
  o.p = 0;
  render();
  const text = o.kind === 'text';
  const headers = { Authorization: `Bearer ${state.token}`, 'X-Kind': o.kind, ...(text ? { 'Content-Type': 'text/plain; charset=utf-8' } : { 'X-Name': encodeURIComponent(o.name), 'Content-Type': o.mime }) };
  try {
    const { status, data } = await net.upload(`/api/send?from=phone&${o.to === LAPTOP ? 'to=laptop' : `user=${encodeURIComponent(o.to)}`}`, text ? o.text : o.file.blob, headers, (p) => { o.p = p; renderChat(); });
    if (status === 401) { unpair(); throw new Error('Not paired'); }
    if (status < 200 || status >= 300) throw new Error(data.error || `Error ${status}`);
    o.id = data.ids[0];
    names.set(o.id, o.key);
    if (o.file) state.blobs.set(o.id, o.file);
    // The laptop takes a second to say it has it, and only the feed knows.
    if (o.to === LAPTOP && data.laptopOnline) for (const s of [1.5, 5]) setTimeout(() => { if (state.items.some((i) => i.id === o.id && !i.delivered)) refresh(); }, s * 1000);
  } catch (e) {
    o.failed = e.message;
  }
  render();
  if (!o.failed) refresh();
}
function sendText(text, to = state.chat) {
  if (!text.trim()) return;
  atEnd = true;
  send(add(to, { kind: 'text', text }));
}
async function sendFiles(files, to = state.chat) {
  atEnd = true;
  const all = [...files].map((f) => add(to, { kind: 'file', name: f.name, mime: f.type || 'application/octet-stream', size: f.size, file: { blob: f, url: URL.createObjectURL(f) } }));
  render();
  for (const o of all) await send(o); // one at a time, so on a slow line the first ones get there
}

// Choosing photos or files for someone, from their row or from the conversation, which opens to show how it goes.
let pickFor = null;
function pick(who, camera = false) {
  pickFor = who;
  $(camera ? '#cameraInput' : '#fileInput').click();
}
for (const id of ['#fileInput', '#cameraInput']) {
  $(id).onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length || !pickFor) return;
    openChat(pickFor);
    sendFiles(files, pickFor);
  };
}

async function paste() {
  const who = state.chat;
  try {
    // Pasting an image from the clipboard (e.g. a screenshot) works too where the browser allows it.
    if (navigator.clipboard.read) {
      for (const it of await navigator.clipboard.read()) {
        const type = it.types.find((x) => x.startsWith('image/'));
        if (type) return sendFiles([new File([await it.getType(type)], `pasted-${Date.now()}.${type.split('/')[1]}`, { type })], who);
      }
    }
    const text = await navigator.clipboard.readText();
    if (!text) return toast('Clipboard is empty');
    if (who === LAPTOP) return sendText(text, who);
    field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end'); // for a friend, you get to see it first
    grow();
    field.focus();
  } catch {
    toast('Couldn\'t read the clipboard');
  }
}

// ---------- the composer ----------
function grow() {
  field.style.height = '';
  field.style.height = `${Math.min(142, field.scrollHeight)}px`;
  say.classList.toggle('full', !!field.value.trim());
  chat.style.setProperty('--foot', `${$('.foot').offsetHeight + 12}px`);
  if (atEnd) toEnd();
}
field.addEventListener('input', () => { grow(); if (field.value.trim()) sayWriting(); });
field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && keyboard && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
field.addEventListener('paste', (e) => { if (e.clipboardData.files.length) { e.preventDefault(); sendFiles(e.clipboardData.files); } });
function submit() {
  const text = field.value;
  if (!text.trim()) return;
  field.value = '';
  grow();
  field.focus();
  sendText(text);
}
$('#sendBtn').onclick = submit; // not a form: a sandboxed page, like the demo's, won't submit one
$('#sendBtn').onmousedown = (e) => e.preventDefault(); // or the tap would close the keyboard first

// The iPhone's keyboard covers the page instead of making it smaller, so the conversation is fitted into what's left.
function fit() {
  const v = window.visualViewport, up = !!v && document.activeElement === field && v.scale < 1.05 && v.height < document.documentElement.clientHeight - 90;
  chat.classList.toggle('keys', up);
  chat.style.height = up ? `${v.height}px` : '';
  chat.style.top = up ? `${v.offsetTop}px` : '';
  chat.style.setProperty('--foot', `${$('.foot').offsetHeight + 12}px`);
  if (atEnd) toEnd();
}
for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, fit);
field.addEventListener('focus', () => { endTip(true); fit(); });
field.addEventListener('blur', () => { fit(); window.scrollTo(0, 0); }); // iOS leaves the page where the keyboard pushed it

// ---------- wiring ----------
$('#mark').innerHTML = beamMark();
$('#newsFace').innerHTML = beamMark();
paintClusters();
$('#skipInstall').onclick = () => { state.skipInstall = true; route(); };
$('#pairBtn').onclick = pair;
$('#code').addEventListener('input', (e) => { if (e.target.value.replace(/\D/g, '').length === 6) pair(); });
$('#notifBtn').onclick = enableNotifications;
const copyLink = async (link) => toast((await copyText(link)) ? 'Link copied ✓' : 'Couldn\'t copy');
$('#copyForSafari').onclick = () => copyLink(`${location.origin}/${pairParam ? `?pair=${encodeURIComponent(pairParam)}&lang=${lang}` : ''}`);
$('#notifyOn').onclick = async () => { await enableNotifications(); if (Notification.permission === 'default') later('notify'); else route(); };
$('#notifyLater').onclick = () => later('notify');
$('#addNow').onclick = async () => { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; later('app'); };
$('#addLater').onclick = () => later('app');
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  if (!$('#addapp').hidden) route(); // it can arrive after the screen is up
});

$('#rows').addEventListener('click', (e) => {
  const who = e.target.closest('.row')?.dataset.key;
  if (who && e.target.closest('[data-pick]')) { learned('photo'); pick(who); }
  else if (who) openChat(who);
});
$('#addFriends').onclick = openFriends;
$('#settingsBtn').onclick = () => { openLayer($('#settings')); refreshStatus(); };
for (const id of ['#back', '#settingsClose', '#friendsClose', '#guideClose', '#newsDone', '#viewerClose']) $(id).onclick = () => closeLayers();
$('#pickBtn').onclick = () => pick(state.chat);
$('#cameraBtn').onclick = () => pick(state.chat, true);
$('#pasteBtn').onclick = paste;
$('#viewerSave').onclick = () => state.viewing && save(state.viewing);
$('#people').addEventListener('click', (e) => { const b = e.target.closest('[data-friend]'); if (b) answerFriend(b); });

$('#langSeg').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-lang]');
  if (!b || b.classList.contains('on')) return;
  try {
    const me = await (await api('/api/me', { method: 'POST', headers: JSON_TYPE, body: JSON.stringify({ lang: b.dataset.lang }) })).json();
    if (state.status) state.status.me = me;
    useLanguage(me.lang);
  } catch (err) {
    toast(err.message);
  }
});
$('#testBtn').onclick = async () => {
  if (DEMO) return toast('Not in the demo');
  try {
    const { sent } = await (await api('/api/test-push', { method: 'POST' })).json();
    toast(sent ? 'Sent! Check your notifications' : 'Turn on notifications first');
  } catch (e) {
    toast(e.message);
  }
};
$('#guideBtn').onclick = () => openLayer($('#guide'));
$('#newsBtn').onclick = $('#newsOpen').onclick = openNews;
$('#newsClose').onclick = () => {
  const h = $('#news').offsetHeight + 11;
  newsSeen();
  if (!still) for (const el of [$('#rows'), $('#addFriends')]) el.animate([{ transform: `translateY(${h}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
};
$('#copyLinkBtn').onclick = () => copyLink(`${location.origin}/api/send?to=laptop&t=${encodeURIComponent(state.token)}`);
$('#unpairBtn').onclick = () => ask(t('Unpair this phone? You\'ll need a new code from the laptop.'), 'Unpair', unpair);

document.addEventListener('visibilitychange', () => { if (document.hidden) disconnect(); else { refresh(); refreshStatus(); connect(); } });
addEventListener('online', connect);

function start() {
  if (DEMO) { const { seen, ...server } = beamDemo(langParam); Object.assign(net, server); state.seen = seen; }
  if (!DEMO && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js');
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data?.type === 'open' && e.data.tab === 'friends') openFriends();
      else if (e.data?.type === 'open') state.openItem = e.data.id;
      refresh();
    });
  }
  setInterval(() => { if (!live.up) refresh(); }, 8000);
  setInterval(refreshStatus, 20000);
  if (history.state?.n) history.replaceState(null, ''); // reloaded with something open: it starts at home
  useLanguage(langParam || load('beam.lang') || (DEMO ? 'en' : 'es'));
  route();
}
if (DEMO && typeof beamDemo === 'undefined') document.head.append(Object.assign(document.createElement('script'), { src: '/demo.js', onload: start }));
else start();
