// Draws Beam's icons from the same marble the app uses (ui/marble.js): the program, the one by the clock in its three
// states, the one you drag, and the phone's. Run it after changing the marble:  npx electron tools/make-icons.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const ASSETS = path.join(__dirname, '..', 'assets'), PHONE = path.join(__dirname, '..', '..', 'server', 'public');
const TRAY = [16, 20, 24, 32, 40, 48, 64], APP = [...TRAY, 128, 256];

// Runs in a page, because drawing the marble takes a browser. Returns one PNG as a data URL.
async function draw(size, kind) {
  const load = (svg) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" ')); });
  // By the clock it's 16 to 24 dots wide: the swirls would be mud and the arrow a thread. Same colours, fewer things, thicker.
  const w = size <= 20 ? 15 : size <= 32 ? 13 : 11.5;
  const small = `<svg viewBox="0 0 100 100"><defs><radialGradient id="a" cx=".3" cy=".88" r="1.02"><stop stop-color="#ff9ed0"/><stop offset=".42" stop-color="#b06bff"/><stop offset=".74" stop-color="#6a55ff"/><stop offset="1" stop-color="#4a3fe0"/></radialGradient>
    <linearGradient id="r" x1=".1" y1="0" x2=".85" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity=".15"/><stop offset="1" stop-color="#fff" stop-opacity=".7"/></linearGradient></defs>
    <circle cx="50" cy="50" r="49" fill="url(#a)"/><circle cx="50" cy="50" r="46.5" fill="none" stroke="url(#r)" stroke-width="${size <= 24 ? 5 : 3.5}"/>
    <path d="M50 77V27M27.500 48 50 25.500 72.500 48" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const big = beamMark().replace('viewBox="0 0 100 100"', 'viewBox="3 3 94 94"');
  const img = await load(size <= 48 ? small : big), k = size < 128 ? 8 : 2, S = size * k; // drawn larger and shrunk, for clean edges
  const cv = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = cv.getContext('2d');
  g.imageSmoothingQuality = 'high';
  if (kind === 'phone') { // phones round the corners themselves, so theirs is a full square: the marble on Beam's teal
    const fold = (x, y, r, c) => { const f = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S); f.addColorStop(0, c); f.addColorStop(1, c.slice(0, 7) + '00'); g.fillStyle = f; g.fillRect(0, 0, S, S); };
    g.fillStyle = '#0a4353'; g.fillRect(0, 0, S, S);
    fold(0.15, 0.05, 0.8, '#3aa4aaff'); fold(1, 0.9, 0.62, '#ffb082cc'); fold(0.1, 1, 0.7, '#062a35ff'); fold(0.9, 0.1, 0.5, '#0c6278ff');
    g.shadowColor = '#021820a6'; g.shadowBlur = S * 0.07; g.shadowOffsetY = S * 0.035;
    g.drawImage(img, S * 0.13, S * 0.12, S * 0.74, S * 0.74);
  } else {
    if (kind === 'off') g.filter = 'grayscale(1) brightness(0.92)';
    g.drawImage(img, 0, 0, S, S);
    g.filter = 'none';
  }
  if (kind === 'unread') { // a gap around the dot instead of a white ring, so it works on dark and light taskbars
    const r = S * (size <= 24 ? 0.205 : 0.19), x = S - r, y = r;
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, r * 1.32, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ff5a4d'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // Halved step by step: one big jump leaves jagged edges.
  let from = cv;
  while (from.width > size) {
    const next = Object.assign(document.createElement('canvas'), { width: from.width / 2, height: from.width / 2 }), n = next.getContext('2d');
    n.imageSmoothingQuality = 'high'; n.drawImage(from, 0, 0, next.width, next.height); from = next;
  }
  return from.toDataURL('image/png');
}

function ico(images) { // [{ size, png }]
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let at = head.length;
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i;
    head[e] = head[e + 1] = size % 256; // 0 means 256
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(at, e + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...images.map((x) => x.png)]);
}

app.disableHardwareAcceleration();
app.setPath('userData', path.join(app.getPath('temp'), 'beam-icons'));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<body>');
  await win.webContents.executeJavaScript(`${fs.readFileSync(path.join(__dirname, '..', 'ui', 'marble.js'), 'utf8')}\nwindow.beamMark = beamMark; 0`);
  const png = async (size, kind) => Buffer.from((await win.webContents.executeJavaScript(`(${draw})(${size}, ${JSON.stringify(kind)})`)).split(',')[1], 'base64');
  const pack = async (sizes, kind) => { const all = []; for (const size of sizes) all.push({ size, png: await png(size, kind) }); return ico(all); };
  const save = (dir, name, data) => fs.writeFileSync(path.join(dir, name), data);
  save(ASSETS, 'app.ico', await pack(APP, 'on'));
  save(ASSETS, 'tray-on.ico', await pack(TRAY, 'on'));
  save(ASSETS, 'tray-off.ico', await pack(TRAY, 'off'));
  save(ASSETS, 'tray-unread.ico', await pack(TRAY, 'unread'));
  save(ASSETS, 'app.png', await png(256, 'on'));
  save(ASSETS, 'drag.png', await png(64, 'on'));
  save(PHONE, 'apple-touch-icon.png', await png(180, 'phone'));
  save(PHONE, 'icon-192.png', await png(192, 'phone'));
  save(PHONE, 'icon-512.png', await png(512, 'phone'));
  app.exit(0);
}).catch((e) => { fs.writeSync(2, `${e.stack}\n`); app.exit(1); });
