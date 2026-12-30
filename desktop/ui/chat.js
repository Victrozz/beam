// A tiny conversation at the upper right. What people send you floats in as a bubble you can answer, copy or drag out,
// and it leaves by itself once you've had time to read it.
const say = $('#say'), input = $('#text'), mate = $('#mate');
const WIDE = 264, TOP = 44;
const REMEMBER = 5 * 60 * 1000; // an answer that comes soon after shows up under what you were talking about
const LATE_FOR = 5 * 60 * 1000; // how long the marble of someone you missed waits at the edge
let chat = null, people = [];
const recent = new Map(); // key → { list, at }: the last thing said with each person
const results = new Map(); // what became of each thing you sent, by id
let missed = []; // [{ t, list }], the latest last

const W = () => innerWidth, right = () => W() - 34, left = () => right() - WIDE;
// Long enough to read it, plus a moment: four words stay 5.5 s, a photo 6.5, never more than 9.
const reading = (m) => (m.more ? 14 : m.src && m.kind === 'file' ? 6.5 : Math.min(9, 4.2 + 0.32 * m.name.split(/\s+/).length));
const stay = (s) => { if (chat) { chat.life = chat.full = s; wake(); } };
const seen = () => { if (!chat?.unread) return; chat.unread = false; float.tell('seen', said().filter((b) => !b.m.me).map((b) => b.m.id)); };

function talk(who, first = [], old = []) {
  end(true);
  chat = { t: who, list: [], x: spring(W() + 160), sy: spring(TOP + 26), so: spring(0), mx: spring(W() + 60), my: spring(TOP + 36), ms: spring(0.4), life: 6, full: 6, age: 0, pin: !first.length, unread: false, bottom: TOP };
  mate.innerHTML = faceOf(who);
  mate.style.visibility = 'visible';
  say.style.visibility = who.gone ? 'hidden' : 'visible';
  say.style.setProperty('--glow', glowOf(who));
  input.value = '';
  say.classList.remove('full');
  input.placeholder = who.user ? t(first.length ? 'Reply to {name}' : 'Message {name}', { name: who.label }) : t('Text for your phone');
  label();
  for (const m of old) push(m, true);
  for (const m of first) push(m);
  late();
  stack();
  paint();
}

