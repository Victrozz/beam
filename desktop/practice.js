// A friend who lives only on this laptop, to try things without writing to anyone: Settings → Practice friend.
// Nothing sent to Echo touches the server. Echo takes a moment, "types", and answers; some words make other things happen.
const { nativeImage } = require('electron');

const KEY = 'practice';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ANSWERS = ['Got it', 'Ooh nice', 'Haha, deal', 'Tell me more', 'On my way', 'Perfect'];
let turn = 0;

// A little sunset, drawn here so there's no picture to ship.
function picture() {
  const w = 480, h = 480, px = Buffer.alloc(w * h * 4), stops = [[38, 70, 104], [222, 120, 104], [255, 206, 150]], tint = turn++ * 23 % 60;
  const hill = (x, a, b, c) => a + Math.sin(x / b + c) * 26 + Math.sin(x / (b * 0.37) + c * 2) * 9;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const k = Math.min(1.999, y / h * 2.6), a = stops[k | 0], b = stops[(k | 0) + 1], m = k % 1, sun = Math.hypot(x - 300, y - 210);
    let c = [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * m);
    if (sun < 46) c = [255, 246, 214]; else if (sun < 150) c = c.map((v, n) => v + ([255, 236, 190][n] - v) * (1 - (sun - 46) / 104) * 0.6);
    if (y > hill(x, 290, 70, 1)) c = [178, 88 + tint, 92];
    if (y > hill(x, 350, 95, 3)) c = [96, 50, 82 + tint];
    if (y > hill(x, 415, 120, 5)) c = [42, 28, 58];
    px[i] = c[2]; px[i + 1] = c[1]; px[i + 2] = c[0]; px[i + 3] = 255;
  }
  return nativeImage.createFromBitmap(px, { width: w, height: h }).toPNG();
}

// `say(text)`, `show(name, png)` put something from Echo in Beam; `typing()` shows the dots; `reached(entry)` is the second check.
function practice({ say, show, typing, reached, t }) {
  async function type(ms) { typing(); await wait(ms); }
  return {
    key: KEY,
    friend: () => ({ key: KEY, user: KEY, label: t('Echo'), short: t('Echo') }),
    hello: async () => { await wait(500); say(t('Hi! I only live on this laptop. Send me anything. "photo" gets you one, and "away" makes me disappear for a bit.')); },
    // What happens after something is sent to Echo.
    async got(entry) {
      const text = entry.kind === 'text' ? entry.text.trim().toLowerCase() : '';
      if (/\b(away|fuera|ausente)\b/.test(text)) { await wait(9000); reached(entry); await type(1800); return say(t('I\'m back! Did you see the second check?')); }
      await wait(900);
      if (/\b(photo|foto|picture)\b/.test(text)) { await type(1500); return show(t('Sunset.png'), picture()); }
      await type(1300 + Math.random() * 900);
      if (entry.kind !== 'text') return say(t('Thanks for the {what}!', { what: entry.name }));
      if (text.endsWith('?')) return say(t('Good question. Maybe?'));
      say(t(ANSWERS[turn++ % ANSWERS.length]));
    },
    waits: (entry) => entry.kind === 'text' && /\b(away|fuera|ausente)\b/i.test(entry.text),
  };
}
module.exports = { practice, KEY };
