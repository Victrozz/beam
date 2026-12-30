// Beam desktop: tray app with a docked panel (drop zone + history + settings) and a first-run setup window.
const {
  app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, screen, clipboard, nativeImage,
  shell, Notification, powerMonitor, dialog,
} = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const { execFile } = require('child_process');
const crypto = require('crypto');
const { fileURLToPath } = require('url');
const qrcode = require('qrcode-generator');
const { checkRoute } = require('./route');
const { t, setLang } = require('./ui/i18n');
const { native, start: startNative } = require('./native');
const float = require('./float');
const { practice, KEY: PRACTICE } = require('./practice');
const health = require('./health');

const ROOT = process.env.BEAM_HOME || path.join(process.env.LOCALAPPDATA, 'Beam');
const SANDBOX = !!process.env.BEAM_HOME; // a test copy: leaves the real shortcuts, startup entry and hotkey alone
const INBOX = path.join(ROOT, 'Inbox');
const CONFIG_PATH = path.join(ROOT, 'config.json');
const HISTORY_PATH = path.join(ROOT, 'history.json');
const ASSETS = path.join(__dirname, 'assets');
const DEFAULT_SERVER = require('./package.json').beamServer;
const AUMID = 'app.beam.desktop';
const MAX_SIZE = 50 * 1024 * 1024;
const RETENTION_MS = 30 * 24 * 3600 * 1000;

app.setPath('userData', path.join(ROOT, 'data'));
app.setAppUserModelId(AUMID);
const primary = app.requestSingleInstanceLock(); // a second launch hands its argv to the running one
if (!primary) app.exit(0);

