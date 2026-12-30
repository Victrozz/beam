// What pops out of the top edge: your phone and a marble for each friend. They peek in while you drag something, spring
// out when you come close, and the shortcut brings them down already holding what you copied.
const OFF = 0, PEEK = 1, OUT = 2;
const SIZE = { person: [84, 84], phone: [62, 122] };
const MOST = 7; // people in the row; the rest are in the Beam window
let all = [], shown = [], stateKey = '';
let mood = OFF, lit = null, hold = null, last = null, only = null, near = false, sending = 0, unread = 0;
let half = 200, big = 1, closing = null, leaving = null, fly = null;
const pull = { y: spring(-40), o: spring(0) }; // the handle that brings the whole app down
const held = { x: spring(innerWidth / 2), y: spring(-70), s: spring(0.5) };
const results = new Map(); // what became of each thing sent, by id

// ---------- who's there ----------
function build(s) {
  useState(s);
  unread = s.unread;
  last = s.target;
  const key = JSON.stringify([s.targets.map((x) => [x.key, x.label]), s.lang]);
  if (key !== stateKey) {
    stateKey = key;
    for (const p of all) p.el.remove();
    const phone = s.targets.filter((x) => !x.user), people = s.targets.filter((x) => x.user);
    // With a lot of friends, the ones you send things to most recently.
    const recent = [...people].sort((a, b) => (b.used || 0) - (a.used || 0)).slice(0, MOST);
    all = [...phone, ...people.filter((x) => recent.includes(x))].map(make);
  }
  $('#pullMark').innerHTML ||= beamMark();
  $('#pullText').textContent = unread ? t(unread > 1 ? '{n} new things' : '1 new thing', { n: unread }) : t(all.length < s.targets.length ? 'Everyone else' : 'Open Beam');
  choose();
}
function make(x) {
  const kind = x.kind || (x.user ? 'person' : 'phone'), [w, h] = SIZE[kind];
  const el = node('button', `to ${kind}`, (kind === 'person' ? marble(x.key, true) : '<span class="slab glass rim"><span class="screen"><img alt=""></span><i></i></span>') + `<span class="name"><kbd></kbd><span class="who"></span>${CHECKS}</span><span class="pen" title="${t('Write a message')}">${DRAW.pen}</span>`);
  el.style.cssText = `width:${w}px;height:${h}px;--glow:${kind === 'person' ? glowOf(x) : '#c3ecff'}`;
  const p = { ...x, kind, w, h, el, x: spring(innerWidth / 2), y: spring(-h), s: spring(0.6), r: spring(0), cx: 0, cy: 0, wait: 0, ids: [] };
  p.name = kind === 'phone' ? t('Phone') : x.label;
  $('.who', el).textContent = p.name;
  el.setAttribute('aria-label', t('Send to {to}', { to: x.label }));
  el.tabIndex = -1;
  el.onclick = () => pick(p);
  $('.pen', el).onclick = (e) => { e.stopPropagation(); learned('pen'); writeTo(p); };
  el.oncontextmenu = (e) => { e.preventDefault(); learned('pen'); writeTo(p); };
  document.body.insertBefore(el, $('#held'));
  return p;
}
// Pointing at someone lights them. Only a mouse that moves points: one that's just lying there, with a marble arriving
// under it, mustn't take over from the arrow keys.
let mouse = null;
addEventListener('pointermove', (e) => {
  const moved = mouse && (mouse.x !== e.screenX || mouse.y !== e.screenY);
  mouse = { x: e.screenX, y: e.screenY };
  if (!moved || mood !== OUT || near || sending) return;
  const p = shown.find((x) => x.el.contains(e.target)) || (hold ? lit : null);
  if (p !== lit) { lit = p; arrange(); }
});
document.documentElement.addEventListener('pointerleave', () => { mouse = null; if (mood === OUT && !near && !sending && !hold && lit) { lit = null; arrange(); } });

// Which ones come out now: everyone, or just the one something is going to.
function choose() {
  shown = all.filter((p) => !only || p.key === only);
  for (const p of all) if (!shown.includes(p)) p.el.style.visibility = 'hidden';
  arrange();
}

