// Beam's own window: who you can send to, everything sent and received, settings and friends. `$`, glass and drawings
// come from kit.js.
const card = $('#card');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  arrowUp: P('<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>'),
  arrowDown: P('<path d="M12 5v14M5.5 12.5 12 19l6.5-6.5"/>'),
  check: P('<path d="M20 6 9 17l-5-5"/>'),
  alert: P('<path d="M12 8v5M12 16.5h.01"/><circle cx="12" cy="12" r="9.5"/>'),
  gear: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  x: P('<path d="M18 6 6 18M6 6l12 12"/>'),
  back: P('<path d="m15 18-6-6 6-6"/>'),
  copy: P('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  download: P('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>'),
  folder: P('<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>'),
  trash: P('<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>'),
  retry: P('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>'),
  external: P('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>'),
  text: P('<path d="M4 7V4h16v3M9 20h6M12 4v16"/>'),
  globe: P('<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z"/>'),
  inbox: P('<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.6 5h12.8L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>'),
  phone: P('<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'),
  user: P('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
};
const paintIcons = (root = document) => {
  for (const n of root.querySelectorAll('[data-icon]')) if (!n.querySelector('svg') && ICONS[n.dataset.icon]) n.insertAdjacentHTML('afterbegin', ICONS[n.dataset.icon]);
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fileUrl = (p) => 'file:///' + encodeURI(p.replace(/\\/g, '/')).replace(/#/g, '%23').replace(/\?/g, '%3F');
const fmtSize = (n) => !n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const ago = (ts) => {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 45) return t('now');
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  return new Date(ts).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
};
const isUrl = (t) => /^https?:\/\/\S+$/.test((t || '').trim());

let S = null;
let filter = 'all';
let lastListKey = '';
let dialogOpen = false;
let nowTimer = null;
let recording = false;
let internalDrag = false;
let batch = null;

const target = () => S?.targets.find((t) => t.key === S.target) || { short: t('your phone'), label: t('My phone') };

function toast(msg) {
  const box = $('#toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('show'), 2000);
}

// ---------- what's going on right now ----------
function say(state, text = '', ms = 0) {
  clearTimeout(nowTimer);
  $('#now').dataset.state = state;
  if (text) $('#nowText').textContent = text;
  if (ms) nowTimer = setTimeout(() => say('idle'), ms);
}

// Sent, but nobody will notice yet.
const WARN = {
  later: ['waiting', '{name} will get it next time they open Beam (within 24 h)'],
  muted: ['not notified', 'Your phone won\'t be notified. Turn on notifications in Beam on the phone'],
};
const warnText = (h) => t(WARN[h.warn][1], { name: h.toLabel });

function showSending() {
  const busy = S.history.filter((h) => h.status === 'sending');
  if (busy.length) {
    batch ??= new Set();
    for (const h of busy) batch.add(h.id);
    return say('busy', batch.size > 1 ? t('Sending {i} of {n}…', { i: batch.size - busy.length + 1, n: batch.size }) : t('Sending…'));
  }
  if (!batch) return;
  const entries = S.history.filter((h) => batch.has(h.id)), failed = entries.filter((e) => e.status === 'failed'), warned = entries.find((e) => e.warn);
  batch = null;
  if (failed.length) say('error', `${failed.length > 1 ? t('{n} couldn\'t be sent', { n: failed.length }) : t('Couldn\'t send')} · ${tError(failed[0].error || 'Try again')}`, 5000);
  else if (warned) say('done', warnText(warned), 5000);
  else say('idle');
}

// ---------- events from main ----------
beam.onUi((m) => {
  if (m.type === 'open') {
    card.classList.remove('leaving', 'shown', 'seen');
    card.classList.toggle('top', m.from === 'top');
    closeSheet();
    if ($('#now').dataset.state !== 'busy') say('idle');
    void card.offsetWidth;
    requestAnimationFrame(() => card.classList.add('shown'));
    $('#writeText').focus();
    if (m.highlight) highlight(m.highlight);
  } else if (m.type === 'show') {
    if (m.highlight) highlight(m.highlight);
  } else if (m.type === 'picture') {
    usePicture(m);
    paintGlass(card, 18, 18, false, 0.7);
  } else if (m.type === 'close') {
    card.classList.add('leaving');
    card.classList.remove('shown');
  } else if (m.type === 'blur') {
    // It leaves when you go do something else, unless this window is the only place to drop things on.
    if (!dialogOpen && !recording && S?.settings.canDragPop) beam.hide();
  } else if (m.type === 'drag') {
    dragAround(m.on);
  } else if (m.type === 'settings') {
    openSheet('#sheet');
    const row = $('#graphicsSeg').closest('.srow'); // scrollIntoView would also push the sheet sideways while it slides in
    $('#sheet .sheet-body').scrollTop = row.offsetTop - 160;
  } else if (m.type === 'news') {
    openNews();
  } else if (m.type === 'friends') {
    openSheet('#friendsSheet');
  } else if (m.type === 'received') {
    setTimeout(() => highlight(m.id, false), 50);
  }
});

function highlight(id, scroll = true) {
  if (filter === 'out') setFilter('all');
  const row = document.querySelector(`.row[data-id="${id}"]`);
  if (!row) return;
  if (scroll) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  row.classList.remove('flash');
  void row.offsetWidth;
  row.classList.add('flash');
}

// ---------- state rendering ----------
beam.onState((s) => { S = s; render(); });
beam.state().then((s) => { S = s; render(); });

// Everything on screen is written again; the parts that only redraw when their data changes are told it did.
function useLanguage(l) {
  setLang(l);
  paintIcons();
  lastTargetsKey = lastListKey = lastFriendsKey = lastPeopleKey = '';
  for (const b of document.querySelectorAll('#langSeg button')) b.classList.toggle('on', b.dataset.lang === l);
}

let shownLang = null;
function render() {
  if (!S) return;
  light = S.settings.light;
  document.documentElement.classList.toggle('light', light);
  if (S.lang !== shownLang) { shownLang = S.lang; useLanguage(S.lang); }
  const conn = $('#conn');
  const c = S.status.conn;
  conn.className = 'conn ' + c;
  conn.lastElementChild.textContent = t({ online: 'Connected', polling: 'Connected (slow)', connecting: 'Connecting…', offline: 'Offline' }[c] || c);
  conn.title = c === 'polling' ? t('This network blocks live connections; checking every 20 s instead') : '';
  renderTargets();
  renderList();
  renderSettings();
  showSending();
}

// ---------- who gets it ----------
let lastTargetsKey = '';
function renderTargets() {
  const asking = (S.status.people || []).filter((p) => p.state === 'received').length; // requests waiting for an answer
  const key = JSON.stringify([S.target, S.targets.map((x) => [x.key, x.label]), asking]);
  if (key === lastTargetsKey) return;
  lastTargetsKey = key;
  $('#who').innerHTML = S.targets.map((x) => `<button class="pal${x.user ? '' : ' mine'}${x.key === S.target ? ' on' : ''}" data-key="${esc(x.key)}" style="--glow:${glowOf(x)}" title="${esc(t('Send to {to}', { to: x.label }))}">
    <div>${faceOf(x)}</div><span>${esc(x.user ? x.label : t('Phone'))}</span></button>`).join('')
    + `<button class="pal" id="addChip" title="${esc(t('Add friends'))}"><div><i class="plus">${ICONS.plus}</i>${asking ? `<b>${asking}</b>` : ''}</div><span>${t('Add')}</span></button>`;
  writeHint();
}
const writeHint = () => { const x = target(); $('#writeText').placeholder = x.user ? t('Message {name}', { name: x.label }) : t('Text for your phone'); };
$('#who').addEventListener('click', async (e) => {
  if (e.target.closest('#addChip')) return openSheet('#friendsSheet');
  const one = e.target.closest('[data-key]');
  if (one) { await beam.setTarget(one.dataset.key); $('#writeText').focus(); }
});
$('#who').addEventListener('wheel', (e) => { $('#who').scrollLeft += e.deltaY; });

function renderList() {
  const items = S.history.filter((h) => filter === 'all' || h.dir === filter);
  const key = filter + JSON.stringify(items.map((h) => [h.id, h.status, h.seen, h.savedTo, h.warn, ago(h.time)]));
  if (key === lastListKey) return;
  lastListKey = key;
  const list = $('#list');
  if (!items.length) {
    list.innerHTML = `<div class="empty"><div class="e-ico">${beamMark()}</div><b>${t(filter === 'out' ? 'Nothing sent yet' : 'Nothing here yet')}</b>
      ${t(filter === 'in' ? 'Things from your phone and friends land here.' : 'Copy something and press the shortcut, or drag it to the top of the screen.')}</div>`;
  } else {
    list.innerHTML = items.map(rowHtml).join('');
  }
  paintIcons(list);
}

const icoKey = (name) => { const i = (name || '').lastIndexOf('.'); return i > 0 ? name.slice(i).toLowerCase() : ''; }; // as path.extname does in main.js
// Whose it is: the marble on its corner. Yours have checks, like in any chat.
function rowHtml(h) {
  const who = h.dir === 'in' ? { key: h.fromKey, user: h.from && (h.fromKey || h.from), name: h.from || t('Phone') } : { key: h.toKey, user: h.toKey, name: h.toLabel || t('Phone') };
  if (!who.key) who.key = who.user;
  const photo = h.kind === 'file' && h.path && /^image\/(png|jpe?g|gif|webp|bmp|svg)/.test(h.mime || '');
  // A text is already written right next to it, so only whose it is; a file has something to show.
  const thumb = h.kind === 'text' ? `<span class="marble whole">${faceOf(who)}</span>` : `<img src="${photo ? fileUrl(h.path) : tile(h.name, S.settings.icons[icoKey(h.name)])}" alt="" loading="lazy"><span class="marble">${faceOf(who)}</span>`;
  const name = h.kind === 'text' ? h.text.trim().split('\n')[0].slice(0, 120) : h.name;

  const done = h.status === 'sent' || h.dir === 'in';
  const checks = h.dir === 'out' && done ? CHECKS.replace('class="ck"', `class="ck ${h.warn ? 'one' : 'two'}"${h.warn ? ` title="${esc(warnText(h))}"` : ''}`) : '';
  const sub = h.status === 'sending' ? `<span>${esc(who.name)} · ${t('Sending…')}</span>`
    : h.status === 'failed' ? `<span class="err" title="${esc(tError(h.error || ''))}">${t('Failed · {why}', { why: esc(tError(h.error || 'try again')) })}</span>`
      : `${checks}<span>${esc(who.name)} · ${ago(h.time)}</span>${h.savedTo ? `<span class="saved">· ${t('in Downloads')}</span>` : h.kind === 'text' ? '' : `<span>· ${fmtSize(h.size)}</span>`}`;

  const a = (act, icon, title, cls = '') => `<button class="do ${cls}" data-act="${act}" data-icon="${icon}" title="${t(title)}"></button>`;
  let acts = '';
  if (h.status === 'failed') acts = a('retry', 'retry', 'Try again', 'primary') + a('delete', 'trash', 'Remove', 'danger');
  else if (h.kind === 'text') acts = a('copy', 'copy', 'Copy') + (isUrl(h.text) ? a('open', 'external', 'Open link') : '') + a('delete', 'trash', 'Remove', 'danger');
  else if (h.dir === 'in') acts = a('copy', 'copy', 'Copy (paste anywhere)') + a('save', 'download', 'Save to Downloads') + a('reveal', 'folder', 'Show in folder') + a('delete', 'trash', 'Delete', 'danger');
  else acts = (h.path ? a('reveal', 'folder', 'Show in folder') : '') + a('delete', 'trash', 'Remove', 'danger');

  const draggable = h.kind === 'file' && h.path && h.status !== 'sending';
  const tip = t(h.kind === 'text' ? 'Double-click to copy' : 'Double-click to open · drag it anywhere');
  return `<div class="row${h.dir === 'in' && !h.seen ? ' unread' : ''}" data-id="${h.id}" ${draggable ? 'draggable="true"' : ''} title="${tip}">
    <div class="thumb">${thumb}</div>
    <div class="info"><div class="title">${esc(name)}</div><div class="sub">${sub}</div></div>
    <div class="acts">${acts}</div></div>`;
}

function setFilter(f) {
  filter = f;
  for (const b of document.querySelectorAll('#filter button')) b.classList.toggle('on', b.dataset.filter === f);
  lastListKey = '';
  renderList();
}
for (const b of document.querySelectorAll('#filter button')) b.onclick = () => setFilter(b.dataset.filter);
setInterval(() => S && renderList(), 30000);

const list = $('#list');
list.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const id = btn.closest('.row').dataset.id;
  const res = await beam.item(id, btn.dataset.act);
  if (res?.msg) toast(res.msg);
});
list.addEventListener('dblclick', async (e) => {
  const row = e.target.closest('.row');
  if (!row || e.target.closest('[data-act]')) return;
  const res = await beam.item(row.dataset.id, 'open');
  if (res?.msg) toast(res.msg);
});
list.addEventListener('dragstart', (e) => {
  const row = e.target.closest('.row[draggable="true"]');
  if (!row) return;
  e.preventDefault();
  internalDrag = true;
  beam.dragOut(row.dataset.id);
});
document.addEventListener('mousemove', (e) => { if (!e.buttons) internalDrag = false; });

// ---------- dropping things in ----------
// Anywhere sends to whoever is picked; on someone's marble, to them.
let dragDepth = 0, overWho = null;
function lift(key) {
  overWho = key;
  for (const b of document.querySelectorAll('.pal[data-key]')) b.classList.toggle('over', b.dataset.key === key);
  const x = S?.targets.find((y) => y.key === (key || S.target));
  if (x) say('over', `${t('Release to send')} ${t('to {to}', { to: x.short })}`);
}
function dropOver() { dragDepth = 0; lift(null); showDrag(); }
// Something is being dragged, still outside: the people light up, so it's clear where it goes.
let dragOn = false;
function showDrag() {
  card.classList.toggle('over', dragOn);
  if (dragOn) say('over', t('Drop it on someone')); else if ($('#now').dataset.state === 'over') say('idle');
}
function dragAround(on) {
  if (internalDrag) return;
  dragOn = on;
  if (on) closeSheet();
  if (dragDepth <= 0) showDrag();
}
document.addEventListener('dragenter', (e) => {
  e.preventDefault();
  if (internalDrag) return;
  dragDepth++;
  card.classList.add('over');
  lift(e.target.closest?.('.pal[data-key]')?.dataset.key || null);
});
document.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = internalDrag ? 'none' : 'copy'; });
document.addEventListener('dragleave', () => { if (!internalDrag && --dragDepth <= 0) dropOver(); });
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  if (internalDrag) { internalDrag = false; return; }
  const to = overWho, dt = e.dataTransfer, paths = [], blobs = [];
  dragOn = false;
  dropOver();
  // All of it before waiting for anything: what was dropped is only there during this event.
  for (const f of dt.files) { const p = beam.pathFor(f); if (p) paths.push(p); else blobs.push(f); } // no path: e.g. an image dragged from a browser
  const text = dt.files.length ? '' : dt.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#')) || dt.getData('text/plain');
  if (to && to !== S.target) await beam.setTarget(to);
  for (const f of blobs) await beam.sendBlob(f.name || 'file', f.type || 'application/octet-stream', await f.arrayBuffer());
  if (paths.length) beam.sendPaths(paths);
  else if (text) beam.sendText(text);
});

