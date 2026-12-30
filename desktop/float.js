// The glass side of Beam: the phone and marbles that pop out of the top edge (ui/pieces.*) and the bubble chat on the
// right (ui/chat.*). Two see-through windows that only exist while they're in use; this file decides when they show and
// carries messages between them and main.js.
const { BrowserWindow, desktopCapturer, ipcMain, nativeImage, screen } = require('electron');
const path = require('path');
const { native } = require('./native');

const PIECES = { w: 980, h: 400 };
const CHAT = { w: 380, h: 640 };
const KEEP_WARM = 60 * 1000; // the chat is let go after being hidden this long; the row stays loaded, see warm()
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let app; // what main.js lends us, see init()
const pieces = makeWindow('pieces', (d) => {
  const w = Math.min(PIECES.w, d.workArea.width);
  return { x: Math.round(d.workArea.x + (d.workArea.width - w) / 2), y: d.workArea.y, width: w, height: Math.min(PIECES.h, d.workArea.height) };
});
const chat = makeWindow('chat', (d) => ({
  x: d.workArea.x + d.workArea.width - CHAT.w, y: d.workArea.y + Math.round(Math.min(118, Math.max(74, d.workArea.height * 0.14))) - 44,
  width: CHAT.w, height: Math.min(CHAT.h, d.workArea.height - 80),
}));

function makeWindow(page, boundsOn) {
  const me = { page, win: null, ready: null, shown: false, through: null, unload: null, region: null, came: 0 };
  me.alive = () => me.win && !me.win.isDestroyed();
  me.send = (type, data) => { if (me.alive()) me.win.webContents.send('float', type, data); };
  me.load = () => {
    clearTimeout(me.unload);
    if (me.alive() && me.ready) return me.ready;
    const win = me.win = new BrowserWindow({
      ...boundsOn(screen.getPrimaryDisplay()), show: false, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, movable: false,
      maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, title: 'Beam',
      webPreferences: { preload: path.join(__dirname, 'preload-float.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
    });
    win.setAlwaysOnTop(true, 'pop-up-menu');
    win.webContents.on('will-navigate', (e) => e.preventDefault()); // dropping a file must never navigate away
    win.on('close', (e) => { if (!app.quitting()) { e.preventDefault(); me.hide(); } });
    win.on('closed', () => { if (me.win === win) Object.assign(me, { win: null, ready: null, shown: false, through: null }); });
    win.webContents.on('render-process-gone', () => { if (me.win === win) { win.destroy(); if (page === 'pieces') setTimeout(warm, 5000); } });
    // Clicking elsewhere puts the row away. Right after it comes that isn't you: a key set to launch Beam starts it as a new
    // program, and Windows passes the keyboard around while that one closes again.
    if (page === 'pieces') win.on('blur', () => {
      if (!me.shown || dragging) return;
      if (Date.now() - me.came < 900) return void setTimeout(() => { if (me.shown && called && me.alive() && !win.isFocused()) win.focus(); }, 60);
      me.send('close');
    });
    me.ready = new Promise((resolve) => win.webContents.once('did-finish-load', () => { me.send('state', app.state()); resolve(); }));
    win.loadFile(path.join(__dirname, 'ui', `${page}.html`));
    return me.ready;
  };
  // Click-through: the mouse, and anything being dragged, reaches what's behind.
  me.setThrough = (on) => {
    if (me.through === on || !me.alive()) return;
    me.through = on;
    if (on) me.win.setIgnoreMouseEvents(true, { forward: page === 'chat' }); else me.win.setIgnoreMouseEvents(false);
  };
  me.show = ({ focus = false, display } = {}) => {
    clearTimeout(me.unload);
    if (!me.shown) me.win.setBounds(boundsOn(display || screen.getDisplayNearestPoint(screen.getCursorScreenPoint())));
    if (!me.shown) me.came = Date.now();
    me.shown = true;
    if (focus) { me.win.show(); me.win.focus(); } else if (!me.win.isVisible()) me.win.showInactive();
  };
  me.hide = () => {
    me.shown = false;
    if (!me.alive()) return;
    me.win.hide();
    clearTimeout(me.unload);
    me.unload = setTimeout(() => { if (!me.shown && me.alive() && !(page === 'pieces' && app.wantsDrag())) me.win.destroy(); }, KEEP_WARM);
  };
  return me;
}

// ---------- the picture behind the glass ----------
// One picture of the screen when something pops up (and again if you switch windows), never a live feed. Our own window
// is left out of it for that instant, so the glass shows what's really behind.
let taking = Promise.resolve();
function takePicture(me) { // `me` is one of the windows here, or Beam's own: { win, shown, alive(), send(type, data) }
  if (app.light()) return;
  taking = taking.then(async () => {
    if (!me.shown || !me.alive()) return;
    const b = me.win.getBounds(), d = screen.getDisplayMatching(b);
    try {
      me.win.setContentProtection(true);
      await wait(40);
      const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: d.size });
      const img = (all.find((s) => s.display_id === String(d.id)) || all[0])?.thumbnail;
      if (!img || img.isEmpty() || !me.alive()) return;
      const k = img.getSize().width / d.size.width;
      const cut = img.crop({ x: Math.round((b.x - d.bounds.x) * k), y: Math.round((b.y - d.bounds.y) * k), width: Math.round(b.width * k), height: Math.round(b.height * k) });
      me.send('picture', { data: cut.toBitmap(), ...cut.getSize(), k });
    } catch (e) { console.error('picture', e.message); } finally { if (me.alive()) me.win.setContentProtection(false); }
  });
}
let switchTimer = null;
native.onSwitch = () => {
  if (!pieces.shown && !chat.shown) return;
  clearTimeout(switchTimer);
  switchTimer = setTimeout(() => { for (const me of [pieces, chat]) if (me.shown) takePicture(me); }, 350); // once the other window has drawn itself
};