// ---------- config & history ----------
let config = {};
function loadConfig() {
  try { config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8').replace(/^﻿/, '')); } catch { config = {}; }
  config.hotkey ||= 'Ctrl+Alt+B';
  config.copyText ??= true;
  config.notify ??= true;
  config.target ||= 'self:phone';
  config.dragPop ??= true;
  config.diagnostics ??= true;
  config.graphics ||= 'auto';
  config.used ||= {};
  config.tips ||= {};
  if (config.server) config.server = config.server.replace(/\/+$/, '');
  setLang(config.me?.lang);
}
function saveConfig() {
  const { server, token, hotkey, copyText, notify, target, me, exe, dragPop, graphics, slow, used, practice: withEcho, linked, tips, news, diagnostics } = config;
  fs.mkdirSync(ROOT, { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify({ server, token, hotkey, copyText, notify, target, me, exe, dragPop, graphics, slow, used, practice: withEcho, linked, tips, news, diagnostics }, null, 2));
}
const isSetUp = () => !!(config.server && config.token);

// ---------- graphics ----------
// Full: glass that shows what's behind it, and things that float. Light: plain glass that stands still, without using the
// graphics chip (about 55 MB less memory). Auto picks light for a small laptop, one that couldn't keep up, or on battery saver.
const smallLaptop = () => os.totalmem() < 7.5 * 1024 ** 3 || os.cpus().length <= 4;
const wantsLight = () => (config.graphics === 'auto' ? !!config.slow || smallLaptop() : config.graphics === 'light');
let chip = true; // whether this run uses the graphics chip; it can only be decided before Electron starts
const lightGraphics = () => wantsLight() || !chip || (config.graphics === 'auto' && native.saver());
if (primary) {
  loadConfig();
  if (wantsLight()) { chip = false; app.disableHardwareAcceleration(); }
}
function tooSlow() {
  if (config.graphics !== 'auto' || config.slow) return;
  config.slow = true;
  saveConfig();
  pushState();
}
// Full graphics without the chip would be slow, so changing to them (or saving its memory again) takes a restart of a second.
function applyGraphics(page) {
  float.state();
  if (wantsLight() !== chip) return;
  if (SANDBOX && process.env.BEAM_NO_RELAUNCH) return;
  quitting = true;
  globalShortcut.unregisterAll();
  tray?.destroy();
  app.relaunch({ args: [...process.argv.slice(1).filter((a) => !a.startsWith('--')), ...(page ? ['--settings'] : [])] });
  app.exit(0);
}

let history = [];
let saveTimer;
function loadHistory() {
  try { history = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8')); } catch { history = []; }
  // Up to 3.1 things went to "Diego's laptop" or "Diego's phone"; now they go to Diego.
  for (const h of history) if (/^(?!self:).+:(laptop|phone)$/.test(h.toKey || '')) {
    h.toKey = h.toKey.replace(/:.*$/, '');
    h.toLabel = h.toLabel?.replace(/'s (laptop|phone)$/, '');
    h.warn = null;
  }
  // Up to 3.2 the warning was kept as the text shown; now it's 'later' or 'muted' and the panel words it.
  for (const h of history) if (h.warn?.includes(' ')) h.warn = /within 24 h/.test(h.warn) ? 'later' : 'muted';
  // Sends interrupted by a quit can't be resumed; show them as failed so they can be retried.
  for (const h of history) if (h.status === 'sending') { h.status = 'failed'; h.error = 'Interrupted'; }
  const cutoff = Date.now() - RETENTION_MS;
  for (const h of history.filter((h) => h.time < cutoff && h.dir === 'in' && h.path)) fs.rm(h.path, { force: true }, () => {});
  history = history.filter((h) => h.time >= cutoff);
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(HISTORY_PATH, JSON.stringify(history), () => {}), 300);
  pushState();
}
const newId = () => crypto.randomBytes(6).toString('hex');

// ---------- the practice friend ----------
function fromEcho(fields) {
  const entry = { id: newId(), dir: 'in', time: Date.now(), seen: false, from: t('Echo'), fromKey: PRACTICE, ...fields };
  history.unshift(entry);
  persist();
  notifyReceived(entry);
  send('ui', { type: 'received', id: entry.id });
}
const echo = practice({
  t,
  say: (text) => fromEcho({ kind: 'text', text, size: text.length }),
  show: (name, png) => {
    fs.mkdirSync(INBOX, { recursive: true });
    const file = uniquePath(INBOX, name);
    fs.writeFileSync(file, png);
    fromEcho({ kind: 'file', name: path.basename(file), path: file, mime: 'image/png', size: png.length });
  },
  typing: () => writing(PRACTICE),
  reached: (entry) => { entry.warn = null; persist(); float.sent(entry); },
});

// ---------- "writing…" ----------
// Someone is writing to you: only shown where you already have a conversation open with them.
function writing(key) { float.typing(key); send('ui', { type: 'typing', key }); }
// You're writing to a friend: said at most every 3 s, and only while you actually type.
const told = new Map();
function tellWriting(key) {
  if (key === PRACTICE || !status.friends.some((f) => f.id === key) || Date.now() - (told.get(key) || 0) < 3000) return;
  told.set(key, Date.now());
  if (ws?.readyState === 1) try { ws.send(JSON.stringify({ type: 'typing', to: key })); } catch {}
}

// ---------- state shared with the panel ----------
const status = { conn: 'connecting', phoneSubs: null, friends: [], people: null, owner: false };

// Where things go: your own phone, or a friend (it reaches all their devices). Keys are "self:phone" or the friend's id.
function targets() {
  return [
    { key: 'self:phone', user: null, label: t('My phone'), short: t('your phone'), online: status.phoneSubs > 0 },
    ...status.friends.map((f) => ({ key: f.id, user: f.id, label: f.name, short: f.name, used: config.used[f.id] })),
    ...(config.practice ? [{ ...echo.friend(), used: config.used[PRACTICE] }] : []),
  ];
}
function targetFor(key) {
  const list = targets();
  return list.find((t) => t.key === key || (t.user && key?.startsWith(`${t.user}:`))) || list[0]; // "<id>:laptop" is from 3.1 and older
}

// The glass row and chat send to whoever you picked there, and that's who the panel offers next.
function pick(key) {
  const to = targetFor(key);
  config.target = to.key;
  if (to.user) config.used[to.key] = Date.now();
  saveConfig();
  return to;
}
const unread = () => history.filter((h) => h.dir === 'in' && !h.seen).length;

// The icon Windows gives each kind of file, for those without a picture. Asked once per kind.
const icons = {}, asked = new Set();
async function iconOf(file) {
  const ext = path.extname(file).toLowerCase(), own = ['.exe', '.lnk', '.ico'].includes(ext); // these have one each
  if (icons[ext] && !own) return icons[ext];
  try { const url = (await app.getFileIcon(file, { size: 'large' })).toDataURL(); if (!own) icons[ext] = url; return url; } catch { return null; }
}
function findIcons() {
  for (const h of history.slice(0, 200)) {
    const ext = path.extname(h.name || '').toLowerCase();
    if (h.kind !== 'file' || !h.path || asked.has(ext) || h.mime?.startsWith('image/')) continue;
    asked.add(ext);
    iconOf(h.path).then((url) => { if (url) { icons[ext] = url; send('state', snapshot()); } });
  }
}

function snapshot() {
  return {
    history: history.slice(0, 200),
    status,
    me: config.me || null,
    lang: config.me?.lang || 'es',
    targets: targets(),
    target: targetFor(config.target).key,
    unread: unread(),
    settings: {
      hotkey: config.hotkey, hotkeyOk: hotkeyOk, copyText: config.copyText, notify: config.notify,
      startup: startsWithWindows(), server: config.server, inbox: INBOX,
      version: app.getVersion(), update, dragPop: config.dragPop, canDragPop: native.ok, diagnostics: config.diagnostics, icons, graphics: config.graphics, practice: !!config.practice, light: lightGraphics(),
    },
  };
}
function pushState() {
  if (alive()) findIcons();
  send('state', snapshot());
  float.state();
  updateTray();
}

// ---------- panel window ----------
const MARGIN = 18;           // transparent room around the card for its shadow
const SIZE = { w: 400, h: 640 };
let win;
let mode = 'hidden';         // hidden | full
let place = null;            // { area, from }: the screen it's on, and whether it hangs from the top edge or sits by the clock

function panelBounds() {
  const { area, from } = place, W = SIZE.w + MARGIN * 2, H = Math.min(SIZE.h + MARGIN * 2, area.height);
  return { x: Math.round(from === 'top' ? area.x + (area.width - W) / 2 : area.x + area.width - W), y: from === 'top' ? area.y : area.y + area.height - H, width: W, height: H };
}

const alive = () => win && !win.isDestroyed();
function send(channel, msg) { if (alive()) win.webContents.send(channel, msg); }

// The panel's page is only kept while it's in use; an idle tray app shouldn't hold a renderer.
let windowReady = null;
function ensureWindow() {
  if (alive() && windowReady) return windowReady;
  win = new BrowserWindow({
    width: SIZE.w + MARGIN * 2, height: SIZE.h + MARGIN * 2, show: false, frame: false, transparent: true,
    backgroundColor: '#00000000', resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false, title: 'Beam',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  win.setAlwaysOnTop(true, 'pop-up-menu');
  win.on('blur', leave);
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); hidePanel(); } });
  win.on('closed', () => { win = null; windowReady = null; });
  win.webContents.on('will-navigate', (e) => e.preventDefault()); // dropping a file must never navigate away
  windowReady = new Promise((resolve) => win.webContents.once('did-finish-load', () => { send('state', snapshot()); findIcons(); resolve(); }));
  win.loadFile(path.join(__dirname, 'ui', 'panel.html'));
  return windowReady;
}

// Clicking somewhere else puts the window away. Picking something up there doesn't: you may be about to drop it in here. Which of
// the two it is only shows once the button is let go, or the drag is under way.
let leaving = null, dragged = false;
function leave() {
  clearTimeout(leaving);
  if (mode !== 'full' || !alive() || win.isFocused()) { dragged = false; return; }
  if (native.held()) { leaving = setTimeout(leave, 80); return; }
  if (!dragged) return send('ui', { type: 'blur' });
  dragged = false;
  const p = screen.getCursorScreenPoint(), b = win.getBounds();
  if (p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height) win.focus(); // dropped in here: you're using it
  else leaving = setTimeout(leave, 8000); // it slipped, or there's another one coming
}
function dragOverWindow(on) {
  if (on) dragged = true;
  send('ui', { type: 'drag', on });
  if (!on) leave();
}

let unloadTimer = null;
async function showPanel({ highlight, from = 'corner' } = {}) {
  clearTimeout(unloadTimer);
  await ensureWindow();
  const opening = mode === 'hidden';
  if (opening) place = { area: screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, from };
  mode = 'full';
  if (opening) win.setBounds(panelBounds());
  send('ui', { type: opening ? 'open' : 'show', from: place.from, highlight });
  win.show();
  win.focus();
  if (opening) float.takePicture({ win, shown: true, alive, send: (type, data) => send('ui', { type, ...data }) });
  markSeen();
}

function hidePanel() {
  if (mode === 'hidden') return;
  mode = 'hidden';
  send('ui', { type: 'close' });
  setTimeout(() => { if (mode === 'hidden' && alive()) win.hide(); }, 190);
  clearTimeout(unloadTimer);
  unloadTimer = setTimeout(() => {
    if (mode === 'hidden' && !sending && alive()) win.destroy();
  }, 60000);
}

function togglePanel() {
  if (mode === 'full' && alive() && win.isFocused()) hidePanel();
  else showPanel();
}

function markSeen() {
  let changed = false;
  for (const h of history) if (h.dir === 'in' && !h.seen) { h.seen = true; changed = true; }
  if (changed) persist();
}

// ---------- tray ----------
let tray;
function updateTray() {
  if (!tray) return;
  const unread = history.some((h) => h.dir === 'in' && !h.seen);
  const online = status.conn === 'online' || status.conn === 'polling';
  tray.setImage(path.join(ASSETS, !online ? 'tray-off.ico' : unread ? 'tray-unread.ico' : 'tray-on.ico'));
  tray.setToolTip(!isSetUp() ? t('Beam · Not set up yet') : t('Beam · {state}', { state: t(online ? 'Connected' : status.conn === 'connecting' ? 'Connecting…' : 'Offline') }));
}
function createTray() {
  tray = new Tray(path.join(ASSETS, 'tray-off.ico'));
  tray.on('click', () => (isSetUp() ? togglePanel() : openSetup()));
  trayMenu();
  updateTray();
}
function trayMenu() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: t('Open Beam'), click: () => (isSetUp() ? showPanel() : openSetup()) },
    { label: t('Received files folder'), click: () => shell.openPath(INBOX) },
    { type: 'separator' },
    { label: t('Quit Beam'), click: quit },
  ]));
}