// ---------- writing ----------
const write = $('#write'), writeText = $('#writeText');
write.onsubmit = (e) => {
  e.preventDefault();
  const text = writeText.value.trim();
  if (!text) return;
  writeText.value = '';
  write.classList.remove('full');
  beam.sendText(text);
};
writeText.oninput = () => { const full = !!writeText.value.trim(); write.classList.toggle('full', full); if (full) beam.writing(S.target); };
$('#attachBtn').onclick = async () => {
  dialogOpen = true;
  try { await beam.browse(); } finally { dialogOpen = false; }
};

// ---------- keyboard ----------
window.addEventListener('keydown', async (e) => {
  if (recording) return recordKey(e);
  if (e.target.closest?.('.sheet input')) return; // typing your name: Ctrl+V pastes text, Esc is the field's
  if (e.key === 'Escape') { if (document.querySelector('.sheet.open')) closeSheet(); else beam.hide(); return; }
  if (e.ctrlKey && (e.key === 'v' || e.key === 'V') && e.target !== writeText) {
    e.preventDefault();
    const r = await beam.paste();
    if (r === 'empty') toast(t('Clipboard is empty'));
  }
}, true);

// In the box, text is pasted to be read over first; a picture or files go as they are.
writeText.onpaste = async (e) => {
  if (e.clipboardData.getData('text/plain')) return;
  e.preventDefault();
  if (await beam.paste() === 'empty') toast(t('Clipboard is empty'));
};