// ---------- where they are ----------
function arrange() {
  const gap = 30, row = shown.reduce((a, p) => a + p.w, 0) + gap * (shown.length - 1), W = innerWidth;
  big = Math.min(1, (W - 40) / row);
  half = row * big / 2;
  float.tell('half', half);
  const top = hold ? 146 : 92, at = shown.indexOf(lit);
  let x = W / 2 - half;
  shown.forEach((p, i) => {
    const c = x + p.w * big / 2, u = shown.length > 1 ? (c - W / 2) / half : 0, on = p === lit, m = i - (shown.length - 1) / 2;
    x += (p.w + gap) * big;
    p.cx = c;
    p.cy = top + (1 - u * u) * 30 * big;
    if (mood === OUT) {
      p.x.t = c + (at >= 0 && !on ? Math.sign(i - at) * (Math.abs(i - at) < 2 ? 11 : 5) : 0);
      p.y.t = p.cy + (on ? 6 : 0);
      p.s.t = big * (on ? 1.17 : at >= 0 ? 0.94 : 1);
      p.r.t = on ? 0 : -u * 7;
    } else {
      p.x.t = W / 2 + m * 40 * Math.max(0.7, big);
      p.y.t = mood === PEEK ? -p.h * 0.36 + 19 - Math.abs(m) * 2.5 : -p.h * 0.9;
      p.s.t = 0.72;
      p.r.t = -m * 5;
    }
    p.el.classList.toggle('lit', on);
    if (on && hold) show(p, hold);
    $('kbd', p.el).textContent = i + 1;
  });
  // Only when you called the row yourself: while you drag something it would be one more place to miss.
  const on = mood === OUT && !near && !only && !sending;
  pull.y.t = on ? top + 162 * Math.max(0.8, big) : top + 90;
  pull.o.t = on ? 1 : 0;
  $('#pull').style.pointerEvents = on ? '' : 'none';
  $('#pull').tabIndex = on ? 0 : -1;
  // Under the handle; while you're dragging, under the ones peeking in.
  const tip = $('#tip'), low = mood === OUT ? pull.y.t + 26 : 40;
  tip.style.transform = `translate(${W / 2}px,${low}px) translateX(-50%)`;
  held.x.t = W / 2;
  held.y.t = hold ? 54 : -70;
  held.s.t = hold ? 1 : 0.5;
  wake();
}
// Only a real picture goes inside a phone or a marble. Words can't be read there, and a file's icon says nothing new: what it is
// is already in your hand.
const show = (p, item) => {
  const i = $('.screen img', p.el);
  if (i) { i.hidden = !item.src; if (item.src) i.src = item.src; }
  $('.shot', p.el)?.setAttribute('href', item.src || '');
};
function pose(m) {
  clearTimeout(closing);
  clearTimeout(leaving);
  if (m !== mood) {
    mood = m;
    choose();
    const mid = (shown.length - 1) / 2;
    shown.forEach((p, i) => {
      p.wait = still || m !== OUT ? 0 : Math.abs(i - mid) * 0.045; // from the middle outwards, one after another
      if (m === OUT) p.s.d += 1.5;
      p.el.tabIndex = m === OUT ? 0 : -1;
      p.el.classList.toggle('out', m === OUT);
    });
  }
  if (m !== OUT) lit = hold = null;
  if (m === OFF) near = false; // peeking is still part of the drag that brought them
  document.body.classList.toggle('hold', !!hold);
  document.body.classList.toggle('called', m === OUT && !near);
  arrange();
  if (m !== mood || m === OFF) hideTip();
  if (m === OFF) leaving = setTimeout(() => { only = null; float.tell('closed'); }, still ? 0 : 420);
}
const closeSoon = (ms) => { clearTimeout(closing); closing = setTimeout(() => pose(OFF), ms); };
// Where each glass piece ends up, so it shows what will be behind it.
const paint = () => {
  for (const p of all) { const s = $('.slab', p.el); if (s) paintGlass(s, p.cx - p.w / 2, p.cy - p.h / 2, true); }
  const b = $('#pull');
  paintGlass(b, innerWidth / 2 - b.offsetWidth / 2, pull.y.t - b.offsetHeight / 2);
};
const openApp = () => { if (mood === OUT && !near && !sending) { learned('pull'); float.tell('panel'); } };
// What this moment is about: sending what you copied, or finding out you can also write.
function explain() {
  if (mood === PEEK) return offerTip([['drop', t('Drop it up here to send it')]], 350);
  if (near || only) return;
  offerTip([
    ...(hold ? [['send', t('Click who gets it, or press their number')]] : []),
    ['pen', t(hold ? 'To write instead, point at someone and click the pencil, or right-click them' : 'Click someone to write to them')],
    ['type', t('You can also just start typing: it goes to whoever is lit')],
    ['pull', t('Pull this down for everything you\'ve sent and received')],
  ]);
}