// ---------- pieces ----------
let held = null; // what the row is holding for you after the shortcut: { kind, ... } from readClipboard()
let half = 260;  // half the width of the row, told by the page
let out = false;
let called = false; // you opened it yourself, so dragging something doesn't put it away

async function openPieces(m = {}) {
  await pieces.load();
  pieces.setThrough(false);
  out = called = true;
  pieces.show({ focus: m.focus !== false });
  pieces.send('open', m);
  takePicture(pieces);
}

// The shortcut: the row comes down, already holding what you copied. Pressed again, it opens the whole Beam window.
async function toggle() {
  if (pieces.shown && out) { pieces.send('close'); held = null; return app.openPanel('top'); }
  held = null;
  await openPieces();
  hold();
}
async function hold() {
  held = await app.readClipboard();
  if (pieces.shown) pieces.send('hold', held && await describe(held));
}

const isImage = (mime) => /^image\/(png|jpe?g|gif|webp|bmp)/.test(mime || '');
// What the pages need to draw something: a picture of it if there is one, or its text, or its type.
async function describe(x) {
  if (x.kind === 'text') return { kind: 'text', name: x.text.trim().slice(0, 140), text: x.text };
  if (x.kind === 'image') return { kind: 'file', name: x.name, src: nativeImage.createFromBuffer(x.data).resize({ width: 256 }).toDataURL() };
  const file = x.path || x.paths[0];
  return { kind: 'file', name: path.basename(file), ...await preview(file, app.mimeOf(file)), more: x.paths ? x.paths.length - 1 : 0 };
}
// { src } if it can be seen, and if not the { icon } it has in Windows.
async function preview(file, mime) {
  try {
    const img = await nativeImage.createThumbnailFromPath(file, { width: 256, height: 256 }); // Windows makes these for photos, PDFs, videos…
    if (!img.isEmpty()) return { src: img.toDataURL() };
  } catch {}
  if (isImage(mime)) return { src: 'file:///' + encodeURI(file.replace(/\\/g, '/')).replace(/#/g, '%23').replace(/\?/g, '%3F') };
  return { icon: await app.iconOf(file) };
}

// ---------- something is being dragged, in any program ----------
// The row is loaded before it's needed and stays that way, for some 20 MB. Loading it when a drag starts takes 0.3 s on a fast
// laptop but over 2 on a slow one, and by then people have let go: to them Beam just didn't do anything.
function warm() { if (native.ok && app.wantsDrag()) pieces.load().catch(() => {}); }
let coming = false, wentUp = false; // for health.js: whether this drag is still waiting for the row, and has gone up to it
let inWindow = false; // Beam's own window is open, so that's where to drop it: the row stays away
let dragging = false, follow = null, peekTimer = null, pressed = false, loose = 0, since = 0;
const LONGEST_DRAG = 90 * 1000;
native.onDrag = (on) => {
  clearTimeout(peekTimer);
  clearInterval(follow);
  if (on) {
    pressed = false;
    loose = 0;
    since = Date.now();
    if (!app.wantsDrag() && !app.windowOpen()) return;
    if (!app.windowOpen()) pieces.load();
    // A click that slips a little is also a drag for a moment: only react to the ones that last.
    peekTimer = setTimeout(async () => {
      dragging = true;
      inWindow = app.windowOpen();
      app.health.count(inWindow ? 'window' : 'drags');
      coming = !inWindow && !pieces.shown;
      wentUp = false;
      if (inWindow) app.dragOverWindow(true); else await pieces.load();
      if (!dragging) return;
      if (!inWindow && !pieces.shown) { out = false; pieces.setThrough(true); pieces.show(); pieces.send('peek'); takePicture(pieces); }
      clearInterval(follow);
      follow = setInterval(followDrag, 40);
    }, 160);
  } else if (dragging) {
    dragging = false;
    if (coming) app.health.count('late'); // let go before anything had come out
    coming = false;
    if (inWindow) app.dragOverWindow(false);
    inWindow = false;
    if (chat.shown) chat.setThrough(true);
    pieces.send('drag-end');
    chat.send('drag-end');
  }
};
// Until you head for the top edge the row lets everything through, so it's never in the way of the drop you wanted.
function followDrag() {
  // The end isn't always announced, and a row that stays there after you let go is worse than none: the mouse button
  // decides too, and nothing is dragged forever.
  if (native.held()) { pressed = true; loose = 0; } else if (pressed) loose++;
  if (loose > 3 || (!pressed && Date.now() - since > 8000) || Date.now() - since > LONGEST_DRAG) { native.dragOver(); native.onDrag(false); return; }
  const p = screen.getCursorScreenPoint();
  if (chat.shown && chat.region) {
    const b = chat.win.getBounds(), r = chat.region;
    chat.setThrough(!(p.x > b.x + r.left - 40 && p.x < b.x + b.width && p.y > b.y + r.top - 30 && p.y < b.y + r.bottom + 40));
  }
  if (inWindow || !pieces.shown || !pieces.alive() || called) return;
  let b = pieces.win.getBounds();
  if (!out && screen.getDisplayNearestPoint(p).id !== screen.getDisplayMatching(b).id) { pieces.shown = false; pieces.show(); b = pieces.win.getBounds(); }
  const dx = Math.abs(p.x - (b.x + b.width / 2)), dy = p.y - b.y;
  const near = dy < (out ? 290 : 130) && dx < half + (out ? 70 : 20) && (!chat.shown || chat.through !== false);
  if (near === out) return;
  out = near;
  pieces.setThrough(!near);
  if (near && !wentUp) { wentUp = true; app.health.count('up'); }
  pieces.send(near ? 'open' : 'peek', { drag: true });
}

// ---------- chat ----------
async function arrive(entry) {
  const who = app.targetFor(entry.fromKey || 'self:phone');
  const known = who.key === (entry.fromKey || 'self:phone');
  const item = entry.kind === 'text' ? { id: entry.id, kind: 'text', name: entry.text.trim().slice(0, 600) }
    : { id: entry.id, kind: 'file', name: entry.name, ...await preview(entry.path, entry.mime) };
  await chat.load();
  openChat();
  chat.send('arrive', { who: known ? who : { key: entry.fromKey, label: entry.from, user: entry.fromKey, gone: true }, item });
}
// Beam's own message, after an update that changes how it works.
async function news(text, more) {
  await chat.load();
  openChat();
  chat.send('arrive', { who: { key: 'beam', user: 'beam', label: 'Beam', gone: true }, item: { id: 'news', kind: 'text', name: text, more } });
}
function openChat(focus = false) {
  if (!chat.shown) { chat.through = null; chat.setThrough(true); }
  const fresh = !chat.shown;
  chat.show({ focus });
  if (fresh) takePicture(chat);
}
let writing = null; // what's being typed while the conversation opens
async function compose({ key, text = '' }) {
  writing = { text };
  await chat.load();
  openChat(true);
  chat.send('compose', { who: app.targetFor(key), text: writing.text });
  // Only now may the row go: with none of Beam's windows open, Windows gives the keyboard to another program and won't give
  // it back.
  const after = writing.after;
  writing = null;
  after?.();
}

// ---------- from the pages ----------
const brief = (entries) => entries.map((e) => ({ id: e.id, ...result(e) }));
const result = (e) => ({ done: e.status !== 'sending', ok: e.status === 'sent', reached: e.status === 'sent' && !e.warn });

const asks = {
  // Sends what the row is holding, or what was dropped on someone.
  give: async ({ key }) => { const x = held; held = null; return x ? brief(await app.sendHeld(x, app.pick(key))) : []; },
  drop: async ({ key, paths, text, blob }) => {
    app.health.count('drops');
    const to = app.pick(key);
    if (blob) return brief([app.sendBuffer(blob.name, blob.mime, Buffer.from(blob.data), to)]);
    return brief(paths?.length ? await app.sendPaths(paths, to) : [app.sendText(text, to)].filter(Boolean));
  },
  preview: ({ path: p }) => preview(p, app.mimeOf(p)),
};
const tells = {
  half: (me, n) => { half = n; },
  out: () => { if (coming) { coming = false; app.health.took(Date.now() - since); } }, // it can be seen now
  hit: (me, on) => { if (!dragging) me.setThrough(!on); },
  region: (me, r) => { me.region = r; },
  closed: (me) => { if (me === pieces) { out = called = false; held = null; if (writing) { writing.after = () => me.hide(); return; } } me.hide(); },
  hold: () => hold(),
  empty: () => { held = null; },
  panel: () => { pieces.send('close'); app.openPanel('top'); }, // it comes down from where the row was
  compose: (me, m) => compose(m),
  text: (me, text) => { if (writing) writing.text = text; else chat.send('text', text); },
  writing: (me, key) => app.tellWriting(key),
  seen: (me, ids) => app.markSeen(ids),
  slow: () => app.slow(),
  tip: (me, id) => app.tip(id, 1),
  learned: (me, id) => app.tip(id, 9),
  news: () => app.openNews(),
  drag: (me, id) => app.dragOut(id, me.win.webContents),
};

function init(lent) {
  app = lent;
  const from = (e) => [pieces, chat].find((me) => me.alive() && me.win.webContents === e.sender);
  ipcMain.handle('float', (e, type, data) => (from(e) && Object.hasOwn(asks, type) ? asks[type](data) : undefined));
  ipcMain.on('float', (e, type, data) => { const me = from(e); if (me && Object.hasOwn(tells, type)) tells[type](me, data); });
}

// Things sent from elsewhere (right-click → Send to) show only who they go to.
async function showSending(entries, target) {
  if (!entries.length) return;
  const e = entries[0];
  await openPieces({ focus: false, only: target.key, ids: brief(entries), item: await describe(e.kind === 'text' ? e : { kind: 'file', path: e.path || e.name }) });
}

module.exports = {
  init, warm, toggle, openPieces, takePicture, news, showSending, arrive, compose,
  state: () => { for (const me of [pieces, chat]) me.send('state', app.state()); },
  sent: (entry) => { for (const me of [pieces, chat]) me.send('sent', { id: entry.id, ...result(entry) }); },
  typing: (key) => { if (chat.shown) chat.send('typing', { key }); },
  busy: () => pieces.shown || chat.shown,
  visible: () => pieces.shown,
  windows: () => ({ pieces: pieces.win, chat: chat.win }),
};