function push(m, old = false) {
  const c = chat, dots = !m.me && !old && stopDots(true), pic = m.kind === 'file' && m.src && isPhoto(m.name), doc = m.kind === 'file' && !pic;
  const e = node('div', `bub ${m.me ? 'me' : 'in'}${pic ? ' pic rim' : m.me ? '' : ' glass rim'}${doc ? ' doc' : ''}`,
    `${pic || doc ? '<img alt="">' : ''}${pic ? '' : '<p></p>'}${m.more ? '<button class="more" type="button"></button>' : ''}${m.me ? CHECKS : `<button class="act" type="button" title="${t('Copy')}" aria-label="${t('Copy')}">${DRAW.copy}</button>`}`);
  if (pic || doc) { $('img', e).src = pictureOf(m); $('img', e).alt = m.name; }
  if (!pic) $('p', e).textContent = m.name;
  if (m.me && !pic && !doc) $('p', e).append($('.ck', e));
  document.body.append(e);
  const b = { m, e, w: e.offsetWidth, h: e.offsetHeight, x: spring(m.me ? right() - 132 : W() + 120), y: spring(c.sy.v), s: spring(m.me ? 0.75 : 0.3), q: spring(0), o: spring(0.2), calm: 0, ph: c.list.length * 1.9 };
  b.q.d = m.me ? 5 : -4;
  if (dots) Object.assign(b, { x: spring(dots.x.v), y: spring(dots.y.v), s: spring(0.7) }); // the dots turn into what they were writing
  if (c.list.at(-1)?.m.dots) c.list.splice(-1, 0, b); else c.list.push(b);
  while (said().length > 3) pop(c.list.shift());
  if (m.me) checks(b);
  else if (m.more) news(b);
  else {
    e.title = t(m.kind === 'text' ? 'Click to reply' : 'Double-click to open · drag it anywhere');
    $('.act', e).onclick = async (ev) => {
      ev.stopPropagation();
      await float.item(m.id, 'copy');
      const a = $('.act', e);
      a.innerHTML = DRAW.ok;
      a.classList.add('done');
      seen();
      if (chat === c) { c.pin = false; c.go = true; stay(2.2); }
      setTimeout(() => { a.innerHTML = DRAW.copy; a.classList.remove('done'); }, 1400);
    };
    e.onclick = () => { if (chat !== c) return; learned('keep'); c.pin = true; seen(); input.focus(); wake(); };
    e.ondblclick = () => { learned('open'); float.item(m.id, 'open'); };
    e.draggable = true;
    e.ondragstart = (ev) => {
      learned('open');
      if (m.kind === 'text') { ev.dataTransfer.setData('text/plain', m.name); ev.dataTransfer.effectAllowed = 'copy'; }
      else { ev.preventDefault(); float.tell('drag', m.id); }
      b.taken = true;
      e.style.opacity = 0.3;
      seen();
    };
    if (!old) { c.unread = true; $('#live').textContent = `${c.t.label}: ${m.name}`; stay(reading(m)); if (!input.value) offerTip([m.kind === 'text' ? ['keep', t('Hover to hold it, click to answer')] : ['open', t('Double-click to open it, or drag it anywhere')]]); }
  }
  remember();
  stack();
  requestAnimationFrame(paint); // everything has moved: each piece shows what's behind its new place
  return b;
}
// They're writing. The conversation waits for it, and the dots go if nothing comes.
function startDots() {
  const c = chat;
  clearTimeout(c.quiet);
  c.quiet = setTimeout(() => { if (chat !== c) return; const d = stopDots(); if (d) { pop(d); stay(4); stack(); } }, 4500);
  if (c.list.some((b) => b.m.dots)) return;
  const e = node('div', 'bub in glass rim dots', '<p><i></i><i></i><i></i></p>');
  document.body.append(e);
  c.list.push({ m: { dots: true }, e, w: e.offsetWidth, h: e.offsetHeight, x: spring(left() - 20), y: spring(c.sy.v), s: spring(0.3), q: spring(0), o: spring(0.2), calm: 0, ph: 2 });
  stack();
  requestAnimationFrame(paint);
}
// Takes the dots out of the conversation and hands them over: whoever asks puts something in their place, or pops them.
function stopDots(replaced = false) {
  const c = chat, i = c.list.findIndex((b) => b.m.dots);
  if (i < 0) return null;
  const [d] = c.list.splice(i, 1);
  clearTimeout(c.quiet);
  if (replaced) d.e.remove();
  return d;
}
// Beam telling you what's new: one bubble like any other, that leaves by itself. Its corner button closes it.
function news({ e, m }) {
  const c = chat, x = $('.act', e);
  x.innerHTML = DRAW.x;
  x.title = t('Close');
  x.setAttribute('aria-label', t('Close'));
  x.onclick = (ev) => { ev.stopPropagation(); c.unread = false; end(); };
  $('.more', e).textContent = m.more;
  e.onclick = () => { c.unread = false; end(); float.tell('news'); };
  c.unread = true;
  stay(reading(m));
}
const isPhoto = (name) => /\.(png|jpe?g|gif|webp|bmp|heic|mp4|mov)$/i.test(name || '');
const said = () => chat.list.filter((b) => !b.m.dots);
const remember = () => chat.t.key !== 'beam' && recent.set(chat.t.key, { list: said().slice(-2).map((b) => b.m), at: Date.now() });

function stack() {
  const c = chat;
  if (!c) return;
  const R = right(), L = left();
  let y = TOP, theirs = null;
  c.list.forEach((b, i) => {
    const age = c.list.length - 1 - i, k = age > 1 ? 0.9 : 1;
    b.s.t = k;
    b.o.t = age > 1 ? 0.75 : 1;
    b.x.t = b.m.me ? R - b.w * k / 2 : L + b.w * k / 2 + (b.e.classList.contains('pic') ? 50 : 0);
    b.y.t = y + b.h * k / 2;
    y += b.h * k + 9;
    if (!b.m.me) theirs = b;
  });
  c.sy.t = y + 26;
  c.so.t = 1;
  c.bottom = y + 50;
  c.x.t = L + WIDE / 2;
  c.mx.t = theirs ? L - 14 : L - 32;
  c.my.t = theirs ? theirs.y.t + theirs.h / 2 - 8 : y + 26;
  if (theirs?.e.classList.contains('pic')) { c.mx.t = theirs.x.t - theirs.w / 2 + 14; c.my.t = theirs.y.t + theirs.h / 2 - 24; }
  c.ms.t = 1;
  $('#tip').style.transform = `translate(${c.x.t}px,${c.t.gone ? y : y + 58}px) translateX(-50%)`;
  float.tell('region', { left: L - 46, top: TOP - 12, bottom: c.bottom });
  wake();
}
function paint() {
  if (!chat) return;
  for (const b of chat.list) if (b.e.classList.contains('glass')) paintGlass(b.e, b.x.t - b.w / 2, b.y.t - b.h / 2);
  paintGlass(say, chat.x.t - WIDE / 2, chat.sy.t - 24);
}