// ---------- sending ----------
function pick(p) {
  if (sending) return;
  if (!hold) return writeTo(p);
  const item = hold;
  hold = null;
  learned('send');
  document.body.classList.remove('hold');
  $('#held').style.visibility = 'hidden';
  held.y.v = held.y.t = -70;
  deliver(p, item, { x: innerWidth / 2, y: 54 }, float.ask('give', { key: p.key }));
}
// Opens the conversation to write to them. What you copied stays copied, it just isn't sent.
function writeTo(p, text = '') {
  if (sending || near) return;
  last = p.key;
  float.tell('compose', { key: p.key, text });
  pose(OFF);
}
// Just start typing and it's a message for whoever is lit, or whoever you wrote to last. A real text box catches it, so
// accents work; what you type while the conversation is still opening follows it there.
const caught = $('#catch');
let typing = false;
caught.oninput = () => {
  if (typing) return float.tell('text', caught.value);
  if (mood !== OUT || near || sending || !caught.value.trim()) { caught.value = ''; return; }
  typing = true;
  learned('type');
  writeTo(lit || shown.find((p) => p.key === last) || shown[0], caught.value);
};
async function deliver(p, item, from, asked) {
  sending++;
  clearTimeout(closing);
  lit = p;
  last = p.key;
  arrange();
  show(p, item);
  fly = { g: node('div', 'flying', '<img alt="">'), p, x: spring(from.x), y: spring(from.y), s: spring(1) };
  $('img', fly.g).src = pictureOf(item);
  document.body.append(fly.g);
  wake();
  setTimeout(() => { fly?.g.remove(); fly = null; p.el.classList.add('got'); p.s.d += 5; wake(); }, still ? 0 : 230);
  const entries = await asked;
  if (!entries?.length) return done(p, 300);
  follow(p, entries);
}
function follow(p, entries) {
  for (const e of entries) if (!results.get(e.id)?.done) results.set(e.id, e);
  p.ids = entries.map((e) => e.id);
  p.giveUp = setTimeout(() => done(p, 0), 6000); // a big file goes on in the background; Beam's list says how it went
  settle(p);
}
function settle(p) {
  const r = p.ids.map((id) => results.get(id));
  if (!r.length || !r.every((x) => x?.done)) return;
  clearTimeout(p.giveUp);
  p.ids = [];
  if (r.every((x) => x.ok)) {
    mark(p.el, 1);
    const reached = r.every((x) => x.reached);
    if (reached) setTimeout(() => { mark(p.el, 2); p.s.d += 2.5; wake(); }, 380);
    $('#live').textContent = t(reached ? 'Delivered to {to}' : 'Sent. It hasn\'t reached {to} yet', { to: p.label });
    done(p, 1700);
  } else {
    p.el.classList.add('bad');
    $('.who', p.el).textContent = $('#live').textContent = t('Couldn\'t send');
    done(p, 3200);
  }
}
function done(p, ms) {
  setTimeout(() => {
    sending = Math.max(0, sending - 1);
    if (!sending) pose(OFF);
    setTimeout(() => { p.el.classList.remove('got', 'bad'); $('.who', p.el).textContent = p.name; mark(p.el, 0); }, 400);
  }, ms);
}

// ---------- dragging over them ----------
function aim(x, y) {
  let best = null, d = 1e9;
  if (mood === OUT) for (const p of shown) { const e = Math.hypot(x - p.cx, (y - p.cy) * 0.8) - (p === lit ? 12 : 0); if (e < d) { d = e; best = p; } }
  const now = d < 78 ? best : null;
  if (now !== lit) { lit = now; arrange(); }
}
addEventListener('dragenter', (e) => e.preventDefault());
addEventListener('dragover', (e) => { e.preventDefault(); if (!sending) aim(e.clientX, e.clientY); e.dataTransfer.dropEffect = lit ? 'copy' : 'none'; });
addEventListener('drop', async (e) => {
  e.preventDefault();
  if (sending) return;
  aim(e.clientX, e.clientY);
  const p = lit, from = { x: e.clientX, y: e.clientY };
  if (!p) return pose(OFF);
  learned('drop');
  sending++; // until deliver() takes over: the drag is ending and the row mustn't leave
  const c = await carried(e.dataTransfer);
  sending--;
  if (!c) return pose(OFF);
  if (c.send.paths) Object.assign(c.item, await float.ask('preview', { path: c.send.paths[0] }));
  deliver(p, c.item, from, float.ask('drop', { key: p.key, ...c.send }));
});

// ---------- keyboard ----------
addEventListener('keydown', (e) => {
  if (typing) { if (e.key === 'Enter') { e.preventDefault(); float.tell('text', `${caught.value}\n`); } return; }
  if (e.key === 'Escape') return pose(OFF);
  if (mood !== OUT || sending) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); return openApp(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'v') { e.preventDefault(); return float.tell('hold'); }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const n = +e.key, d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (n >= 1 && n <= shown.length) { e.preventDefault(); pick(shown[n - 1]); }
  else if (d) { e.preventDefault(); lit = shown[(shown.indexOf(lit) + d + shown.length) % shown.length]; arrange(); if (hold) closeSoon(20000); }
  else if (e.key === 'Enter' && lit) { e.preventDefault(); pick(lit); }
});
addEventListener('pointerdown', (e) => { if (mood === OUT && !sending && !e.target.closest('.to, #held, #pull')) pose(OFF); });
$('#pull').onclick = openApp;
addEventListener('wheel', (e) => { if (e.deltaY > 20) openApp(); }); // pull it down
$('#held').onclick = () => { hold = null; float.tell('empty'); lit = null; pose(OUT); document.body.classList.remove('hold'); }; // changed your mind: write to someone instead

