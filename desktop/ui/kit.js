// Shared by the glass pages (pieces, chat) and Beam's window: springs, the glass itself, and small drawings.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const node = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

// Light graphics: no picture behind the glass and nothing moves once it has arrived.
let light = false;
function useState(s) { tips = s.tips || {}; light = s.light; document.documentElement.classList.toggle('light', light); setLang(s.lang); }

// ---------- movement ----------
// Everything that moves is a spring, so it can change its mind halfway.
const spring = (v) => ({ v, t: v, d: 0 });
function step(s, dt, k = 240, c = 21) { if (still) { s.v = s.t; s.d = 0; return; } s.d += ((s.t - s.v) * k - s.d * c) * dt; s.v += s.d * dt; }
const moving = (s) => Math.abs(s.t - s.v) > 0.004 * Math.max(1, Math.abs(s.t) * 0.05) || Math.abs(s.d) > 0.03;

// One loop per page. `frame(seconds)` says how it goes on: FAST while something is on its way, CALM when things only float
// (a third of the work, and the eye doesn't notice at that speed), or false to sleep.
const FAST = 1, CALM = 2;
let running = false, before = 0, slowFrames = 0, frames = 0, resting = null;
function wake() {
  if (resting) { clearTimeout(resting); resting = null; running = false; }
  if (running) return;
  running = true;
  before = performance.now();
  frames = slowFrames = 0;
  requestAnimationFrame(tick);
}
function tick(now) {
  const real = Math.max(0, Math.min(1, (now - before) / 1000));
  before = now;
  const next = frame(real);
  if (next === CALM) { resting = setTimeout(() => { resting = null; frames = slowFrames = 0; requestAnimationFrame(tick); }, 34); return; }
  // A laptop that can't keep up while things are moving says so once; Auto then stays on light graphics.
  if (++frames > 6 && real > 0.034) slowFrames++;
  if (frames === 40 && slowFrames > 20 && !light) float.tell('slow');
  if (next) requestAnimationFrame(tick); else running = false;
}

