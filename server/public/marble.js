// A glass marble for every person, made from their account: no letters, no photo to upload, and the same one for everybody.
const MARBLES = [
  ['#0d7c8a', '#ffb079', '#ff6448', '#fff3d6'], ['#138a61', '#b6f090', '#0a5061', '#f5ffdb'], ['#d84377', '#ffbe99', '#ffe073', '#7d1746'],
  ['#2766d8', '#9be6ff', '#122c80', '#ecfcff'], ['#e35a22', '#ffd257', '#971d1d', '#fff5c8'], ['#45606d', '#dbe9ed', '#182a33', '#ffffff'],
  ['#0f9aa8', '#d8fff4', '#0b4f86', '#ffffff'], ['#b3261e', '#ff9d8a', '#3b0d1f', '#ffe9dc'], ['#c98a12', '#fff0a8', '#7a3b0a', '#fffbe6'],
  ['#1f7a3f', '#ffe27a', '#0d3f3a', '#fbffe0'], ['#3f51c9', '#ffb3c8', '#1c2370', '#fff0f5'], ['#d9632b', '#8fe0e6', '#5b1f3a', '#fff7ea'],
];
const SWIRLS = [
  ['M-8 66C14 24 40 80 63 46S96 14 114 30v34C94 58 84 88 60 84S20 108-8 92z', 'M-8 32C18 2 38 48 60 24s36-16 54-12v12C92 24 80 48 59 49S18 60-8 48z', 'M0 60c18-28 38 16 60-12s32-18 46-15'],
  ['M-8 58C20 40 30 92 58 62S90 40 114 52v26C90 70 80 96 56 92S16 100-8 86z', 'M-8 20C22 34 34-4 58 18s38 6 56 2v20C90 38 78 60 54 44S14 48-8 42z', 'M0 50c22 10 30-24 56-4s34 2 50-2'],
  ['M10-8C52 14-4 44 34 62S60 92 48 114H18C22 92-8 84 0 58S-8 12-6-8z', 'M54-8C92 18 46 40 78 58s14 38 16 56H74C78 92 52 84 58 60S40 14 40-8z', 'M34-4C64 22 18 40 52 60s14 34 16 50'],
];
const marbleHash = (id) => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ (h >>> 15)) >>> 0; };
const marbleColors = (id) => MARBLES[marbleHash(id) % MARBLES.length];
let marbleCount = 0;
// `shot`: with room for a picture inside, for when you send them something.
function marble(id, shot = false) {
  const h = marbleHash(id);
  return drawMarble(marbleColors(id), SWIRLS[(h >>> 7) % SWIRLS.length], (h >>> 11) % 360, shot);
}
// Beam itself: a marble in its own colours with the arrow on it.
const beamMark = () => drawMarble(['#5b5fff', '#ff9ed0', '#8a4dff', '#ffffff'], SWIRLS[1], 24, false,
  '<path d="M50 72V31M31.5 48 50 29.500 68.500 48" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>');
function drawMarble(c, [a, b, line], turn, shot, over = '') {
  const n = `mb${++marbleCount}`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="${n}c"><circle cx="50" cy="50" r="47"/></clipPath>
    <filter id="${n}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.6"/></filter><filter id="${n}h" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
    <radialGradient id="${n}a" cx=".62" cy=".72" r=".8"><stop stop-color="${c[1]}"/><stop offset=".4" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[2]}"/></radialGradient>
    <radialGradient id="${n}s" cx=".42" cy=".36" r=".68"><stop offset=".5" stop-color="#021118" stop-opacity="0"/><stop offset=".86" stop-color="#021118" stop-opacity=".34"/><stop offset="1" stop-color="#021118" stop-opacity=".62"/></radialGradient>
    <linearGradient id="${n}r" x1=".1" y1="0" x2=".85" y2="1"><stop stop-color="#fff"/><stop offset=".4" stop-color="#fff" stop-opacity=".22"/><stop offset=".72" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".8"/></linearGradient></defs>
    <g clip-path="url(#${n}c)"><circle cx="50" cy="50" r="48" fill="url(#${n}a)"/><g transform="rotate(${turn} 50 50)"><g filter="url(#${n}b)"><path d="${a}" fill="${c[1]}"/><path d="${b}" fill="${c[2]}"/><path d="${line}" fill="none" stroke="${c[3]}" stroke-width="7"/></g><path d="${line}" fill="none" stroke="${c[3]}" stroke-width="1.5" opacity=".85"/></g>
    ${shot ? '<image class="shot" x="2" y="2" width="96" height="96" preserveAspectRatio="xMidYMid slice"/>' : ''}
    <circle cx="50" cy="50" r="48" fill="url(#${n}s)"/><ellipse cx="64" cy="82" rx="23" ry="8" transform="rotate(-24 64 82)" fill="${c[3]}" opacity=".6" filter="url(#${n}h)"/></g>
    <circle cx="50" cy="50" r="46.4" fill="none" stroke="url(#${n}r)" stroke-width="1.5"/><path d="M19 38C22 23 35 13 51 13c5 0 8 3 3 5-13 4-22 10-28 21-3 5-8 4-7-1z" fill="#fff" opacity=".93" filter="url(#${n}h)"/><circle cx="66" cy="17.5" r="2.3" fill="#fff" opacity=".9"/>${over}</svg>`;
}