// ---------- hotkey ----------
let hotkeyOk = false;
const toAccelerator = (s) => s.split('+').map((p) => p.trim()).map((p) => /^win$/i.test(p) ? 'Super' : p).join('+');
function registerHotkey(spec) {
  globalShortcut.unregisterAll();
  try { hotkeyOk = globalShortcut.register(toAccelerator(spec), () => (isSetUp() ? float.toggle() : openSetup())); } catch { hotkeyOk = false; }
  return hotkeyOk;
}

// ---------- server API ----------
async function api(p, opts = {}, retried = false) {
  if (!isSetUp()) throw new Error('Beam isn\'t set up yet');
  let res;
  try {
    res = await fetch(config.server + p, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${config.token}`, 'X-Beam': app.getVersion() } });
  } catch {
    if (!retried && await checkRoute(config.server)) return api(p, opts, true); // found a way past a block
    throw new Error('No connection');
  }
  if (res.status === 401) throw new Error('This laptop was signed out of Beam');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Server error ${res.status}`);
  }
  return res;
}

// ---------- sending ----------
const queue = [];
let sending = false;

function enqueue(job, target) {
  const entry = { id: newId(), dir: 'out', time: Date.now(), status: 'sending', ...job.entry };
  if (target.user) Object.assign(entry, { toKey: target.key, toLabel: target.label });
  history.unshift(entry);
  queue.push({ entry, load: job.load, target });
  persist();
  pump();
  return entry;
}

async function pump() {
  if (sending) return;
  sending = true;
  while (queue.length) {
    const { entry, load, target } = queue.shift();
    if (target.key === PRACTICE) { // stays here
      entry.status = 'sent';
      entry.warn = echo.waits(entry) ? 'later' : null;
      persist();
      send('ui', { type: 'sent', id: entry.id, ok: true });
      float.sent(entry);
      echo.got(entry);
      continue;
    }
    try {
      const { body, headers } = await load();
      if (Buffer.isBuffer(body)) entry.size = body.length; // zips only know their size once built
      const res = await api(`/api/send?from=laptop&${target.user ? `user=${encodeURIComponent(target.user)}` : 'to=phone'}`, { method: 'POST', body, headers });
      const data = await res.json();
      entry.status = 'sent';
      entry.sentId = data.ids?.[0];
      entry.warn = target.user
        ? (data.reached ? null : 'later')
        : data.pushed === 0 ? 'muted' : null;
      if (!target.user) status.phoneSubs = data.pushed;
    } catch (e) {
      entry.status = 'failed';
      entry.error = e.message;
    }
    persist();
    send('ui', { type: 'sent', id: entry.id, ok: entry.status === 'sent' });
    float.sent(entry);
    // Beam's window shows what failed; without it open, a file that never left would go unnoticed.
    if (entry.status === 'failed' && mode === 'hidden' && !float.busy()) notifyFailed(entry);
  }
  sending = false;
}

const mimeOf = (name) => ({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', svg: 'image/svg+xml',
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', zip: 'application/zip',
  mp4: 'video/mp4', mov: 'video/quicktime', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}[path.extname(name).slice(1).toLowerCase()] || 'application/octet-stream');

const fileHeaders = (name, mime) => ({ 'X-Kind': 'file', 'X-Name': encodeURIComponent(name), 'Content-Type': mime });

function zipFolder(dir) {
  // bsdtar reads "C:\..." in -f as host:path, so give it a name relative to its cwd.
  const name = `beam-${newId()}.zip`;
  return new Promise((resolve, reject) => {
    execFile('tar.exe', ['-a', '-c', '-f', name, '-C', path.dirname(dir), path.basename(dir)], { windowsHide: true, cwd: os.tmpdir() }, (err) => {
      if (err) reject(new Error('Couldn\'t zip the folder')); else resolve(path.join(os.tmpdir(), name));
    });
  });
}

async function sendPaths(paths, target = targetFor(config.target)) {
  const entries = [];
  for (const p of paths) {
    let stat;
    try { stat = await fsp.stat(p); } catch { continue; }
    if (stat.isDirectory()) {
      const name = path.basename(p) + '.zip';
      entries.push(enqueue({
        entry: { kind: 'file', name, mime: 'application/zip', size: 0 },
        load: async () => {
          const zip = await zipFolder(p);
          try {
            const body = await fsp.readFile(zip);
            if (body.length > MAX_SIZE) throw new Error('Over 50 MB, too big');
            return { body, headers: fileHeaders(name, 'application/zip') };
          } finally { fs.rm(zip, { force: true }, () => {}); }
        },
      }, target));
    } else {
      const name = path.basename(p);
      const mime = mimeOf(name);
      entries.push(enqueue({
        entry: { kind: 'file', name, mime, size: stat.size, path: p },
        load: async () => {
          if (stat.size > MAX_SIZE) throw new Error('Over 50 MB, too big');
          return { body: await fsp.readFile(p), headers: fileHeaders(name, mime) };
        },
      }, target));
    }
  }
  return entries;
}