// ---------- glass ----------
// Drawn once per piece from one picture of the screen: the edges bend what's behind them, the middle is frosted, and from
// then on it's a flat image that just moves. Same recipe as a live effect, without working on every frame.
let picture = null;
function usePicture(p) {
  const { width: w, height: h, data: d } = p, sharp = new ImageData(w, h), to = new Uint32Array(sharp.data.buffer);
  for (let i = 0, j = 0; i < to.length; i++, j += 4) to[i] = 0xff000000 | (d[j] << 16) | (d[j + 1] << 8) | d[j + 2]; // Windows hands it over with red and blue swapped
  // Frosted once for everything, so each piece only has to look things up.
  const frosted = (px) => {
    const a = new OffscreenCanvas(w, h), b = new OffscreenCanvas(w, h), g = b.getContext('2d', { willReadFrequently: true });
    a.getContext('2d').putImageData(sharp, 0, 0);
    g.filter = `blur(${px * p.k}px)`;
    g.drawImage(a, 0, 0);
    return g.getImageData(0, 0, w, h).data;
  };
  picture = { w, h, k: p.k, soft: frosted(4.5), slight: frosted(1), frosted };
}
function paintGlass(el, left, top, clear = false, deep = 0.5) {
  if (light || !picture || !el.offsetWidth) return;
  const w = el.offsetWidth, h = el.offsetHeight, q = Math.min(1.5, devicePixelRatio || 1), W = Math.round(w * q), H = Math.round(h * q);
  const spot = `${Math.round(left)},${Math.round(top)},${W},${H}`;
  if (el.spot === spot && el.picture === picture) return; // it hasn't moved
  el.spot = spot;
  el.picture = picture;
  const r = Math.min(parseFloat(getComputedStyle(el).borderBottomLeftRadius) || 0, w / 2, h / 2), band = Math.min(24, h / 2, w / 2), bend = clear ? 26 : 40;
  const cv = $(':scope > canvas', el) || el.insertBefore(document.createElement('canvas'), el.firstChild);
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d'), out = g.createImageData(W, H), o = out.data, { w: pw, h: ph, k } = picture, middle = clear ? picture.slight : deep > 0.5 ? (picture.deep ??= picture.frosted(11)) : picture.soft;
  const sat = clear ? 1.1 : 1.45, dim = clear ? 1.04 : 0.86, tint = clear ? 0.13 : deep, keep = 1 - tint, tr = (clear ? 255 : 12) * tint, tg = (clear ? 255 : 38) * tint, tb = (clear ? 255 : 47) * tint;
  const at = (x, y) => (Math.max(0, Math.min(ph - 1, Math.round((top + y) * k))) * pw + Math.max(0, Math.min(pw - 1, Math.round((left + x) * k)))) * 4;
  for (let j = 0, i = 0; j < H; j++) for (let n = 0; n < W; n++, i += 4) {
    const x = (n + 0.5) / q, y = (j + 0.5) / q;
    // How far inside the rounded shape this point is, and which way out is.
    const ax = Math.abs(x - w / 2) - w / 2 + r, ay = Math.abs(y - h / 2) - h / 2 + r, ox = Math.max(ax, 0), oy = Math.max(ay, 0), len = Math.sqrt(ox * ox + oy * oy);
    const edge = Math.max(0, Math.min(1, 1 + (Math.min(Math.max(ax, ay), 0) + len - r) / band));
    let R, G, B;
    if (edge === 0) { const p = at(x, y); R = middle[p]; G = middle[p + 1]; B = middle[p + 2]; }
    else {
      const push = (1 - Math.sqrt(1 - edge * edge)) * bend, sx = Math.sign(x - w / 2), sy = Math.sign(y - h / 2);
      const nx = -push * sx * (len ? ox / len : ax > ay ? 1 : 0), ny = -push * sy * (len ? oy / len : ax > ay ? 0 : 1);
      const p = at(x + nx, y + ny), pr = at(x + nx * 0.9, y + ny * 0.9), pb = at(x + nx * 1.1, y + ny * 1.1), e = edge * edge, m = 1 - e; // a faint colour fringe
      const near = picture.slight;
      R = middle[p] * m + near[pr] * e; G = middle[p + 1] * m + near[p + 1] * e; B = middle[p + 2] * m + near[pb + 2] * e;
    }
    const m = R * 0.3 + G * 0.59 + B * 0.11, lift = (1 - m / 255) * 16;
    o[i] = ((m + (R - m) * sat) * dim + lift) * keep + tr;
    o[i + 1] = ((m + (G - m) * sat) * dim + lift) * keep + tg;
    o[i + 2] = ((m + (B - m) * sat) * dim + lift) * keep + tb;
    o[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  requestAnimationFrame(() => el.classList.add('seen'));
}

// ---------- tips ----------
// One line next to what it explains, twice at most, and never again once you've done the thing. It takes no clicks and goes by
// itself. The counts live in main.js, shared by every page.
let tips = {}, tipTimer = null;
const learned = (id) => { if ((tips[id] || 0) < 9) { tips[id] = 9; float.tell('learned', id); } hideTip(id); };
// `list` is [id, text] in order of importance: the first one still due is the one for this time.
function offerTip(list, after = 900) {
  hideTip();
  const next = list.find(([id]) => (tips[id] || 0) < 2);
  if (!next) return;
  tipTimer = setTimeout(() => {
    const el = $('#tip'), [id, text] = next;
    el.textContent = text;
    el.dataset.id = id;
    el.classList.add('on');
    tips[id] = (tips[id] || 0) + 1;
    float.tell('tip', id);
    tipTimer = setTimeout(() => hideTip(), 7000);
  }, after);
}
function hideTip(id) {
  const el = $('#tip');
  if (!el || (id && el.dataset.id !== id)) return;
  clearTimeout(tipTimer);
  el.classList.remove('on');
}

// ---------- small drawings ----------
const CHECKS = '<span class="ck"><svg viewBox="0 0 20 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6.8 5 10.2 13 1.6"/><path d="M8.6 9.7 9.1 10.2 17.8 1.6"/></svg></span>';
// One check: sent. Two: it reached them. Never blue: Beam doesn't know whether they read it.
const mark = (el, n) => { const c = $('.ck', el); if (c) c.className = `ck${n > 1 ? ' two' : n ? ' one' : ''}`; };
const line = (d, w = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const DRAW = {
  copy: line('<rect x="9" y="9" width="11.5" height="11.5" rx="3"/><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5"/>'), ok: line('<path d="m5 12.5 4.5 4.5L19 7.500"/>', 3),
  x: line('<path d="M5 5l14 14M19 5 5 19"/>', 3.4), pen: line('<path d="M4 20l1-4.200L16.300 4.500a2.100 2.100 0 0 1 3 3L8.200 19z"/>', 2.6), inbox: line('<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.6 5h12.8L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>', 2),
};
// Your phone, small: the same slab of glass as in the row.
let phoneCount = 0;
function phoneSmall() {
  const n = `ph${++phoneCount}`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${n}a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".78"/><stop offset=".5" stop-color="#bfe3e6" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity=".66"/></linearGradient>
    <linearGradient id="${n}b" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#5fb7bd"/><stop offset=".45" stop-color="#0f5866"/><stop offset="1" stop-color="#0a3944"/></linearGradient></defs>
    <rect x="26" y="3" width="48" height="94" rx="13" fill="url(#${n}a)" stroke="#fff" stroke-width="1.8"/><rect x="31" y="8" width="38" height="84" rx="8.5" fill="url(#${n}b)"/><path d="M31 44 57 8H39.500Q31 8 31 16.500z" fill="#fff" opacity=".2"/><rect x="43" y="12" width="14" height="4.600" rx="2.300" fill="#fff" opacity=".9"/></svg>`;
}
const faceOf = (who) => (who.key === 'beam' ? beamMark() : who.user ? marble(who.key) : phoneSmall());
const glowOf = (who) => (who.key === 'beam' ? '#ff9ed0' : who.user ? marbleColors(who.key)[1] : '#c3ecff');

const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const drawn = (b) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><rect width="100" height="100" fill="#fbfdfd"/>${b}</svg>`);
function slip(text) { // a scrap of paper with the first words
  const rows = [''];
  for (const w of String(text).trim().replace(/\s+/g, ' ').slice(0, 200).split(' ')) {
    const i = rows.length - 1;
    if (rows[i] && `${rows[i]} ${w}`.length > 13) rows.push(w.slice(0, 13)); else rows[i] = `${rows[i]} ${w}`.trim().slice(0, 13);
  }
  return drawn(rows.slice(0, 5).map((l, i) => `<text x="11" y="${24 + i * 17}" font-family="Segoe UI" font-weight="600" font-size="12.5" fill="#17323b">${xml(l)}</text>`).join(''));
}
// A file without a picture of its own: the icon Windows gives it, on a tile of glass. No drawn pages pretending to be the file.
const typeOf = (name) => ((/\.([a-z0-9]{1,4})$/i.exec(name || '') || [])[1] || '').toUpperCase();
function tile(name, icon) {
  const type = typeOf(name), inside = icon ? `<image href="${icon}" x="25" y="25" width="50" height="50"/>`
    : type ? `<text x="50" y="59" font-family="Segoe UI" font-weight="700" font-size="${type.length > 3 ? 23 : 28}" text-anchor="middle" fill="#fff">${xml(type)}</text>`
      : '<path d="M36 26h18l12 12v34a4 4 0 0 1-4 4H36a4 4 0 0 1-4-4V30a4 4 0 0 1 4-4zM54 26v12h12" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>';
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><defs><linearGradient id="a" x1="0" y1="0" x2=".4" y2="1"><stop stop-color="#4f8390"/><stop offset="1" stop-color="#1c4a56"/></linearGradient>
    <linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".4" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity=".65"/></linearGradient></defs>
    <rect width="100" height="100" fill="url(#a)"/><rect x="1.5" y="1.5" width="97" height="97" rx="27" fill="none" stroke="url(#b)" stroke-width="3"/>${inside}</svg>`);
}
const pictureOf = (item) => item.src || (item.kind === 'text' ? slip(item.name) : tile(item.name, item.icon));

// What was dropped or pasted, as something main.js can send.
async function carried(dt) {
  const paths = [];
  let blob = null, name = '';
  for (const f of dt.files) {
    const p = float.pathFor(f);
    name ||= f.name;
    if (p) paths.push(p); else blob ??= f; // e.g. an image dragged out of a web page
  }
  if (paths.length) return { send: { paths }, item: { kind: 'file', name } };
  if (blob) return { send: { blob: { name: blob.name || 'image', mime: blob.type || 'application/octet-stream', data: await blob.arrayBuffer() } }, item: { kind: 'file', name, src: blob.type.startsWith('image/') ? URL.createObjectURL(blob) : null } };
  const text = dt.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#')) || dt.getData('text/plain');
  return text?.trim() ? { send: { text }, item: { kind: 'text', name: text.trim() } } : null;
}