// ---------- answering ----------
function checks(b) {
  const r = results.get(b.m.id);
  if (!r?.done) return;
  if (r.ok) { mark(b.e, 1); if (r.reached) setTimeout(() => { mark(b.e, 2); b.q.d += 1.2; wake(); }, b.m.settled ? 0 : 320); }
  else if (!$('.failed', b.e)) { b.e.insertAdjacentHTML('beforeend', `<span class="failed">${t('Couldn\'t send')}</span>`); b.h = b.e.offsetHeight; b.w = b.e.offsetWidth; stack(); stay(9); }
  b.m.settled = true;
}
// Your bubble shows up at once; its check comes when the server has it.
async function answer(m, asked) {
  const c = chat, b = push({ ...m, me: true });
  c.pin = false;
  seen();
  stay(6);
  const [e] = (await asked) || [];
  if (!e) return;
  b.m.id = e.id;
  if (!results.get(e.id)?.done) results.set(e.id, e);
  checks(b);
}
const label = () => $('#shut').setAttribute('aria-label', t(input.value.trim() ? 'Send' : 'Close'));
say.onsubmit = (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !chat) return;
  input.value = '';
  say.classList.remove('full');
  label();
  if (chat.t.user) input.placeholder = t('Reply to {name}', { name: chat.t.label });
  answer({ kind: 'text', name: text }, float.ask('drop', { key: chat.t.key, text }));
};
// What was already being typed before this window was ready; ending in a new line, it's finished.
function fill(text) {
  if (!chat) return;
  input.value = text.replace(/\n$/, '');
  input.oninput();
  if (text.endsWith('\n')) say.requestSubmit();
}
$('#shut').onclick = () => { if (input.value.trim()) say.requestSubmit(); else { seen(); end(); } };
input.onpointerdown = () => { if (chat) { learned('keep'); chat.pin = true; seen(); wake(); } };
input.oninput = () => { const full = !!input.value.trim(); say.classList.toggle('full', full); label(); if (chat) { seen(); chat.pin = full; if (full) float.tell('writing', chat.t.key); else stay(6); } };
addEventListener('keydown', (e) => { if (e.key === 'Escape') { seen(); end(); } });
// Something pasted or dropped goes as it is, with its picture if it has one.
async function sendCarried(dt) {
  const key = chat.t.key, c = await carried(dt);
  if (c?.send.paths) Object.assign(c.item, await float.ask('preview', { path: c.send.paths[0] }));
  if (c && chat?.t.key === key) answer(c.item, float.ask('drop', { key, ...c.send }));
}
// A copied picture or file; text goes into the box like anywhere.
input.onpaste = (e) => {
  if (!e.clipboardData.files.length || !chat) return;
  e.preventDefault();
  sendCarried(e.clipboardData);
};
// Dropping something on the conversation sends it to that person.
addEventListener('dragenter', (e) => e.preventDefault());
addEventListener('dragover', (e) => { e.preventDefault(); const on = !!chat && !chat.t.gone && !chat.list.some((b) => b.taken); say.classList.toggle('hot', on); e.dataTransfer.dropEffect = on ? 'copy' : 'none'; });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) say.classList.remove('hot'); });
addEventListener('drop', (e) => {
  e.preventDefault();
  say.classList.remove('hot');
  if (!chat || chat.t.gone || chat.list.some((b) => b.taken)) return;
  sendCarried(e.dataTransfer);
});