// ---------- from main.js ----------
float.on((type, m) => {
  if (type === 'state') build(m);
  else if (type === 'picture') { usePicture(m); paint(); }
  else if (type === 'peek') { requestAnimationFrame(() => requestAnimationFrame(() => float.tell('out'))); near = true; if (!sending && mood !== PEEK) { pose(PEEK); explain(); } }
  else if (type === 'open') {
    near = !!m?.drag;
    only = m?.only || null;
    lit = hold = null;
    typing = false;
    caught.value = '';
    pose(OUT);
    choose();
    if (!near && !only) caught.focus();
    if (only) { sending++; const p = shown[0]; if (!p) { sending--; return pose(OFF); } lit = p; arrange(); show(p, m.item); p.el.classList.add('got'); follow(p, m.ids); }
    else if (!near) closeSoon(12000);
  } else if (type === 'hold') {
    if (mood !== OUT || sending) return;
    hold = m;
    if (m) {
      $('#held img').src = pictureOf(m);
      $('#held b').hidden = !m.more;
      $('#held b').textContent = `+${m.more}`;
      lit = shown.find((p) => p.key === last) || shown[0];
      $('#live').textContent = t('Holding {what}. Pick who gets it.', { what: m.name });
      closeSoon(20000);
    }
    document.body.classList.toggle('hold', !!m);
    arrange();
    explain();
  } else if (type === 'drag-end') { if (near || mood === PEEK) setTimeout(() => { if (!sending && (near || mood === PEEK)) pose(OFF); }, 260); } // a drop on someone gets here first
  else if (type === 'close') { if (!sending) pose(OFF); }
  else if (type === 'sent') { results.set(m.id, m); if (results.size > 200) results.delete(results.keys().next().value); for (const p of all) if (p.ids.includes(m.id)) settle(p); }
});

// ---------- drawing ----------
let time = 0;
function frame(real) {
  const dt = Math.min(0.034, real) / 2;
  time += real;
  const live = mood === OUT && !still && !light;
  let busy = !!fly;
  for (let i = 0; i < 2; i++) {
    for (const p of shown) {
      if (p.wait > 0) { p.wait -= dt; continue; }
      const [k, a, b] = mood === OUT ? [210, 17, 15] : [260, 26, 26];
      step(p.x, dt, k, a); step(p.y, dt, k, b); step(p.s, dt, 260, 16); step(p.r, dt, 170, 14);
    }
    for (const k of ['x', 'y', 's']) step(held[k], dt, 240, 19);
    step(pull.y, dt, 210, 16);
    step(pull.o, dt, 200, 26);
    if (fly) { fly.x.t = fly.p.x.v; fly.y.t = fly.p.y.v; fly.s.t = 0.2; for (const k of ['x', 'y', 's']) step(fly[k], dt, 430, 34); }
  }
  for (const p of shown) {
    const by = live ? Math.sin(time * 1.6 + p.cx * 0.02) * 2.6 : 0, br = live ? Math.sin(time * 1.1 + p.cx * 0.03) * 1.1 : 0;
    p.el.style.transform = `translate(${p.x.v - p.w / 2}px,${p.y.v - p.h / 2 + by}px) rotate(${p.r.v + br}deg) scale(${p.s.v})`;
    p.el.style.visibility = mood === OFF && p.y.v < -p.h * 0.6 ? 'hidden' : 'visible';
    if (p.wait > 0 || [p.x, p.y, p.s, p.r].some(moving)) busy = true;
  }
  const h = $('#held');
  h.style.transform = `translate(${held.x.v - 39}px,${held.y.v - 39 + (live ? Math.sin(time * 1.7) * 2 : 0)}px) rotate(-4deg) scale(${held.s.v})`;
  h.style.visibility = held.y.v < -50 ? 'hidden' : 'visible';
  if (moving(held.y)) busy = true;
  const b = $('#pull');
  b.style.transform = `translate(${innerWidth / 2}px,${pull.y.v}px) translate(-50%,-50%)`;
  b.style.opacity = clamp(pull.o.v);
  b.style.visibility = pull.o.v < 0.02 ? 'hidden' : 'visible';
  if (moving(pull.y) || Math.abs(pull.o.t - pull.o.v) > 0.01) busy = true;
  if (fly) { fly.g.style.transform = `translate(${fly.x.v}px,${fly.y.v}px) scale(${fly.s.v})`; fly.g.style.opacity = clamp(fly.s.v * 2 - 0.3); }
  return busy ? FAST : live && CALM;
}
addEventListener('resize', () => arrange());