function sendBuffer(name, mime, buf, target = targetFor(config.target)) {
  // Pasted screenshots have no file on disk; keep a copy so the history can show and re-send it.
  const file = uniquePath(path.join(INBOX, 'sent'), name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  return enqueue({
    entry: { kind: 'file', name, mime, size: buf.length, path: file },
    load: async () => ({ body: buf, headers: fileHeaders(name, mime) }),
  }, target);
}

function sendText(text, target = targetFor(config.target)) {
  if (!text || !text.trim()) return null;
  return enqueue({
    entry: { kind: 'text', text, size: text.length },
    load: async () => ({ body: text, headers: { 'X-Kind': 'text', 'Content-Type': 'text/plain; charset=utf-8' } }),
  }, target);
}

function retry(entry) {
  history = history.filter((h) => h !== entry);
  const target = targetFor(entry.toKey || 'self:phone');
  if (entry.kind === 'text') sendText(entry.text, target);
  else if (entry.path) sendPaths([entry.path], target);
  persist();
}

// Clipboard → files (Explorer copy), image (screenshot) or text.
function clipboardFiles() {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Format FileDropList | ForEach-Object { $_.FullName }'],
    { windowsHide: true, encoding: 'utf8' }, (err, out) => {
      resolve(err ? [] : out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
    });
  });
}
// What you last copied: { kind: 'image' | 'files' | 'text', … }, or null.
async function readClipboard() {
  let items = [];
  try { items = await clipboard.read(); } catch {}
  const types = items.flatMap((i) => i.types);

  const imgItem = items.find((i) => i.types.some((t) => t.startsWith('image/')));
  if (imgItem) {
    const type = imgItem.types.find((t) => t.startsWith('image/'));
    const data = Buffer.from(await (await imgItem.getType(type)).arrayBuffer());
    const d = new Date();
    const stamp = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-'); // local time
    return { kind: 'image', name: `screenshot-${stamp}.${type === 'image/jpeg' ? 'jpg' : type.split('/')[1]}`, mime: type, data };
  }
  const uriItem = items.find((i) => i.types.includes('text/uri-list'));
  if (uriItem) {
    const uris = (await (await uriItem.getType('text/uri-list')).text()).split(/\r?\n/).filter((u) => u.startsWith('file:'));
    const paths = uris.map((u) => { try { return fileURLToPath(u); } catch { return null; } }).filter(Boolean);
    if (paths.length) return { kind: 'files', paths };
  }
  if (types.includes('text/plain')) {
    const text = await clipboard.readText();
    if (text.trim()) return { kind: 'text', text };
  }
  // Files copied in Explorer may not surface through the web-style API; ask Windows directly.
  const paths = await clipboardFiles();
  return paths.length ? { kind: 'files', paths } : null;
}
async function sendHeld(x, target = targetFor(config.target)) {
  if (x.kind === 'files') return sendPaths(x.paths, target);
  return [x.kind === 'image' ? sendBuffer(x.name, x.mime, x.data, target) : sendText(x.text, target)].filter(Boolean);
}
async function paste() {
  const x = await readClipboard();
  if (!x) return 'empty';
  await sendHeld(x);
  return x.kind;
}

// ---------- receiving ----------
let ws = null, reconnectTimer = null, backoff = 2, lastRx = 0, fetching = null, presenceTimer = null;

function setConn(c) {
  if (status.conn !== c) { status.conn = c; pushState(); }
}

function connect() {
  clearTimeout(reconnectTimer);
  if (!isSetUp()) return setConn('offline');
  const url = config.server.replace(/^http/, 'ws') + '/api/ws?t=' + encodeURIComponent(config.token);
  let sock;
  try { sock = new WebSocket(url); } catch { return scheduleReconnect(); }
  ws = sock;
  let opened = false;
  sock.onopen = () => { if (ws !== sock) return; opened = true; backoff = 2; lastRx = Date.now(); setConn('online'); fetchPending(); refreshStatus(); };
  sock.onmessage = (e) => {
    if (ws !== sock) return;
    lastRx = Date.now();
    const msg = String(e.data);
    if (msg.includes('"item"')) fetchPending();
    else if (msg.includes('"update"')) { if (JSON.parse(msg).version !== app.getVersion()) checkUpdates(); }
    else if (msg.includes('"got"')) reachedNow(JSON.parse(msg).ids);
    else if (msg.includes('"typing"')) writing(JSON.parse(msg).from);
    else if (msg.includes('"presence"')) { clearTimeout(presenceTimer); presenceTimer = setTimeout(refreshStatus, 1000); }
  };
  sock.onclose = sock.onerror = () => {
    if (ws !== sock) return;
    ws = null;
    if (status.conn === 'online') setConn('connecting');
    if (opened) return scheduleReconnect();
    // Never got through: maybe the ISP is blocking the server's address. Retry soon if another way was found.
    checkRoute(config.server).then((changed) => { if (!ws) scheduleReconnect(changed ? 0.5 : undefined); });
  };
}
function dropSocket() {
  const sock = ws;
  ws = null;
  if (sock) try { sock.close(); } catch {}
  scheduleReconnect(0.5);
}
function scheduleReconnect(sec) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, (sec ?? backoff) * 1000);
  if (sec === undefined) backoff = Math.min(backoff * 2, 30);
}
// Keepalive; a socket that stops answering (Wi-Fi switch, sleep) gets replaced.
setInterval(() => {
  if (!ws || ws.readyState !== 1) return;
  if (Date.now() - lastRx > 70000) return dropSocket();
  try { ws.send('ping'); } catch {}
}, 25000);
// Fallback for networks that block WebSockets: poll while the socket is down.
setInterval(async () => {
  if (ws && ws.readyState === 1) return;
  const ok = await fetchPending();
  setConn(ok ? 'polling' : 'offline');
}, 20000);

// Who this laptop is signed in as, with the language they picked (on either device).
function setMe(me) {
  config.me = me;
  saveConfig();
  setLang(me?.lang);
  trayMenu();
}

async function refreshStatus() {
  try {
    const s = await (await api('/api/status')).json();
    status.phoneSubs = s.subs;
    status.friends = s.friends || [];
    status.owner = !!s.owner;
    const before = status.people;
    status.people = s.people || [];
    if (before) for (const p of status.people) if (p.state === 'received' && before.find((b) => b.id === p.id)?.state !== 'received') notifyRequest(p);
    if (s.me && JSON.stringify(s.me) !== JSON.stringify(config.me)) setMe(s.me);
    pushState();
    syncSendTo();
  } catch {}
}
setInterval(refreshStatus, 5 * 60 * 1000);

