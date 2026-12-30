// The page an invite link opens: who invited you, the Windows download, and what setup will ask.
const DOWNLOAD = 'https://github.com/Victrozz/beam/releases/latest/download/Beam-Setup.exe';

paintIcons();
paintClusters();

const code = (new URLSearchParams(location.search).get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const link = `${location.origin}/join?c=${code}`;
const copyLink = () => copyText(link);
const isPhone = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function fail(msg) {
  $('#error').textContent = tError(msg);
  $('#error').hidden = false;
}

(async () => {
  if (!code) return fail('This link is missing its invite code. Ask for a new link.');
  const res = await fetch(`/api/invites/${code}`).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok) return fail(data.error || 'Can\'t reach Beam right now. Try again in a minute.');
  document.title = $('#title').textContent = t('{name} invited you to Beam', { name: data.from });
  $('#code').textContent = `${code.slice(0, 4)}-${code.slice(4)}`;
  $('#download').href = DOWNLOAD;
  $('#steps').hidden = false;
  $('#fromName').textContent = data.from;
  $('#haveIt').hidden = false;
  $('#mobileNote').hidden = !isPhone;
})();

$('#download').onclick = () => { copyLink(); };
$('#copy').onclick = async () => toast((await copyLink()) ? 'Invite link copied ✓' : 'Couldn\'t copy. Copy it from the address bar');