// ---------- header & settings ----------
$('#mark').innerHTML = beamMark();
$('#closeBtn').onclick = () => beam.hide();
$('#settingsBtn').onclick = () => openSheet('#sheet');
for (const b of document.querySelectorAll('[data-close-sheet]')) b.onclick = closeSheet;
function openSheet(id) {
  closeSheet();
  $(id).classList.add('open');
  $(id).setAttribute('aria-hidden', 'false');
}
function closeSheet() {
  for (const s of document.querySelectorAll('.sheet')) { s.classList.remove('open'); s.setAttribute('aria-hidden', 'true'); }
  stopRecording();
}

function renderSettings() {
  const st = S.settings;
  if (!recording) {
    $('#hotkeyBtn').innerHTML = st.hotkey.split('+').map((k) => `<kbd>${esc(k.trim())}</kbd>`).join('');
    $('#hotkeyHint').textContent = t(st.hotkeyOk ? 'Click to change' : 'Taken by another app. Click to pick another');
    $('#hotkeyHint').style.color = st.hotkeyOk ? '' : 'var(--danger)';
  }
  for (const box of document.querySelectorAll('.toggle')) box.checked = !!st[box.dataset.key];
  $('#dragPopRow').hidden = !st.canDragPop;
  for (const b of document.querySelectorAll('#graphicsSeg button')) b.classList.toggle('on', b.dataset.graphics === st.graphics);
  $('#graphicsText').textContent = t(st.graphics === 'auto' ? (st.light ? 'Light suits this laptop right now' : 'Full suits this laptop')
    : st.light ? 'Simple and still. Easiest on the laptop' : 'Glass that shows what\'s behind it');
  const subs = S.status.phoneSubs;
  $('#subsText').textContent = subs == null ? t('Checking…') : subs > 0 ? t(subs > 1 ? 'On · {n} devices' : 'On · {n} device', { n: subs }) : t('Off. Open Beam on your phone and turn them on');
  $('#subsDot').className = 'dot-status ' + (subs == null ? '' : subs > 0 ? 'on' : 'off');
  try { $('#serverText').textContent = new URL(st.server).host; } catch { $('#serverText').textContent = t('Not set up'); }
  renderUpdate(st);
  const nameInput = $('#nameInput');
  if (document.activeElement !== nameInput) nameInput.value = S.me?.name || '';
  renderFriends();
  renderPeople();
}