function fetchPending() {
  if (!fetching) fetching = doFetchPending().finally(() => { fetching = null; });
  return fetching;
}

async function doFetchPending() {
  let list;
  try { list = await (await api('/api/pending')).json(); } catch { return false; }
  for (const item of list) {
    try {
      if (history.some((h) => h.serverId === item.id)) { await api(`/api/items/${item.id}/ack`, { method: 'POST' }); continue; }
      const entry = { id: newId(), serverId: item.id, dir: 'in', kind: item.kind, time: Date.now(), seen: mode === 'full' && alive() && win.isFocused() };
      if (item.from_user && item.from_user !== config.me?.id) { entry.from = item.from_name; entry.fromKey = item.from_user; }
      if (item.kind === 'text') {
        entry.text = item.text;
        entry.size = item.text.length;
        if (config.copyText) clipboard.writeText(item.text).catch(() => {});
      } else {
        const buf = Buffer.from(await (await api(`/api/items/${item.id}`)).arrayBuffer());
        fs.mkdirSync(INBOX, { recursive: true });
        entry.path = uniquePath(INBOX, safeName(item.name));
        await fsp.writeFile(entry.path, buf);
        Object.assign(entry, { name: path.basename(entry.path), mime: item.mime, size: buf.length });
      }
      history.unshift(entry);
      persist();
      await api(`/api/items/${item.id}/ack`, { method: 'POST' });
      notifyReceived(entry);
      send('ui', { type: 'received', id: entry.id });
    } catch (e) {
      console.error('receive failed', e);
    }
  }
  return true;
}

// What was waiting has reached them: the second check.
function reachedNow(ids = []) {
  for (const h of history) if (h.dir === 'out' && h.warn && ids.includes(h.sentId)) { h.warn = null; float.sent(h); }
  persist();
}

function notifyFailed(entry) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: t('Couldn\'t send'), body: `${entry.kind === 'text' ? entry.text.slice(0, 80) : entry.name} · ${t(entry.error)}`, icon: path.join(ASSETS, 'app.png') });
  n.on('click', () => showPanel({ highlight: entry.id }));
  n.show();
}

function notifyReceived(entry) {
  if (!config.notify) return;
  if (mode === 'full' && alive() && win.isFocused()) return; // you're looking at the list it just appeared in
  // A bubble you can answer, unless you're in the middle of something: then Windows decides when to show it.
  if (!native.busy()) return void float.arrive(entry).catch((e) => { console.error('bubble', e); toast(entry); });
  toast(entry);
}
function toast(entry) {
  if (!Notification.isSupported()) return;
  const isImage = entry.mime?.startsWith('image/') && !/heic/.test(entry.mime);
  const n = new Notification({
    title: t(entry.kind !== 'text' ? 'From {from}' : config.copyText ? 'Text from {from}, copied' : 'Text from {from}', { from: entry.from || t('your phone') }),
    body: entry.kind === 'text' ? entry.text.slice(0, 200) : entry.name,
    icon: isImage ? entry.path : path.join(ASSETS, 'app.png'),
    silent: false,
  });
  n.on('click', () => showPanel({ highlight: entry.id }));
  n.show();
}

function notifyRequest(p) {
  if (!config.notify || !Notification.isSupported()) return;
  const n = new Notification({ title: t('Friend request from {name}', { name: p.name }), body: t('Click to answer in Beam'), icon: path.join(ASSETS, 'app.png') });
  n.on('click', () => showPanel().then(() => send('ui', { type: 'friends' })));
  n.show();
}

const safeName = (n) => (n || 'file').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '_').slice(0, 180) || 'file';
function uniquePath(dir, name) {
  const ext = path.extname(name), stem = path.basename(name, ext);
  let p = path.join(dir, name);
  for (let i = 2; fs.existsSync(p); i++) p = path.join(dir, `${stem} (${i})${ext}`);
  return p;
}

