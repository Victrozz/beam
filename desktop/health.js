// How Beam is doing on this laptop, so whoever runs the server can tell what goes wrong and where: how drags go, what the
// laptop can do, and errors. Only counts and times: never what was sent, the name of a file or who it was for. It's one small
// message a minute after starting, and then at most every 10 minutes, if something changed. Settings has the switch.
const fs = require('fs');
const os = require('os');

const AFTER = Number(process.env.BEAM_HEALTH_AFTER) || 60 * 1000, GAP = process.env.BEAM_HEALTH_AFTER ? 0 : 10 * 60 * 1000;
const COUNTS = ['drags', 'late', 'up', 'drops', 'window'];
const OURS = /\b((?:main|float|native|practice|route|health|preload|preload-float|pieces|chat|panel|setup|kit|marble|i18n)\.js):(\d+)/;
let lent = null; // what main.js lends us: { file, version, on(), about(), post(report) }
let h = fresh(), saver = null, timer = null, sentAt = 0, last = '';

function fresh() { return { ...Object.fromEntries(COUNTS.map((k) => [k, 0])), times: [], errors: [] }; }

function init(from) {
  lent = from;
  try { const was = JSON.parse(fs.readFileSync(lent.file, 'utf8')); if (was.version === lent.version) h = { ...fresh(), ...was }; } catch {} // each version starts from zero
  changed();
}
function changed() {
  if (!lent?.on()) return;
  clearTimeout(saver);
  saver = setTimeout(() => fs.writeFile(lent.file, JSON.stringify({ version: lent.version, ...h }), () => {}), 2000);
  timer ||= setTimeout(send, Math.max(AFTER, sentAt + GAP - Date.now()));
}
function report() {
  const times = [...h.times].sort((a, b) => a - b);
  return {
    version: lent.version, windows: os.release(), ram: Math.round(os.totalmem() / 1024 ** 3), cores: os.cpus().length, ...lent.about(),
    ...Object.fromEntries(COUNTS.map((k) => [k, h[k]])), ms: times[times.length >> 1] || 0, slowest: times.at(-1) || 0, errors: h.errors,
  };
}
async function send() {
  timer = null;
  if (!lent.on()) return;
  const r = report(), text = JSON.stringify(r);
  if (text === last) return;
  try { await lent.post(r); last = text; sentAt = Date.now(); } catch { timer ||= setTimeout(send, Math.max(AFTER, GAP)); }
}
// Turned off: what the server had is deleted, and nothing is counted.
function turn(on) {
  clearTimeout(timer);
  timer = null;
  last = '';
  if (on) return changed();
  h = fresh();
  clearTimeout(saver);
  fs.rm(lent.file, { force: true }, () => {});
  lent.post(null).catch(() => {});
}

const count = (what) => { if (!lent?.on()) return; h[what]++; changed(); };
const took = (ms) => { if (!lent?.on()) return; h.times = [...h.times, Math.round(ms)].slice(-20); changed(); };

// Messages can carry a file's name or a path, so only the ones JavaScript itself writes are kept, without anything quoted that
// isn't a plain word of code. Of any other error, just its kind and code.
const tidy = (s) => String(s).split('\n')[0].replace(/(?:\b[a-z]+:\/\/|\b[A-Za-z]:[\\/]|\\\\|\/)\S.*$/i, '…')
  .replace(/(['"`‘“])(.*?)(['"`’”])/g, (all, a, x) => (/^[A-Za-z_$][\w$]{0,30}$/.test(x) ? `'${x}'` : '…')).slice(0, 100);
function error(e, { where = '', message = false } = {}) {
  if (!lent?.on()) return;
  const name = /^\w{1,30}$/.test(e?.name || '') ? e.name : 'Error', code = /^[A-Z][A-Z0-9_]{1,30}$/.test(e?.code || '') ? ` ${e.code}` : '';
  const said = message || /^(Type|Reference|Range|Syntax)Error$/.test(name) ? `: ${tidy(e?.message || '')}` : '';
  const frames = String(e?.stack || '').split('\n').filter((l) => /^\s+at /.test(l)).join('\n'), [, file, row] = OURS.exec(where || frames) || [];
  const what = name + code + said, at = file ? `${file}:${row}` : '', old = h.errors.find((x) => x.what === what && x.at === at);
  if (old) old.n = Math.min(999, old.n + 1); else h.errors = [...h.errors, { at, what, n: 1 }].slice(-8);
  changed();
}
// What a page or a part of Electron says when it breaks. They're only listened to: everything goes on as it would.
function listen(app) {
  process.on('uncaughtExceptionMonitor', (e) => error(e));
  process.on('unhandledRejection', (e) => { console.error('unhandled', e); error(e); });
  app.on('web-contents-created', (_e, page) => page.on('console-message', (m) => {
    const [, name, message] = /^Uncaught (?:\(in promise\) )?(\w*Error)(?:: (.*))?/s.exec(m.message || '') || [];
    if (name) error({ name, message }, { where: `${String(m.sourceId).split(/[\\/]/).pop()}:${m.lineNumber}` });
  }));
  const gone = (what) => (_e, ...x) => { const d = x.at(-1); if (d?.reason !== 'clean-exit' && d?.reason !== 'killed') error({ name: `${d?.type || what}_${d?.reason || 'gone'}`.replace(/\W/g, '_') }); };
  app.on('render-process-gone', gone('page'));
  app.on('child-process-gone', gone('part'));
}

module.exports = { init, listen, turn, count, took, error };
