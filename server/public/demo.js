// Beam to play with: open it with ?demo. Four friends who don't exist, who write back, and nothing leaves the page.
// It stands in for the server: the same answers as src/index.js, for what the phone asks.
function beamDemo(startLang) {
  const me = { id: 'u-you', name: 'Alex', lang: startLang === 'es' ? 'es' : 'en' };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (say) => (say && typeof say === 'object' ? say[me.lang] : say); // texts come in both languages
  const now = Date.now(), min = 60000;
  let seq = 0, socket = null;

  const people = [
    { id: 'u-ana', name: 'Ana', state: 'friend' }, { id: 'u-leo', name: 'Leo', state: 'friend' }, { id: 'u-marta', name: 'Marta', state: 'friend' }, { id: 'u-nico', name: 'Nico', state: 'friend' },
    { id: 'u-sofia', name: 'Sofía', state: 'received' }, { id: 'u-hugo', name: 'Hugo', state: 'none' },
  ];
  const AWAY = 'u-nico'; // his things wait, so there's someone to see one check with

  // ---------- pictures ----------
  // Drawn here, so there are none to download.
  function paint(w, h, draw) {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    draw(c.getContext('2d'), w, h);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
  }
  const shade = (g, x0, y0, x1, y1, ...stops) => { const s = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => s.addColorStop(i / (stops.length - 1), c)); return s; };
  const glow = (g, x, y, r, c, end) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, c); s.addColorStop(1, end); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const PICTURES = {
    hills: () => paint(960, 1200, (g, w, h) => {
      g.fillStyle = shade(g, 0, 0, 0, h * 0.75, '#2b4a72', '#a8607c', '#f2936b', '#ffd9a0');
      g.fillRect(0, 0, w, h);
      glow(g, 610, 560, 420, '#fff3c8cc', '#ffd9a000');
      dot(g, 610, 560, 66, '#fff8df');
      [['#c9697a', 640, 60, 190, 0.4], ['#8c4468', 760, 74, 260, 2.1], ['#522c53', 890, 60, 210, 4.2], ['#241a35', 1030, 46, 300, 1.2]].forEach(([c, y, a, len, ph]) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / len * 2 + ph) * a + Math.sin(x / len * 5 + ph * 3) * a * 0.3);
        g.lineTo(w, h);
        g.fill();
      });
      for (let i = 0; i < 26; i++) { // pines on the nearest hill
        const x = (i * 137) % w, y = 1050 + Math.sin(x / 150 + 1.2) * 46 + (i % 3) * 22, s = 26 + (i * 7) % 22;
        g.fillStyle = '#150f22';
        for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(x, y - s * (2.6 - k * 0.7)); g.lineTo(x + s * (0.4 + k * 0.17), y - s * (1.5 - k * 0.7)); g.lineTo(x - s * (0.4 + k * 0.17), y - s * (1.5 - k * 0.7)); g.fill(); }
      }
    }),
    beach: () => paint(1200, 900, (g, w, h) => {
      g.fillStyle = shade(g, 0, 0, w * 0.9, h, '#0c5f80', '#1f9fb0', '#7fdccf');
      g.fillRect(0, 0, w, h);
      const shore = (off, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(w, 0); g.lineTo(w, h); g.lineTo(240 + off, h); for (let y = h; y >= 0; y -= 10) g.lineTo(560 + off + Math.sin(y / 120) * 46 + Math.sin(y / 47) * 12 - (y - 450) * 0.55, y); g.fill(); };
      shore(-70, '#ffffff40'); shore(-34, '#ffffffb3'); shore(0, '#d9b98a'); shore(38, '#f2dcb3');
      for (let i = 0; i < 260; i++) dot(g, 760 + (i * 97) % 440, (i * 211) % h, 1.6, '#c9a87833');
      const umbrella = (x, y, r, a, b) => { dot(g, x + 24, y + 28, r, '#6b4a2433'); for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? a : b; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, i * Math.PI / 5, (i + 1) * Math.PI / 5); g.fill(); } dot(g, x, y, 8, '#fff'); };
      const towel = (x, y, c) => { g.save(); g.translate(x, y); g.rotate(0.3); g.fillStyle = c; g.fillRect(-40, -88, 80, 176); g.fillStyle = '#ffffffa6'; for (const k of [-60, -40, 44, 64]) g.fillRect(-40, k, 80, 8); g.restore(); };
      towel(960, 330, '#2c8fa0'); towel(1010, 690, '#e8674f');
      umbrella(850, 250, 96, '#e8553f', '#fff4e2'); umbrella(900, 620, 88, '#ffc145', '#fff8e8'); umbrella(1130, 470, 76, '#1f7f8c', '#eafaf4');
    }),
    coffee: () => paint(1000, 1000, (g, w, h) => {
      g.fillStyle = shade(g, 0, 0, w, h, '#8d5b3a', '#6a4029');
      g.fillRect(0, 0, w, h);
      g.lineWidth = 3;
      for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? '#00000014' : '#ffffff0f'; g.beginPath(); for (let x = 0; x <= w; x += 20) g.lineTo(x, i * 40 + Math.sin(x / 160 + i) * 9); g.stroke(); }
      glow(g, 540, 560, 430, '#1d0e0699', '#1d0e0600');
      dot(g, 500, 500, 340, '#f4efe8'); dot(g, 500, 500, 306, '#e6ded3'); dot(g, 500, 500, 236, '#fbf8f3');
      g.strokeStyle = '#fbf8f3'; g.lineWidth = 38; g.beginPath(); g.ellipse(745, 380, 74, 56, -0.55, 0, 7); g.stroke();
      dot(g, 500, 500, 208, '#7a431f');
      glow(g, 470, 460, 210, '#c98a5099', '#c98a5000');
      g.fillStyle = '#f7e7cf'; // a heart in the milk
      for (const k of [1, 0.72, 0.42]) { g.globalAlpha = k === 0.72 ? 0 : 1; g.fillStyle = k === 0.42 ? '#b87643' : '#f7e7cf'; g.beginPath(); g.moveTo(500, 500 + 118 * k); g.bezierCurveTo(500 - 190 * k, 500 - 10 * k, 500 - 96 * k, 500 - 150 * k, 500, 500 - 62 * k); g.bezierCurveTo(500 + 96 * k, 500 - 150 * k, 500 + 190 * k, 500 - 10 * k, 500, 500 + 118 * k); g.fill(); }
      g.globalAlpha = 1;
      glow(g, 330, 270, 260, '#ffffff38', '#ffffff00');
    }),
  };
  const drawn = {};
  const picture = (name) => (drawn[name] ||= PICTURES[name]());
  const paperOf = (name) => Promise.resolve(new Blob([`${name}\n\nJust a sample from the Beam demo.\n`], { type: 'text/plain' }));

  // ---------- what's been sent ----------
  const items = [];
  const names = { [me.id]: me.name };
  for (const p of people) names[p.id] = p.name;
  function put(from, to, what, created = Date.now(), delivered = 1) {
    const i = { id: `d${++seq}`, kind: 'text', name: null, mime: 'text/plain', size: 0, text: null, created, delivered, from_user: from, to_user: to, ...what };
    items.unshift(i);
    return i;
  }
  const photo = (name, title) => ({ kind: 'file', name: title, mime: 'image/jpeg', size: 240000, body: () => picture(name) });
  const file = (name, mime, size) => ({ kind: 'file', name, mime, size, body: () => paperOf(pick(name)) });
  const YOU = me.id;
  for (const [ago, from, to, what, dev] of [
    [1180, AWAY, YOU, { text: { en: 'Did you find the charger?', es: '¿Has encontrado el cargador?' } }],
    [1150, YOU, AWAY, { text: { en: 'Yes! It was under the sofa', es: '¡Sí! Estaba debajo del sofá' } }],
    [340, 'u-marta', YOU, file({ en: 'Rental contract.pdf', es: 'Contrato alquiler.pdf' }, 'application/pdf', 482300)],
    [336, 'u-marta', YOU, { text: { en: 'Can you sign this today?', es: '¿Puedes firmarlo hoy?' } }],
    [331, YOU, 'u-marta', { text: { en: 'Done, sending it back in a minute', es: 'Hecho, te lo devuelvo en un minuto' } }],
    [205, YOU, YOU, photo('coffee', 'IMG_2041.jpg'), 'phone'],
    [203, YOU, YOU, { text: { en: 'Presentation is on Thursday at 10', es: 'La presentación es el jueves a las 10' } }, 'laptop'],
    [96, 'u-leo', YOU, { text: { en: 'This is the place I told you about', es: 'Este es el sitio que te decía' } }],
    [95, 'u-leo', YOU, { text: 'https://maps.app.goo.gl/beam-demo' }],
    [92, YOU, 'u-leo', { text: { en: 'Looks great. 9 o\'clock?', es: 'Tiene muy buena pinta. ¿A las 9?' } }],
    [21, YOU, 'u-ana', { text: { en: 'How was the hike?', es: '¿Qué tal la excursión?' } }],
    [7, 'u-ana', YOU, photo('hills', { en: 'Sunset.jpg', es: 'Atardecer.jpg' })],
    [6, 'u-ana', YOU, { text: { en: 'Worth every step', es: 'Mereció la pena cada paso' } }],
  ]) { const i = put(from, to, what, now - ago * min); i.fromLaptop = dev === 'laptop'; }

  // ---------- friends who answer ----------
  const ANSWERS = {
    text: [{ en: 'Haha, deal', es: 'Jaja, hecho' }, { en: 'Give me five minutes', es: 'Dame cinco minutos' }, { en: 'Ooh, tell me more', es: 'Uy, cuéntame más' }, { en: 'On my way', es: 'Voy para allá' }, { en: 'Perfect, thank you!', es: 'Perfecto, ¡gracias!' }],
    ask: [{ en: 'Yes!', es: '¡Sí!' }, { en: 'I think so, let me check', es: 'Creo que sí, lo miro' }, { en: 'Good question. Maybe?', es: 'Buena pregunta. ¿Puede?' }],
    photo: [{ en: 'That\'s so pretty', es: 'Qué bonita' }, { en: 'I want to be there', es: 'Quiero estar ahí' }, { en: 'Best one yet', es: 'La mejor hasta ahora' }],
    file: [{ en: 'Got it, I\'ll take a look', es: 'Lo tengo, ahora lo miro' }],
  };
  const turns = {}, busy = {};
  let photos = 0;
  const tell = (m) => socket?.onmessage?.({ data: JSON.stringify(m) });
  async function follow(item) {
    const who = item.to_user;
    if (who === AWAY) return;
    await wait(who === YOU ? 500 : 900);
    item.delivered = 1;
    if (who === YOU) return;
    tell({ type: 'got', ids: [item.id] });
    // One answer for everything you send in a row, and every fourth time none: they aren't always there either.
    clearTimeout(busy[who]);
    busy[who] = setTimeout(() => answer(who, item), 900);
  }
  async function answer(who, item) {
    const n = turns[who] = (turns[who] || 0) + 1;
    if (n % 4 === 0) return;
    const kind = item.kind === 'text' ? (/\?\s*$/.test(item.text) ? 'ask' : 'text') : /^image/.test(item.mime) ? 'photo' : 'file';
    const list = ANSWERS[kind], long = 1500 + Math.random() * 1600;
    for (let s = 0; s < long; s += 1400) { tell({ type: 'typing', from: who }); await wait(Math.min(1400, long - s)); }
    if (/\b(photo|picture|foto)s?\b/i.test(item.text || '') || (who === 'u-marta' && n === 2)) put(who, YOU, photo(...[['beach', { en: 'Beach.jpg', es: 'Playa.jpg' }], ['coffee', { en: 'Coffee.jpg', es: 'Café.jpg' }]][photos++ % 2]));
    else put(who, YOU, { text: list[(n + who.length) % list.length] });
    tell({ type: 'item' });
  }

  // ---------- the server's side ----------
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  const listed = (i) => ({
    id: i.id, kind: i.kind, name: pick(i.name), mime: i.mime, size: i.size, text: pick(i.text), created: i.created, delivered: i.delivered,
    from_user: i.from_user, to_user: i.to_user, from_name: names[i.from_user], to_name: names[i.to_user], incoming: i.from_user === i.to_user ? !!i.fromLaptop : i.to_user === YOU,
  });
  return {
    seen: Object.fromEntries(['laptop', 'u-leo', 'u-marta', AWAY].map((who) => [who, now])), // only Ana's is new
    async fetch(path, { method = 'GET', body } = {}) {
      await wait(60);
      const [, , what, id] = path.split('?')[0].split('/');
      if (what === 'status') return reply({ me, laptopOnline: true, friends: people.filter((p) => p.state === 'friend').map(({ id: key, name }) => ({ id: key, name })), people });
      if (what === 'me') { Object.assign(me, JSON.parse(body)); setTimeout(() => tell({ type: 'item' }), 0); return reply(me); }
      if (what === 'friends') {
        const p = people.find((x) => x.id === id);
        p.state = method === 'DELETE' ? 'none' : p.state === 'received' ? 'friend' : 'sent';
        if (p.state === 'sent') wait(3500).then(() => { if (p.state === 'sent') { p.state = 'friend'; tell({ type: 'presence' }); } }); // says yes in a moment
        return reply({ state: p.state });
      }
      if (what === 'items' && !id) return reply(items.map(listed));
      const i = items.findIndex((x) => x.id === id);
      if (i < 0) return reply({ error: 'not found' }, 404);
      if (method === 'DELETE') { items.splice(i, 1); return reply({ ok: true }); }
      return new Response(await items[i].body());
    },
    async upload(path, body, headers, onProgress) {
      const to = new URLSearchParams(path.split('?')[1]).get('user') || YOU, text = headers['X-Kind'] === 'text';
      if (text) await wait(260); else for (let p = 0; p < 1; p += 0.08 + Math.random() * 0.12) { onProgress(p); await wait(110); }
      onProgress(1);
      const item = put(YOU, to, text ? { text: body, size: body.length } : { kind: 'file', name: decodeURIComponent(headers['X-Name']), mime: headers['Content-Type'], size: body.size, body: async () => body }, Date.now(), 0);
      follow(item);
      return { status: 200, data: { ok: true, ids: [item.id], reached: to !== AWAY, laptopOnline: true } };
    },
    socket() {
      const s = socket = { send() {}, close() { if (socket === s) socket = null; } };
      setTimeout(() => s.onopen?.(), 80);
      const beat = setInterval(() => { if (socket === s) s.onmessage?.({ data: 'pong' }); else clearInterval(beat); }, 20000);
      return s;
    },
  };
}