// ---------- item actions ----------
function copyFileToClipboard(file, isImage) {
  return new Promise((resolve) => {
    const script = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$d = New-Object System.Windows.Forms.DataObject
$c = New-Object System.Collections.Specialized.StringCollection
[void]$c.Add($env:BEAM_FILE)
$d.SetFileDropList($c)
if ($env:BEAM_IMAGE -eq '1') { try { $img = [System.Drawing.Image]::FromFile($env:BEAM_FILE); $d.SetImage((New-Object System.Drawing.Bitmap $img)); $img.Dispose() } catch {} }
[System.Windows.Forms.Clipboard]::SetDataObject($d, $true)`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', script],
      { windowsHide: true, env: { ...process.env, BEAM_FILE: file, BEAM_IMAGE: isImage ? '1' : '0' } }, (err) => resolve(!err));
  });
}

async function itemAction(id, act) {
  const entry = history.find((h) => h.id === id);
  if (!entry) return { ok: false };
  const exists = entry.path && fs.existsSync(entry.path);
  switch (act) {
    case 'open':
      if (entry.kind === 'text') {
        const isLink = /^https?:\/\/\S+$/.test(entry.text.trim());
        if (isLink) shell.openExternal(entry.text.trim());
        else clipboard.writeText(entry.text).catch(() => {});
        return { ok: true, msg: isLink ? null : t('Copied') };
      }
      if (!exists) return { ok: false, msg: t('File no longer exists') };
      shell.openPath(entry.path);
      return { ok: true };
    case 'copy':
      if (entry.kind === 'text') { await clipboard.writeText(entry.text); return { ok: true, msg: t('Copied') }; }
      if (!exists) return { ok: false, msg: t('File no longer exists') };
      return (await copyFileToClipboard(entry.path, entry.mime?.startsWith('image/'))) ? { ok: true, msg: t('Copied, paste anywhere') } : { ok: false, msg: t('Couldn\'t copy') };
    case 'save': {
      if (entry.kind === 'text' || !exists) return { ok: false, msg: t('Nothing to save') };
      const dest = uniquePath(app.getPath('downloads'), entry.name);
      await fsp.copyFile(entry.path, dest);
      entry.savedTo = dest;
      persist();
      return { ok: true, msg: t('Saved to Downloads') };
    }
    case 'reveal':
      if (entry.savedTo && fs.existsSync(entry.savedTo)) shell.showItemInFolder(entry.savedTo);
      else if (exists) shell.showItemInFolder(entry.path);
      return { ok: true };
    case 'retry':
      retry(entry);
      return { ok: true };
    case 'delete':
      history = history.filter((h) => h !== entry);
      if (entry.dir === 'in' && exists) fs.rm(entry.path, { force: true }, () => {});
      persist();
      return { ok: true };
  }
  return { ok: false };
}

// ---------- startup / install ----------
const loginOpts = () => ({ path: process.execPath, args: app.isPackaged ? [] : [app.getAppPath()], name: 'Beam' });

// Electron's own answer (openAtLogin) says no even with Beam in the list, so look for it there. `enabled` also covers
// Windows' own switch in Task Manager → Startup.
const startsWithWindows = () => (app.getLoginItemSettings(loginOpts()).launchItems || []).some((i) => i.name === 'Beam' && i.enabled);

const SEND_TO = () => path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'SendTo');
const launchArgs = (extra = '') => [app.isPackaged ? '' : `"${app.getAppPath()}"`, extra].filter(Boolean).join(' ');

// Windows can't look inside app.asar, where the assets are once installed: there the icon is the program's own.
const linkIcon = () => (app.isPackaged ? process.execPath : path.join(ASSETS, 'app.ico'));
// Written again by each version, so a new icon reaches those who already had Beam.
function startMenuLink() {
  shell.writeShortcutLink(path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Beam.lnk'),
    { target: process.execPath, args: launchArgs(), icon: linkIcon(), iconIndex: 0, appUserModelId: AUMID, description: t('Send files to your phone and friends') });
  config.linked = app.getVersion();
}

function install({ startup = true } = {}) {
  if (SANDBOX) return;
  startMenuLink();
  fs.rm(path.join(SEND_TO(), 'iPhone (Beam).lnk'), { force: true }, () => {}); // name used before friends existed
  config.exe = process.execPath;
  saveConfig();
  syncSendTo(true);
  app.setLoginItemSettings({ ...loginOpts(), openAtLogin: startup });
  // Copies from before the setup file existed lived in %LOCALAPPDATA%\Beam\app. original-fs: Electron's fs opens the
  // app.asar inside as a folder and then can't delete it (EBUSY).
  const oldApp = path.join(ROOT, 'app');
  if (app.isPackaged && !process.execPath.startsWith(oldApp + path.sep)) require('original-fs').rm(oldApp, { recursive: true, force: true }, () => {});
}

// Right-click → Send to → "Mi móvil (Beam)", "Diego (Beam)", ...
const PHONE_LNK = { es: 'Mi móvil (Beam).lnk', en: 'My phone (Beam).lnk' };
let sendToKey = '';
function syncSendTo(force = false) {
  if (SANDBOX) return;
  if (!force && !['es', 'en'].some((l) => fs.existsSync(path.join(SEND_TO(), PHONE_LNK[l])))) return; // not installed (e.g. running from source)
  const list = targets().filter((x) => x.key !== PRACTICE);
  const key = JSON.stringify(list.map((t) => [t.key, t.label]));
  if (key === sendToKey && !force) return;
  sendToKey = key;
  const want = new Map(list.map((t) => [`${safeName(t.label)} (Beam).lnk`, t]));
  try {
    for (const f of fs.readdirSync(SEND_TO())) if (f.endsWith(' (Beam).lnk') && !want.has(f)) fs.rmSync(path.join(SEND_TO(), f), { force: true });
  } catch {}
  for (const [file, target] of want) {
    shell.writeShortcutLink(path.join(SEND_TO(), file), {
      target: process.execPath, args: launchArgs(`--to=${target.key}`), icon: linkIcon(), iconIndex: 0, description: t('Send to {to} with Beam', { to: target.label }),
    });
  }
}

// Files passed on the command line (Explorer "Send to" or a second launch).
function pathsFromArgv(argv) {
  const self = path.resolve(app.getAppPath());
  return argv.slice(1).filter((a) => !a.startsWith('-') && path.resolve(a) !== self && fs.existsSync(a));
}

function handleArgv(argv) {
  if (!isSetUp()) return openSetup();
  const paths = pathsFromArgv(argv);
  const to = argv.find((a) => a.startsWith('--to='));
  if (paths.length) {
    const target = targetFor(to ? to.slice(5) : config.target);
    sendPaths(paths, target).then((entries) => float.showSending(entries, target));
  } else {
    // Opening Beam again (a key set to launch it, the Start menu) does the same as the shortcut.
    float.toggle();
  }
}

// ---------- what's new ----------
// Said once, by Beam, in a bubble like any other: to those who had it before this version, when it doesn't interrupt and there's
// someone to see it. Updates install while nobody is using the laptop, so 4.0.0 was telling an empty chair: hence 4.0.1 says it again.
const NEWS = '4.0.1';
function tellNews() {
  if (!isSetUp() || config.news === NEWS) return;
  const there = powerMonitor.getSystemIdleState(10) === 'active'; // not idle, not locked
  if (!there || native.busy() || mode !== 'hidden' || float.busy()) return void setTimeout(tellNews, 15 * 1000);
  config.news = NEWS;
  saveConfig();
  float.news(t('Beam has a new look! Copy something and press {key}, or drag it to the top of the screen.', { key: config.hotkey }), t('See what\'s new'));
}

// ---------- first-run setup ----------
let setupWin = null;
function openSetup() {
  if (setupWin && !setupWin.isDestroyed()) { setupWin.show(); setupWin.focus(); return; }
  setupWin = new BrowserWindow({
    width: 560, height: 660, show: false, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, maximizable: false,
    fullscreenable: false, title: t('Set up Beam'), icon: path.join(ASSETS, 'app.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  setupWin.webContents.on('will-navigate', (e) => e.preventDefault());
  setupWin.once('ready-to-show', () => setupWin.show());
  setupWin.on('closed', () => {
    setupWin = null;
    if (!isSetUp()) quit(); // closed before joining: nothing to keep running for
  });
  setupWin.loadFile(path.join(__dirname, 'ui', 'setup.html'));
}

// What someone pasted: an invite link, a bare invite code, a 6-digit pairing code from their other device, or the server's own key.
function parseInvite(input) {
  const raw = String(input || '').trim();
  const m = raw.match(/(https?:\/\/[^\s/]+)\/join\?c=([A-Za-z0-9-]+)/);
  if (m) return { server: m[1], kind: 'invite', code: m[2].toUpperCase().replace(/[^A-Z0-9]/g, '') };
  const digits = raw.replace(/[\s-]/g, '');
  if (/^\d{6}$/.test(digits)) return { server: DEFAULT_SERVER, kind: 'pair', code: digits };
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length === 8) return { server: DEFAULT_SERVER, kind: 'invite', code };
  if (/^[0-9a-f]{32,}$/i.test(raw)) return { server: DEFAULT_SERVER, kind: 'key', code: raw };
  return null;
}

async function publicCall(server, p, body, retried = false) {
  let res;
  try {
    res = await fetch(server + p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  } catch {
    if (!retried && await checkRoute(server)) return publicCall(server, p, body, true);
    throw new Error('Can\'t reach Beam. Check your internet connection');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
  return data;
}

const qrSvg = (text) => {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
};
async function pairCode() {
  const { code, expires } = await (await api('/api/pair/start', { method: 'POST' })).json();
  const url = `${config.server}/?pair=${code}&lang=${config.me?.lang || 'es'}`;
  return { code, expires, url, qr: qrSvg(url), host: new URL(config.server).host };
}

let quitting = false;
// ---------- updates ----------
// Each GitHub release carries latest.yml next to Beam-Setup.exe. electron-updater reads it, downloads the new
// setup in the background, and Beam restarts into it once it's idle: it's a tray app, so it rarely quits by itself.
// The server says when there's a new one ("update" on the live connection); looking every few hours is for when it can't.
const UPDATE_EVERY = 6 * 3600 * 1000;
const update = { state: 'off', version: null, error: null }; // off | idle | checking | downloading | ready | error
let updater = null;
const UPDATE_DRY_RUN = !!process.env.BEAM_UPDATE_DRY_RUN; // tests: check and download, never install

function initUpdates() {
  if (!app.isPackaged || (SANDBOX && !UPDATE_DRY_RUN)) return; // running from source: nothing to update
  try { updater = require('electron-updater').autoUpdater; } catch { return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.logger = null;
  const set = (state, extra = {}) => { Object.assign(update, { state, error: null }, extra); pushState(); };
  updater.on('checking-for-update', () => set('checking'));
  updater.on('update-not-available', () => set('idle'));
  updater.on('update-available', (info) => set('downloading', { version: info.version }));
  updater.on('update-downloaded', (info) => { set('ready', { version: info.version }); installWhenIdle(); });
  updater.on('error', (e) => set('error', { error: String(e?.message || e).split('\n')[0].slice(0, 160) }));
  update.state = 'idle';
  setTimeout(checkUpdates, UPDATE_DRY_RUN ? 2000 : 30 * 1000); // let startup settle first
  setInterval(checkUpdates, UPDATE_EVERY);
}

function checkUpdates() {
  if (!updater || update.state === 'downloading' || update.state === 'ready') return;
  updater.checkForUpdates().catch(() => {});
}

function installWhenIdle() {
  if (UPDATE_DRY_RUN) return;
  if (mode !== 'hidden' || float.busy() || sending || queue.length || fetching) return setTimeout(installWhenIdle, 60 * 1000);
  quitting = true;
  globalShortcut.unregisterAll();
  if (tray) tray.destroy();
  updater.quitAndInstall(true, true); // silent install, then start the new version
}

function quit() {
  quitting = true;
  native.stop();
  globalShortcut.unregisterAll();
  if (tray) tray.destroy();
  app.quit();
}

// ---------- IPC ----------
ipcMain.handle('state', () => snapshot());
ipcMain.handle('send-paths', (_e, paths) => { sendPaths(paths); return true; });
ipcMain.handle('send-text', (_e, text) => { sendText(text); return true; });
ipcMain.handle('send-blob', (_e, { name, mime, data }) => { sendBuffer(safeName(name), mime, Buffer.from(data)); return true; });
ipcMain.handle('paste', () => paste());
ipcMain.handle('browse', async () => {
  const r = await dialog.showOpenDialog(alive() ? win : undefined, { title: t('Send to {to}', { to: targetFor(config.target).label }), properties: ['openFile', 'multiSelections'] });
  if (!r.canceled) sendPaths(r.filePaths);
  return !r.canceled;
});
ipcMain.handle('item', (_e, { id, act }) => itemAction(id, act));
ipcMain.handle('hide', () => hidePanel());
ipcMain.handle('pair', () => pairCode());
ipcMain.handle('set-target', (_e, key) => { config.target = targetFor(key).key; saveConfig(); pushState(); return config.target; });
ipcMain.handle('invite', async () => {
  const inv = await (await api('/api/invites', { method: 'POST' })).json();
  await clipboard.writeText(inv.url).catch(() => {});
  return inv;
});
// Asks, accepts, says no or removes, depending on where the two of you stand.
ipcMain.handle('friend', async (_e, id, on) => {
  await api(`/api/friends/${id}`, { method: on ? 'POST' : 'DELETE' });
  await refreshStatus();
});
ipcMain.handle('link-people', async (_e, a, b, on) => {
  await api('/api/people/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a, b, on }) });
  await refreshStatus();
});
ipcMain.handle('set-me', async (_e, patch) => { // { name } or { lang }
  setMe(await (await api('/api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) })).json());
  pushState();
  syncSendTo();
  return config.me;
});
ipcMain.on('writing', (_e, key) => tellWriting(key));
ipcMain.handle('copy-text', (_e, text) => clipboard.writeText(text));

// Setup window
ipcMain.handle('setup:info', async () => ({
  clipboard: String(await clipboard.readText().catch(() => '')).trim().slice(0, 300), hotkey: config.hotkey, setUp: isSetUp(), me: config.me || null, lang: config.me?.lang || 'es',
}));
ipcMain.handle('setup:check', async (_e, input) => {
  const inv = parseInvite(input);
  if (!inv) throw new Error('That doesn\'t look like an invite. Paste the whole link');
  if (inv.kind !== 'invite') return { kind: inv.kind };
  const { from } = await publicCall(inv.server, `/api/invites/${inv.code}`);
  return { kind: 'invite', from };
});
ipcMain.handle('setup:join', async (_e, { input, name }) => {
  const inv = parseInvite(input);
  if (!inv) throw new Error('That doesn\'t look like an invite');
  const data = inv.kind === 'pair'
    ? await publicCall(inv.server, '/api/pair/claim', { code: inv.code })
    : await publicCall(inv.server, '/api/join', { code: inv.code, name });
  Object.assign(config, { server: inv.server.replace(/\/+$/, ''), token: data.token });
  config.news = NEWS; // new here: the setup already explains it as it is now
  setMe(data.user);
  dropSocket();
  install();
  updateTray();
  return data.user;
});
ipcMain.handle('setup:startup', (_e, on) => { if (!SANDBOX) app.setLoginItemSettings({ ...loginOpts(), openAtLogin: !!on }); });
ipcMain.handle('setup:status', async () => (await api('/api/status')).json());
ipcMain.handle('setup:finish', () => {
  if (setupWin && !setupWin.isDestroyed()) setupWin.close();
  showPanel();
  float.warm();
});
ipcMain.handle('setup:close', () => { if (setupWin && !setupWin.isDestroyed()) setupWin.close(); });
ipcMain.handle('set-config', (_e, patch) => {
  if ('hotkey' in patch) {
    const prev = config.hotkey;
    if (!registerHotkey(patch.hotkey)) { registerHotkey(prev); pushState(); return { ok: false, msg: t('{key} is taken by another app', { key: patch.hotkey }) }; }
    config.hotkey = patch.hotkey;
  }
  if ('copyText' in patch) config.copyText = !!patch.copyText;
  if ('notify' in patch) config.notify = !!patch.notify;
  if ('diagnostics' in patch && config.diagnostics !== !!patch.diagnostics) { config.diagnostics = !!patch.diagnostics; health.turn(config.diagnostics); }
  if ('dragPop' in patch) { config.dragPop = !!patch.dragPop; float.warm(); }
  if ('practice' in patch && config.practice !== !!patch.practice) { config.practice = !!patch.practice; if (config.practice) echo.hello(); }
  if (['auto', 'full', 'light'].includes(patch.graphics)) { config.graphics = patch.graphics; config.slow = false; }
  if ('startup' in patch && !SANDBOX) app.setLoginItemSettings({ ...loginOpts(), openAtLogin: !!patch.startup });
  saveConfig();
  pushState();
  if (patch.tips === 'again') { config.tips = {}; saveConfig(); pushState(); }
  if ('graphics' in patch) setTimeout(() => applyGraphics(true), 250);
  return { ok: true };
});
ipcMain.handle('open-inbox', () => { fs.mkdirSync(INBOX, { recursive: true }); shell.openPath(INBOX); });
ipcMain.handle('clear-history', () => {
  for (const h of history) if (h.dir === 'in' && h.path) fs.rm(h.path, { force: true }, () => {});
  history = history.filter((h) => h.status === 'sending');
  persist();
});
ipcMain.handle('quit', () => quit());
ipcMain.handle('check-updates', () => { checkUpdates(); return update; });
ipcMain.handle('install-update', () => { if (update.state === 'ready') { hidePanel(); installWhenIdle(); } });

const dragIcon = () => nativeImage.createFromPath(path.join(ASSETS, 'drag.png'));
function dragOut(id, page) {
  const entry = history.find((h) => h.id === id);
  if (!entry || !entry.path || !fs.existsSync(entry.path)) return;
  let icon = dragIcon();
  if (entry.mime?.startsWith('image/')) {
    const img = nativeImage.createFromPath(entry.path);
    if (!img.isEmpty()) icon = img.resize({ width: 72 });
  }
  page.startDrag({ file: entry.path, icon });
}
ipcMain.on('drag-out', (e, id) => dragOut(id, e.sender));

float.init({
  state: () => ({ lang: config.me?.lang || 'es', light: lightGraphics(), tips: config.tips, targets: targets(), target: targetFor(config.target).key, unread: unread() }),
  light: lightGraphics, quitting: () => quitting, wantsDrag: () => isSetUp() && config.dragPop, windowOpen: () => mode === 'full' && alive(), dragOverWindow, health, openPanel: (from) => showPanel({ from }),
  slow: () => tooSlow(),
  markSeen: (ids) => { let any = false; for (const h of history) if (ids.includes(h.id) && !h.seen) h.seen = any = true; if (any) persist(); },
  iconOf, openNews: () => showPanel().then(() => send('ui', { type: 'news' })),
  tip: (id, n) => { const had = config.tips[id] || 0; config.tips[id] = n === 9 ? 9 : Math.min(9, had + n); saveConfig(); },
  tellWriting, pick, targetFor, sendPaths, sendText, sendBuffer: (name, mime, buf, to) => sendBuffer(safeName(name), mime, buf, to), sendHeld, readClipboard, mimeOf, dragOut,
});

// ---------- boot ----------
app.on('second-instance', (_e, argv) => handleArgv(argv));
app.on('window-all-closed', (e) => e.preventDefault());

if (primary) health.listen(app);
app.whenReady().then(() => {
  if (!primary) return;
  fs.mkdirSync(INBOX, { recursive: true });
  loadHistory();
  // First run of a new install, or an update that moved the program (e.g. from the old install.ps1 location).
  if (isSetUp() && (process.argv.includes('--install') || (app.isPackaged && config.exe !== process.execPath))) install();
  else if (isSetUp() && app.isPackaged && !SANDBOX && config.linked !== app.getVersion()) { startMenuLink(); saveConfig(); }
  createTray();
  if (!SANDBOX) registerHotkey(config.hotkey);
  if (!hotkeyOk && !SANDBOX && Notification.isSupported()) {
    new Notification({ title: t('Beam hotkey unavailable'), body: t('{key} is used by another app. Pick another one in Beam → Settings.', { key: config.hotkey }) }).show();
  }
  startNative();
  health.init({
    file: path.join(ROOT, 'health.json'), version: app.getVersion(), on: () => isSetUp() && config.diagnostics,
    about: () => ({ graphics: config.graphics, light: lightGraphics(), pop: config.dragPop, notices: native.ok }),
    post: (report) => api('/api/health', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) }),
  });
  if (native.error) health.error(native.error, { message: true });
  setTimeout(float.warm, 3000); // once the rest has started
  setTimeout(tellNews, Number(process.env.BEAM_NEWS_AFTER) || 25 * 1000);
  // A laptop without a usable graphics chip draws everything with the processor: light suits it better.
  setTimeout(() => { if (chip && /software|disabled/.test(app.getGPUFeatureStatus().gpu_compositing)) tooSlow(); }, 5000);
  connect();
  initUpdates();
  powerMonitor.on('resume', dropSocket);
  powerMonitor.on('unlock-screen', () => { if (!ws) dropSocket(); });
  if (!isSetUp()) openSetup();
  else if (pathsFromArgv(process.argv).length) handleArgv(process.argv);
  else if (process.argv.includes('--settings')) showPanel().then(() => send('ui', { type: 'settings' }));
  else if (process.argv.includes('--install') || process.argv.includes('--show')) showPanel();
});