// ---------- friends page ----------
// Everyone on Beam, by where you stand with them.
const STANDING = {
  received: { sub: 'Wants to be friends', acts: [['yes', 'Accept', ''], ['no', 'No', 'ghost']] },
  friend: { sub: '', acts: [['remove', 'Remove', 'ghost']] },
  sent: { sub: 'Request sent', acts: [['no', 'Cancel', 'ghost']] },
  none: { sub: '', acts: [['yes', 'Add', '']] },
};
let lastFriendsKey = '';
function renderFriends() {
  const people = S.status.people || [];
  const key = JSON.stringify(people);
  if (key === lastFriendsKey) return; // redrawing would undo a "Sure?"
  lastFriendsKey = key;
  const rows = (...states) => people.filter((p) => states.includes(p.state)).map((p) => {
    const { sub, acts } = STANDING[p.state];
    return `<div class="srow" data-id="${esc(p.id)}"><span class="marble">${marble(p.id)}</span><div class="srow-text"><div class="t">${esc(p.name)}</div>${sub ? `<div class="s">${t(sub)}</div>` : ''}</div>
      ${acts.map(([act, label, cls]) => `<button class="pbtn ${cls}" data-friend="${act}">${t(label)}</button>`).join('')}</div>`;
  }).join('');
  $('#askRows').innerHTML = rows('received');
  $('#addRows').innerHTML = rows('none', 'sent') || (people.length ? `<div class="srow"><div class="s">${t('Everyone else on Beam is already here')}</div></div>` : '');
  $('#friendRows').innerHTML = rows('friend');
  $('#askSec').hidden = !$('#askRows').innerHTML;
  $('#friendSec').hidden = !$('#friendRows').innerHTML;
}
$('#friendLists').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-friend]');
  if (!b) return;
  const act = b.dataset.friend;
  const p = S.status.people.find((x) => x.id === b.closest('[data-id]').dataset.id);
  if (act === 'remove' && !askTwice(b, 'Remove')) return;
  b.disabled = true;
  try {
    await beam.friend(p.id, act === 'yes');
    if (act === 'yes') toast(t(p.state === 'received' ? 'You and {name} are friends now' : 'Request sent to {name}', { name: p.name }));
    else if (act === 'remove') toast(t('{name} removed', { name: p.name }));
  } catch (err) { toast(cleanError(err)); b.disabled = false; }
});

