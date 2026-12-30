// Shared by the phone app and the invite page: icons, small drawings and the little message at the top.
const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- icons ----------
const P = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  back: P('<path d="m14.5 5-7 7 7 7"/>', 2.6),
  send: P('<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>', 3),
  gear: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  photo: P('<rect x="3" y="4" width="18" height="16" rx="4.5"/><circle cx="8.8" cy="9.4" r="1.6"/><path d="m4 17.5 4.6-4.3a2 2 0 0 1 2.7 0l5.2 4.9M13.8 15.4l1.9-1.8a2 2 0 0 1 2.7 0l2.3 2.1"/>'),
  camera: P('<path d="M22 18.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18.5v-9A2.5 2.5 0 0 1 4.5 7H7l2-3h6l2 3h2.5A2.5 2.5 0 0 1 22 9.5z"/><circle cx="12" cy="13.5" r="3.8"/>'),
  paste: P('<rect x="8" y="2.5" width="8" height="4.2" rx="1.6"/><path d="M16 4.5h1.5a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19V7a2.5 2.5 0 0 1 2.5-2.5H8"/>'),
  copy: P('<rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5"/>'),
  download: P('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>'),
  share: P('<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="m16 6-4-4-4 4M12 2v13"/>'),
  plusSquare: P('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  appIcon: P('<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 16V8M9 11l3-3 3 3"/>'),
  trash: P('<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>'),
  x: P('<path d="M18 6 6 18M6 6l12 12"/>', 2.4),
  chevron: P('<path d="m9 6 6 6-6 6"/>'),
  bell: P('<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>'),
  spark: P('<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 17v4M17 19h4"/>'),
  laptop: P('<rect x="4" y="4" width="16" height="11" rx="2"/><path d="M2 19h20"/>'),
  phone: P('<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'),
  unlink: P('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  globe: P('<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z"/>'),
  file: P('<path d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8z"/><path d="M14 2.5V8h5.5"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>', 2.4),
};
function paintIcons(root = document) {
  for (const n of root.querySelectorAll('[data-icon]')) {
    if (!n.firstElementChild && ICONS[n.dataset.icon]) n.insertAdjacentHTML('afterbegin', ICONS[n.dataset.icon]);
  }
}

// ---------- drawings ----------
// Your laptop, in frosted glass. It sits where a friend's marble would.
let laptops = 0;
function laptopArt() {
  const n = `lt${++laptops}`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>
    <linearGradient id="${n}f" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c4dde1"/><stop offset=".5" stop-color="#7fa9b1"/><stop offset="1" stop-color="#a9c9ce"/></linearGradient>
    <linearGradient id="${n}s" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1d6370"/><stop offset="1" stop-color="#06262f"/></linearGradient>
    <linearGradient id="${n}r" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".35" stop-color="#fff" stop-opacity=".45"/><stop offset=".65" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient>
    <clipPath id="${n}c"><rect x="19.5" y="23.5" width="61" height="40" rx="5"/></clipPath></defs>
    <rect x="13.5" y="17.5" width="73" height="52" rx="10" fill="url(#${n}f)" stroke="url(#${n}r)" stroke-width="2"/>
    <g clip-path="url(#${n}c)"><path d="M19 23h62v41H19z" fill="url(#${n}s)"/><path d="M19 23h34L30 64H19z" fill="#fff" opacity=".2"/><path d="M58 23h7L42 64h-7z" fill="#fff" opacity=".09"/></g>
    <path d="M5 73.5h90c0 6-4 9.5-10 9.5H15c-6 0-10-3.5-10-9.5z" fill="url(#${n}f)" stroke="url(#${n}r)" stroke-width="1.8" stroke-linejoin="round"/><path d="M41 74h18c0 2.6-1.6 3.8-4 3.8H45c-2.4 0-4-1.2-4-3.8z" fill="#fff" opacity=".7"/></svg>`;
}
// The welcome picture: Beam's marble with a few friends around.
const CLUSTER = ['u-ana', 'u-leo', 'u-marta', 'u-nico'];
function paintClusters() {
  for (const c of document.querySelectorAll('.cluster')) {
    c.innerHTML = CLUSTER.map((id) => `<i>${marble(id)}</i>`).join('') + (c.dataset.over ? `<i class="disc glass">${ICONS[c.dataset.over]}</i>` : `<i>${beamMark()}</i>`);
  }
}

// ---------- small things ----------
function toast(msg) {
  const box = $('#toast');
  box.textContent = tError(msg);
  box.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('show'), 2400);
}

// Resolves to whether it worked. The old way is for pages without the clipboard, like the demo opened inside another one.
function copyText(text) {
  const old = () => {
    const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    box.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    document.body.append(box);
    box.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    box.remove();
    return ok;
  };
  if (!navigator.clipboard?.writeText) return Promise.resolve(old());
  return navigator.clipboard.writeText(text).then(() => true, old);
}