// ---------- leaving ----------
function pop(b) {
  const e = b.e;
  e.style.pointerEvents = 'none';
  if (still) return e.remove();
  e.animate([{ opacity: e.style.opacity || 1, scale: 1 }, { opacity: 0, scale: 1.22 }], { duration: 170, easing: 'ease-out', fill: 'forwards' }).onfinish = () => e.remove();
  splash(b);
}
function splash(b) {
  if (still || light) return;
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + b.ph, ex = Math.cos(a), ey = Math.sin(a), x = b.x.v + ex * b.w * 0.46, y = b.y.v + ey * b.h * 0.46, d = node('i', 'drop');
    document.body.append(d);
    d.animate([{ transform: `translate(${x}px,${y}px) scale(1)`, opacity: 0.95 }, { transform: `translate(${x + ex * 24}px,${y + ey * 20 + 14}px) scale(.2)`, opacity: 0 }],
      { duration: 360 + i % 3 * 70, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => d.remove();
  }
}
function end(quick = false) {
  const c = chat;
  if (!c) return;
  hideTip();
  remember();
  chat = null;
  clearTimeout(c.quiet);
  if (c.unread) miss(c.t, c.list.filter((b) => !b.m.me && !b.m.dots).map((b) => b.m));
  c.list.forEach((b, i) => setTimeout(() => pop(b), quick ? 0 : i * 80));
  mate.style.visibility = say.style.visibility = 'hidden';
  if (document.activeElement === input) input.blur();
  if (!quick) late();
}
// Nothing left to show: the window goes too.
let going = null;
function maybeGo() { clearTimeout(going); if (!chat && !wait.m) going = setTimeout(() => { if (!chat && !wait.m) float.tell('closed'); }, 700); }

// ---------- someone you missed ----------
const wait = { x: spring(9999), y: spring(0), home: 0, m: null, hover: false, held: false, age: 0, calm: 0, next: null };
function miss(who, list) {
  const before = missed.find((m) => m.t.key === who.key), m = { t: who, list: [...(before?.list || []), ...list].slice(-3) };
  missed = [...missed.filter((x) => x !== before), m];
  setTimeout(() => forget(m), LATE_FOR); // it leaves in the end; the message is still in Beam's list
}
function late() {
  const m = missed.at(-1) || null;
  // Under the conversation while there is one, so the two never touch.
  const low = chat ? chat.bottom + 60 : 0;
  wait.home = clamp(Math.max(wait.home || TOP + 40, low), TOP + 34, innerHeight - 50);
  if (m && m !== wait.m) {
    $('#lateOpen').innerHTML = faceOf(m.t);
    $('#lateOpen').setAttribute('aria-label', t('Open what {name} sent you', { name: m.t.label }));
    $('#lateShut').setAttribute('aria-label', t('Close'));
    wait.x.v = W() + 60;
    wait.x.d = 0;
    wait.y.v = wait.home;
    wait.age = 0;
  }
  const came = m && m !== wait.m && !chat;
  wait.m = m;
  rest();
  maybeGo();
  if (came) {
    $('#tip').style.transform = `translate(${W() - 58}px,${wait.home - 14}px) translateX(-100%)`;
    offerTip([['late', t('{name} wrote. Click it, or throw it off the screen', { name: m.t.label })]], 1200);
  }
}
function rest() {
  if (!wait.held) { wait.x.t = wait.m ? (wait.hover ? W() - 38 : W() - 6) : W() + 60; wait.y.t = wait.home; }
  wake();
}
function forget(m) {
  if (!missed.includes(m)) return;
  missed = missed.filter((x) => x !== m);
  if (m !== wait.m) return;
  wait.m = null;
  wait.hover = false;
  rest();
  setTimeout(late, 450);
}
const dismiss = (m) => learned('late') || float.tell('seen', m.list.map((x) => x.id));
{
  const el = $('#late'), b = $('#lateOpen');
  let from = null, moved = false, out = false;
  el.onpointerenter = () => { wait.hover = true; rest(); };
  el.onpointerleave = () => { wait.hover = false; rest(); };
  b.onpointerdown = (e) => { from = { px: e.clientX, py: e.clientY, x: wait.x.v, y: wait.y.v }; moved = false; b.setPointerCapture(e.pointerId); };
  b.onpointermove = (e) => {
    if (!from) return;
    const dx = e.clientX - from.px, dy = e.clientY - from.py;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = wait.held = true;
    wait.x.t = from.x + dx;
    wait.y.t = from.y + dy;
    out = dx > 10 && wait.x.t > W() - 10; // the mouse stops at the edge of the screen, so nearly there is enough
    el.classList.toggle('out', out);
    wake();
  };
  const up = () => {
    if (!from) return;
    from = null;
    el.classList.remove('out');
    if (!moved) return;
    wait.held = false;
    const m = wait.m;
    if (m && (out || wait.x.d > 700)) {
      missed = missed.filter((x) => x !== m);
      dismiss(m);
      wait.m = null;
      wait.hover = false;
      wait.x.d = Math.max(wait.x.d, 500);
      rest();
      setTimeout(late, 600);
    } else { wait.home = wait.y.t; late(); }
    out = false;
  };
  b.onpointerup = up;
  b.onpointercancel = () => { out = false; wait.x.d = 0; up(); };
  b.onclick = () => {
    if (moved) { moved = false; return; }
    const m = wait.m;
    if (!m) return;
    missed = missed.filter((x) => x !== m);
    wait.hover = false;
    dismiss(m);
    talk(m.t, m.list);
    chat.unread = false;
  };
  $('#lateShut').onclick = () => {
    const m = wait.m;
    if (!m) return;
    splash({ x: { v: wait.x.v }, y: { v: wait.y.v }, w: 58, h: 58, ph: 0 });
    wait.x.v = W() + 60;
    dismiss(m);
    forget(m);
  };
}

// ---------- the mouse goes through everything that isn't a bubble ----------
let over = null, buttons = 0;
const hit = (on) => { if (on !== over) { over = on; float.tell('hit', on); } };
addEventListener('mousemove', (e) => { buttons = e.buttons; if (!buttons) hit(!!e.target.closest?.('.bub, #say, #late')); });
document.documentElement.addEventListener('mouseleave', () => { if (!buttons) hit(false); });
addEventListener('mouseup', () => { buttons = 0; });

// ---------- from main.js ----------
float.on((type, m) => {
  if (type === 'state') { useState(m); people = m.targets; }
  else if (type === 'picture') { usePicture(m); paint(); }
  else if (type === 'arrive') {
    clearTimeout(going);
    if (chat?.t.key === m.who.key) return push(m.item) && undefined;
    // In the middle of writing to someone else: this one waits at the edge.
    if (chat && (chat.pin || input.value.trim())) { miss(m.who, [m.item]); return late(); }
    const r = recent.get(m.who.key), waiting = missed.find((x) => x.t.key === m.who.key);
    missed = missed.filter((x) => x !== waiting);
    talk(m.who, [...(waiting?.list || []), m.item], !waiting && r && Date.now() - r.at < REMEMBER ? r.list.filter((x) => x.id !== m.item.id) : []);
  } else if (type === 'compose') {
    clearTimeout(going);
    const r = recent.get(m.who.key);
    talk(m.who, [], r && Date.now() - r.at < REMEMBER ? r.list : []);
    input.focus();
    if (m.text) fill(m.text);
  } else if (type === 'text') {
    fill(m);
  } else if (type === 'typing') {
    if (chat?.t.key === m.key) startDots();
  } else if (type === 'sent') {
    results.set(m.id, m);
    if (results.size > 200) results.delete(results.keys().next().value);
    if (chat) for (const b of chat.list) if (b.m.me && b.m.id === m.id) checks(b);
  } else if (type === 'drag-end') {
    say.classList.remove('hot');
    const b = chat?.list.find((x) => x.taken);
    if (b) { b.taken = false; b.e.style.opacity = ''; chat.pin = false; stay(2.5); }
  }
});

// ---------- drawing ----------
function frame(real) {
  const dt = Math.min(0.034, real) / 2, c = chat;
  for (let i = 0; i < 2; i++) {
    const [k, d] = wait.held ? [900, 50] : [200, 18];
    step(wait.x, dt, k, d); step(wait.y, dt, k, d);
    if (!c) continue;
    for (const s of ['x', 'sy', 'so', 'mx', 'my', 'ms']) step(c[s], dt, 170, 20);
    for (const b of c.list) { step(b.x, dt, 150, 18); step(b.y, dt, 150, 18); step(b.s, dt, 190, 16); step(b.q, dt, 190, 8); step(b.o, dt, 200, 28); }
  }
  const l = $('#late');
  // The marble floats for half a minute and then only now and then: enough to be noticed, next to nothing for the laptop.
  if (wait.m) wait.age += real;
  const floats = wait.m && !still && !light && !wait.hover && !wait.held && (wait.age < 30 || wait.age % 20 < 3.927);
  wait.calm += ((floats ? 1 : 0) - wait.calm) * Math.min(1, dt * 8);
  l.style.transform = `translate(${wait.x.v - 29}px,${wait.y.v - 29 + Math.sin(wait.age * 1.6) * 6 * wait.calm}px) rotate(${Math.sin(wait.age * 1.6) * 5 * wait.calm}deg)`;
  l.style.visibility = !wait.m && wait.x.v > W() + 40 ? 'hidden' : 'visible';
  let busy = wait.held || moving(wait.x) || moving(wait.y);
  if (!c) {
    if (busy || (!floats && wait.calm > 0.01)) return FAST;
    if (floats) return CALM;
    if (wait.m && !wait.hover && !still && !light) { clearTimeout(wait.next); const s = 20 - (wait.age % 20); wait.next = setTimeout(() => { if (wait.m) { wait.age += s; wake(); } }, s * 1000); }
    return false;
  }

  // By the clock and not by the frames: with light graphics there may be none for a while.
  const passed = Math.min(1, (performance.now() - (c.last ?? performance.now())) / 1000);
  c.last = performance.now();
  c.age += real;
  const hover = c.list.some((b) => b.e.matches(':hover')) || say.matches(':hover');
  // Hovering holds it; it goes 3 s after you leave. Clicking or writing keeps it until you're done.
  if (hover) { c.near = (c.near || 0) + passed; if (c.near > 0.35) seen(); if (!c.go) c.life = c.full = 3; } else { c.near = 0; c.go = false; }
  if (!(hover && !c.go) && !c.pin && !c.list.some((b) => b.taken || b.m.dots)) c.life -= passed;
  const ring = `${Math.round(c.pin ? 100 : 100 * clamp(c.life / c.full))} 100`;
  if (ring !== c.ring) { c.ring = ring; $('#ring').setAttribute('stroke-dasharray', ring); }
  const calm = still || light ? 0 : document.activeElement === input ? 0.35 : 1;
  let settled = true;
  for (const b of c.list) {
    b.calm += ((b.e.matches(':hover') ? 0.15 : 1) * calm - b.calm) * Math.min(1, dt * 10);
    const bx = Math.sin(c.age * 0.8 + b.ph) * 2.5 * b.calm, by = Math.sin(c.age * 1.5 + b.ph) * 4 * b.calm, j = Math.sin(c.age * 2.2 + b.ph) * 0.008 * b.calm;
    b.e.style.transform = `translate(${b.x.v - b.w / 2 + bx}px,${b.y.v - b.h / 2 + by}px) scale(${b.s.v * (1 + b.q.v + j)},${b.s.v * (1 - b.q.v - j)})`;
    if (!b.taken) b.e.style.opacity = clamp(b.o.v);
    if ([b.x, b.y, b.s, b.q, b.o].some(moving)) settled = false;
  }
  say.style.transform = `translate(${c.x.v - WIDE / 2}px,${c.sy.v - 24 + Math.sin(c.age * 1.5 - 1) * 2.5 * calm}px)`;
  say.style.opacity = clamp(c.so.v);
  mate.style.transform = `translate(${c.mx.v - 23}px,${c.my.v - 23 + Math.sin(c.age * 1.5 + 0.6) * 3.5 * calm}px) scale(${c.ms.v}) rotate(${Math.sin(c.age * 1.1) * 3 * calm}deg)`;
  if (['x', 'sy', 'so', 'mx', 'my', 'ms'].some((s) => moving(c[s]))) settled = false;
  if (c.life <= 0) { end(); return FAST; }
  if (busy || !settled) return FAST;
  if (calm) return CALM;
  // Standing still (light graphics): only the clock goes on, a few times a second.
  clearTimeout(c.clock);
  c.clock = setTimeout(wake, 200);
  return false;
}