// Only the owner's Beam gets who is friends with whom. Each pair shows in both rows.
let lastPeopleKey = '';
function renderPeople() {
  const people = S.status.owner ? S.status.people : [];
  $('#peopleSec').hidden = !people.length;
  const key = JSON.stringify(people);
  if (key === lastPeopleKey) return;
  lastPeopleKey = key;
  const box = $('#peopleRows');
  const all = [{ id: S.me.id, name: t('You') }, ...people];
  // Laptops say their version since 4.0.2, each time they connect.
  const beamOf = ({ version: v }) => {
    const old = v === '' || (v && v.localeCompare(S.settings.version, 'en', { numeric: true }) < 0);
    return `<span class="ver${old ? ' old' : v ? ' now' : ''}"${v == null ? ` title="${esc(t('Their laptop hasn\'t connected since Beam started keeping this, or they only use the phone'))}"` : ''}>${
      esc(v ? `Beam ${v}` : t(v === '' ? 'Older than 4.0.2' : 'Version not known yet'))}</span>`;
  };
  // How it's going on their laptop (health.js there): one line, and the rest on a click.
  const secs = (ms) => `${(ms / 1000).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
  const healthOf = ({ id, health: h }) => {
    if (!h) return '';
    const errors = h.errors.reduce((n, e) => n + e.n, 0), any = h.drags + h.window, say = [];
    if (!h.notices) say.push(t('Can\'t notice drags on this laptop'));
    else if (!h.pop) say.push(t('Bubbles turned off'));
    else if (!any) say.push(t('No drags yet'));
    else { say.push(t(any === 1 ? '1 drag' : '{n} drags', { n: any })); if (h.ms) say.push(t('bubbles in {s}', { s: secs(h.ms) })); if (h.late) say.push(t('{n} let go too soon', { n: h.late })); }
    if (errors) say.push(t(errors === 1 ? '1 error' : '{n} errors', { n: errors }));
    const more = [
      `Windows ${h.windows} · ${h.ram} GB · ${t('{n} cores', { n: h.cores })}`,
      t(h.light ? 'Light graphics' : 'Full graphics') + (h.graphics === 'auto' ? ` (${t('Auto').toLowerCase()})` : ''),
      any && t('{up} of {n} went up to the bubbles, {drops} dropped on someone, {window} onto the window', { up: h.up, n: h.drags, drops: h.drops, window: h.window }),
      h.slowest && t('Slowest bubbles: {s}', { s: secs(h.slowest) }),
      ...h.errors.map((e) => `${e.what}${e.at ? ` · ${e.at}` : ''}${e.n > 1 ? ` ×${e.n}` : ''}`),
    ].filter(Boolean);
    return `<details class="health${!h.notices || errors || h.late > any / 4 ? ' bad' : ''}" data-health="${esc(id)}"${openHealth.has(id) ? ' open' : ''}><summary>${esc(say.join(' · '))}</summary>${
      more.map((x) => `<div>${esc(x)}</div>`).join('')}<button class="chip" data-copy-health="${esc(id)}"><span data-icon="copy"></span>${t('Copy')}</button></details>`;
  };
  box.innerHTML = people.map((p) => `<div class="person"><div class="person-head"><div class="t">${esc(p.name)}</div>${beamOf(p)}</div>${healthOf(p)}<div class="person-chips">${
    all.filter((o) => o.id !== p.id).map((o) => {
      const on = p.friends.includes(o.id);
      return `<button class="chip${on ? ' on' : ''}" data-a="${esc(p.id)}" data-b="${esc(o.id)}" aria-pressed="${on}"
        title="${t(on ? 'Friends. Click to disconnect' : 'Not friends. Click to connect')}"><span data-icon="${on ? 'check' : 'plus'}"></span>${esc(o.name)}</button>`;
    }).join('')}</div></div>`).join('');
  paintIcons(box);
}
const openHealth = new Set();
$('#peopleRows').addEventListener('toggle', (e) => { const id = e.target.dataset.health; if (id) openHealth[e.target.open ? 'add' : 'delete'](id); }, true);
$('#peopleRows').addEventListener('click', async (e) => {
  const copy = e.target.closest('[data-copy-health]');
  if (copy) { beam.copyText(JSON.stringify(S.status.people.find((p) => p.id === copy.dataset.copyHealth).health, null, 1)); return toast(t('Copied')); } // without whose it is
  const b = e.target.closest('[data-a]');
  if (!b) return;
  b.disabled = true;
  try { await beam.linkPeople(b.dataset.a, b.dataset.b, b.getAttribute('aria-pressed') !== 'true'); } catch (err) { toast(cleanError(err)); b.disabled = false; }
});

// The first click asks "Sure?", the second within 3 s goes ahead.
function askTwice(b, label) {
  if (b.dataset.confirm) { delete b.dataset.confirm; b.textContent = t(label); return true; }
  b.dataset.confirm = '1';
  b.textContent = t('Sure?');
  setTimeout(() => { delete b.dataset.confirm; b.textContent = t(label); }, 3000);
  return false;
}

function renderUpdate(st) {
  const u = st.update;
  $('#versionText').textContent = `Beam ${st.version}`;
  $('#updateText').textContent = t({
    off: 'Running from source, no automatic updates',
    idle: 'Up to date. Updates install by themselves',
    checking: 'Checking for updates…',
    downloading: 'Downloading {v}…',
    ready: '{v} is ready. It installs next time Beam is idle',
    error: 'Couldn\'t check for updates{why}',
  }[u.state] || '', { v: u.version, why: u.error ? ` (${u.error})` : '' });
  const btn = $('#updateBtn');
  btn.hidden = !['idle', 'error', 'ready'].includes(u.state);
  btn.textContent = t(u.state === 'ready' ? 'Restart now' : 'Check now');
}
// ---------- what's new ----------
// What this version changed, each with a drawing made of the real thing.
function openNews() {
  const chip = (html, cls = '') => `<span class="nb ${cls}">${html}</span>`, some = S.targets.filter((x) => x.user).slice(0, 3).map((x) => x.key), key = S.settings.hotkey;
  const rows = [
    [`<span class="big">${marble(S.me?.id || 'me')}</span>`, 'Everyone has a marble', 'This is yours. It\'s what your friends see'],
    [`<span class="keys">${key.split('+').map((k) => `<kbd>${esc(k.trim())}</kbd>`).join('')}</span>`, 'Copy something and press {key}', 'Everyone comes out at the top. Click who gets it, or press their number'],
    S.settings.canDragPop && [`<span class="trio">${(some.length ? some : ['a', 'b', 'c']).map((k) => marble(k)).join('')}</span>`, 'Or just start dragging a file', 'They peek in at the top of the screen. Drop it on someone'],
    [chip(DRAW.pen, 'write-it'), 'Write without opening anything', 'Point at someone and click the pencil, right-click them, or just start typing'],
    [chip('<i></i><i></i><i></i>', 'dots'), 'Answer right in the bubble', 'What you get shows up at the upper right, and you see when they\'re writing. Hover to hold it'],
    [`<span class="cks">${CHECKS.replace('"ck"', '"ck one"')}${CHECKS.replace('"ck"', '"ck two"')}</span>`, 'One check: sent. Two: it got there', 'Beam never tells anyone whether you\'ve read something'],
  ].filter(Boolean);
  $('#newsRows').innerHTML = rows.map(([pic, title, text]) => `<div class="nrow"><div class="npic">${pic}</div><div><div class="t">${esc(t(title, { key }))}</div><div class="s">${esc(t(text))}</div></div></div>`).join('');
  openSheet('#newsSheet');
  $('#newsSheet .sheet-body').scrollTop = 0;
}
$('#newsBtn').onclick = openNews;
$('#tipsBtn').onclick = async () => { await beam.setConfig({ tips: 'again' }); toast(t('Tips will show again')); };

$('#updateBtn').onclick = () => (S.settings.update.state === 'ready' ? beam.installUpdate() : beam.checkUpdates());

const cleanError = (e) => tError(String(e.message || e).replace(/^Error invoking remote method '[\w:-]+': (Error: )?/, ''));

async function makeInvite() {
  try {
    const inv = await beam.invite();
    $('#inviteUrl').textContent = inv.url;
    $('#inviteBox').hidden = false;
    toast(t('Invite link copied. Send it to your friend'));
  } catch (e) {
    toast(cleanError(e));
  }
}
$('#inviteBtn').onclick = makeInvite;
$('#inviteUrl').onclick = () => { beam.copyText($('#inviteUrl').textContent); toast(t('Copied')); };

$('#nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.stopPropagation(); e.target.value = S.me?.name || ''; e.target.blur(); } });
$('#nameInput').addEventListener('change', async (e) => {
  const name = e.target.value.trim();
  if (!name || name === S.me?.name) { e.target.value = S.me?.name || ''; return; }
  try { await beam.setMe({ name }); toast(t('Name saved')); } catch (err) { toast(cleanError(err)); e.target.value = S.me?.name || ''; }
});

$('#langSeg').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-lang]');
  if (!b || b.classList.contains('on')) return;
  try { await beam.setMe({ lang: b.dataset.lang }); } catch (err) { toast(cleanError(err)); }
});

$('#graphicsSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-graphics]');
  if (b && !b.classList.contains('on')) beam.setConfig({ graphics: b.dataset.graphics });
});

for (const box of document.querySelectorAll('.toggle')) {
  box.addEventListener('change', async () => {
    const r = await beam.setConfig({ [box.dataset.key]: box.checked });
    if (!r.ok) toast(r.msg);
  });
}

let codeTimer = null;
$('#pairBtn').onclick = async () => {
  try {
    const { code, qr, expires } = await beam.pair();
    $('#codeDigits').textContent = `${code.slice(0, 3)} ${code.slice(3)}`;
    $('#codeQr').innerHTML = qr;
    $('#codeBox').hidden = false;
    const until = expires;
    clearInterval(codeTimer);
    const tick = () => {
      const left = Math.max(0, Math.round((until - Date.now()) / 1000));
      $('#codeTimer').textContent = left ? t('in Beam on the phone · {left}', { left: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }) : t('Expired');
      if (!left) { clearInterval(codeTimer); setTimeout(() => { $('#codeBox').hidden = true; }, 1500); }
    };
    tick();
    codeTimer = setInterval(tick, 1000);
  } catch (e) {
    toast(cleanError(e));
  }
};

$('#hotkeyBtn').onclick = () => {
  recording = true;
  $('#hotkeyBtn').classList.add('recording');
  $('#hotkeyBtn').innerHTML = `<kbd>${t('Press a shortcut…')}</kbd>`;
  $('#hotkeyHint').textContent = t('Esc to cancel');
  $('#hotkeyHint').style.color = '';
};
function stopRecording() {
  if (!recording) return;
  recording = false;
  $('#hotkeyBtn').classList.remove('recording');
  if (S) renderSettings();
}
async function recordKey(e) {
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') return stopRecording();
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Win'].filter(Boolean);
  let key = null;
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.code)) key = e.code;
  else if (e.code === 'Space') key = 'Space';
  if (!key) { $('#hotkeyBtn').innerHTML = mods.map((m) => `<kbd>${m}</kbd>`).join('') + '<kbd>…</kbd>'; return; }
  if (!mods.length && !/^F\d/.test(key)) { $('#hotkeyHint').textContent = t('Add Ctrl, Alt or Win'); return; }
  const combo = [...mods, key].join('+');
  recording = false;
  $('#hotkeyBtn').classList.remove('recording');
  const r = await beam.setConfig({ hotkey: combo });
  toast(r.ok ? t('Shortcut set to {key}', { key: combo }) : r.msg);
  renderSettings();
}

$('#openInboxBtn').onclick = () => beam.openInbox();
$('#clearBtn').onclick = async () => {
  if (!askTwice($('#clearBtn'), 'Clear')) return;
  await beam.clearHistory();
  toast(t('History cleared'));
};
$('#quitBtn').onclick = () => beam.quit();

paintIcons();
