// Beam speaks Spanish unless your account says otherwise (Settings → Language). The code is written in English and
// this holds the Spanish for it, by the English text: used by the panel, the setup window and main.js.
const ES = {
  // panel
  'Settings': 'Ajustes', 'Close (Esc)': 'Cerrar (Esc)', 'Close': 'Cerrar', 'Back': 'Atrás',
  'My devices': 'Mis dispositivos', 'Friends': 'Amigos', 'Add friends': 'Añadir amigos', 'Requests': 'Solicitudes', 'Your friends': 'Tus amigos', 'Everyone else on Beam is already here': 'Ya tienes aquí a toda la gente de Beam',
  'Connected': 'Conectado', 'Connected (slow)': 'Conectado (lento)', 'Connecting…': 'Conectando…', 'Offline': 'Sin conexión',
  'This network blocks live connections; checking every 20 s instead': 'Esta red bloquea la conexión en directo; se comprueba cada 20 s',
  'Drop to send': 'Suelta para enviar', 'to {to}': 'a {to}', 'to paste · click to browse': 'para pegar · clic para buscar', 'Release to send': 'Suelta para enviar',
  'Sending…': 'Enviando…', 'Sending {i} of {n}…': 'Enviando {i} de {n}…', 'Text': 'Texto',
  '{n} couldn\'t be sent': 'No se han podido enviar {n}', 'Couldn\'t send': 'No se ha podido enviar', 'Try again': 'Reintentar',
  'Sent': 'Enviado', '{n} sent': '{n} enviados', 'On its way to {to}': 'De camino a {to}', 'Check your phone': 'Mira tu móvil',
  'My phone': 'Mi móvil', 'your phone': 'tu móvil', 'Send to {to}': 'Enviar a {to}', 'Notifications on': 'Notificaciones activadas', 'Notifications off': 'Notificaciones desactivadas',
  'Invite a friend': 'Invitar a un amigo', 'Recent': 'Reciente', 'All': 'Todo', 'Received': 'Recibido',
  'Nothing sent yet': 'Aún no has enviado nada', 'Nothing here yet': 'Aún no hay nada',
  'Things from your phone and friends land here.': 'Aquí llega lo de tu móvil y tus amigos.', 'Drop something above, or send from your phone.': 'Suelta algo arriba o envíalo desde el móvil.',
  'Failed · {why}': 'Error · {why}', 'try again': 'reintenta', 'Phone': 'Móvil', 'waiting': 'en espera', 'not notified': 'sin aviso', 'in Downloads': 'en Descargas',
  '{name} will get it next time they open Beam (within 24 h)': '{name} lo recibirá cuando abra Beam (en las próximas 24 h)',
  'Your phone won\'t be notified. Turn on notifications in Beam on the phone': 'Tu móvil no avisará. Activa las notificaciones en Beam en el móvil',
  'now': 'ahora', 'Remove': 'Quitar', 'Copy': 'Copiar', 'Open link': 'Abrir enlace', 'Copy (paste anywhere)': 'Copiar (pega donde quieras)', 'Save to Downloads': 'Guardar en Descargas',
  'Show in folder': 'Ver en la carpeta', 'Delete': 'Eliminar', 'Double-click to copy': 'Doble clic para copiar', 'Double-click to open · drag it anywhere': 'Doble clic para abrir · arrástralo donde quieras',
  'Clipboard is empty': 'El portapapeles está vacío',
  // settings
  'Your name': 'Tu nombre', 'What everyone on Beam sees': 'Lo que ven todos en Beam',
  'For someone who doesn\'t have Beam yet': 'Para quien aún no tiene Beam', 'Get link': 'Crear enlace', 'Copied. Send it to them; it works once, for 14 days.': 'Copiado. Envíaselo; sirve una vez, durante 14 días.',
  'Invite link copied. Send it to your friend': 'Enlace copiado. Envíaselo a tu amigo', 'Copied': 'Copiado',
  'Friends manager': 'Gestor de amigos', 'Who is friends with whom, and the Beam their laptop has. Click a name to connect or disconnect them, no request needed. Only you see this.': 'Quién es amigo de quién y qué Beam tiene su portátil. Haz clic en un nombre para conectarlos o separarlos, sin solicitud. Solo lo ves tú.',
  // how it's going on each laptop
  'Help fix Beam': 'Ayudar a arreglar Beam', 'Tells whoever runs Beam how dragging goes, about errors and the kind of laptop. Never what you send, or who to': 'Cuenta a quien lleva Beam cómo van los arrastres, los errores y qué portátil es. Nunca lo que envías ni a quién',
  'Can\'t notice drags on this laptop': 'No detecta los arrastres en este portátil', 'Bubbles turned off': 'Burbujas apagadas', 'No drags yet': 'Aún sin arrastres', '1 drag': '1 arrastre', '{n} drags': '{n} arrastres',
  'bubbles in {s}': 'burbujas en {s}', '{n} let go too soon': '{n} soltados antes de tiempo', '1 error': '1 error', '{n} errors': '{n} errores', '{n} cores': '{n} núcleos', 'Light graphics': 'Gráficos ligeros', 'Full graphics': 'Gráficos completos',
  '{up} of {n} went up to the bubbles, {drops} dropped on someone, {window} onto the window': '{up} de {n} subieron a las burbujas, {drops} soltados sobre alguien, {window} hacia la ventana', 'Slowest bubbles: {s}': 'Las burbujas más lentas: {s}',
  'Drop it on someone': 'Suéltalo sobre alguien', 'Older than 4.0.2': 'Anterior a la 4.0.2', 'Version not known yet': 'Versión aún desconocida', 'Their laptop hasn\'t connected since Beam started keeping this, or they only use the phone': 'Su portátil no se ha conectado desde que Beam guarda esto, o solo usa el móvil',
  'You': 'Tú', 'Friends. Click to disconnect': 'Son amigos. Clic para separarlos', 'Not friends. Click to connect': 'No son amigos. Clic para conectarlos',
  'Wants to be friends': 'Quiere que seáis amigos', 'Request sent': 'Solicitud enviada', 'Accept': 'Aceptar', 'No': 'No', 'Cancel': 'Cancelar', 'Add': 'Añadir', 'Sure?': '¿Seguro?',
  'You and {name} are friends now': '{name} y tú ya sois amigos', 'Request sent to {name}': 'Solicitud enviada a {name}', '{name} removed': 'Has quitado a {name}',
  'Your phone': 'Tu móvil', 'Pair a phone': 'Conectar un móvil', 'Or another laptop of yours': 'U otro portátil tuyo', 'Show code': 'Ver código',
  'Scan with the phone\'s camera, then type': 'Escanéalo con la cámara del móvil y escribe', 'Valid for 10:00': 'Vale 10:00', 'in Beam on the phone · {left}': 'en Beam en el móvil · {left}', 'Expired': 'Caducado',
  'Phone notifications': 'Notificaciones del móvil', 'Checking…': 'Comprobando…', 'On · {n} device': 'Activadas · {n} dispositivo', 'On · {n} devices': 'Activadas · {n} dispositivos',
  'Off. Open Beam on your phone and turn them on': 'Desactivadas. Abre Beam en el móvil y actívalas',
  'Shortcut': 'Atajo', 'Open Beam': 'Abrir Beam', 'Click to change': 'Clic para cambiarlo', 'Taken by another app. Click to pick another': 'Lo usa otra app. Clic para elegir otro',
  'Press a shortcut…': 'Pulsa un atajo…', 'Esc to cancel': 'Esc para cancelar', 'Add Ctrl, Alt or Win': 'Añade Ctrl, Alt o Win', 'Shortcut set to {key}': 'Atajo cambiado a {key}', '{key} is taken by another app': '{key} ya lo usa otra app',
  'Behaviour': 'Comportamiento', 'Language': 'Idioma', 'On this laptop and your phone': 'En este portátil y en tu móvil', 'Start with Windows': 'Abrir al iniciar Windows',
  'Copy received text automatically': 'Copiar automáticamente el texto recibido', 'Paste it anywhere straight away': 'Pégalo al momento donde quieras', 'Notify me when something arrives': 'Avisarme cuando llegue algo', 'A bubble you can answer, at the upper right': 'Una burbuja que puedes responder, arriba a la derecha',
  'Pop out when I drag something': 'Aparecer cuando arrastro algo', 'Your phone and friends peek in at the top edge': 'Tu móvil y tus amigos se asoman por arriba',
  'Graphics': 'Gráficos', 'Auto': 'Auto', 'Full': 'Completos', 'Light': 'Ligeros', 'Full suits this laptop': 'A este portátil le van bien los completos', 'Light suits this laptop right now': 'Ahora mismo le van mejor los ligeros',
  'Glass that shows what\'s behind it': 'Cristal que deja ver lo de detrás', 'Simple and still. Easiest on the laptop': 'Sencillos y quietos. Lo más ligero para el portátil',
  'Storage': 'Almacenamiento', 'Received files': 'Archivos recibidos', 'Kept in Beam for 30 days': 'Se guardan en Beam 30 días', 'Open folder': 'Abrir carpeta',
  'Clear history': 'Borrar el historial', 'Also deletes received files': 'También borra los archivos recibidos', 'Clear': 'Borrar', 'History cleared': 'Historial borrado',
  'About': 'Acerca de', 'Updates itself': 'Se actualiza solo', 'Check now': 'Buscar ahora', 'Restart now': 'Reiniciar ahora', 'Quit Beam': 'Salir de Beam', 'Not set up': 'Sin configurar', 'Name saved': 'Nombre guardado',
  'Running from source, no automatic updates': 'Ejecutado desde el código, sin actualizaciones automáticas', 'Up to date. Updates install by themselves': 'Al día. Las actualizaciones se instalan solas',
  'Checking for updates…': 'Buscando actualizaciones…', 'Downloading {v}…': 'Descargando {v}…', '{v} is ready. It installs next time Beam is idle': '{v} está lista. Se instala cuando Beam no esté en uso', 'Couldn\'t check for updates{why}': 'No se han podido buscar actualizaciones{why}',
  // the row at the top edge and the bubble chat
  '{n} new things': '{n} cosas nuevas', '1 new thing': '1 cosa nueva', 'Everyone else': 'Todos los demás', 'Choose files': 'Elegir archivos',
  'Copy something and press the shortcut, or drag it to the top of the screen.': 'Copia algo y pulsa el atajo, o arrástralo a la parte de arriba de la pantalla.',
  // the practice friend
  // what's new and tips
  'What\'s new': 'Novedades', 'What this version changed': 'Lo que cambia en esta versión', 'See it': 'Ver', 'See what\'s new': 'Ver novedades', 'Tips': 'Consejos', 'Short lines that go once you\'ve learned them': 'Frases cortas que se van cuando ya lo sabes', 'Show again': 'Volver a ver', 'Tips will show again': 'Los consejos volverán a salir',
  'Beam has a new look! Copy something and press {key}, or drag it to the top of the screen.': '¡Beam estrena aspecto! Copia algo y pulsa {key}, o arrástralo a lo alto de la pantalla.',
  'Everyone has a marble': 'Cada uno tiene su canica', 'This is yours. It\'s what your friends see': 'Esta es la tuya. Es lo que ven tus amigos',
  'Copy something and press {key}': 'Copia algo y pulsa {key}', 'Everyone comes out at the top. Click who gets it, or press their number': 'Salen todos arriba. Haz clic en quien lo recibe o pulsa su número',
  'Or just start dragging a file': 'O empieza a arrastrar un archivo', 'They peek in at the top of the screen. Drop it on someone': 'Se asoman en lo alto de la pantalla. Suéltalo sobre alguien',
  'Write without opening anything': 'Escribe sin abrir nada', 'Point at someone and click the pencil, right-click them, or just start typing': 'Señala a alguien y pulsa el lápiz, haz clic derecho o empieza a escribir',
  'Answer right in the bubble': 'Contesta en la propia burbuja', 'What you get shows up at the upper right, and you see when they\'re writing. Hover to hold it': 'Lo que recibes sale arriba a la derecha y ves cuándo están escribiendo. Pon el ratón encima para que no se vaya',
  'One check: sent. Two: it got there': 'Un check: enviado. Dos: ha llegado', 'Beam never tells anyone whether you\'ve read something': 'Beam nunca dice a nadie si has leído algo',
  'Drop it up here to send it': 'Suéltalo aquí arriba para enviarlo', 'Click who gets it, or press their number': 'Haz clic en quien lo recibe o pulsa su número',
  'To write instead, point at someone and click the pencil, or right-click them': 'Para escribir, señala a alguien y pulsa el lápiz, o haz clic derecho', 'Click someone to write to them': 'Haz clic en alguien para escribirle',
  'You can also just start typing: it goes to whoever is lit': 'También puedes empezar a escribir: va a quien esté iluminado', 'Pull this down for everything you\'ve sent and received': 'Baja esto para ver todo lo enviado y recibido',
  'Hover to hold it, click to answer': 'Ratón encima para que no se vaya, clic para contestar', 'Double-click to open it, or drag it anywhere': 'Doble clic para abrirlo, o arrástralo donde quieras',
  '{name} wrote. Click it, or throw it off the screen': '{name} ha escrito. Haz clic, o lánzala fuera de la pantalla',
  'Practice friend': 'Amigo de prueba', 'Echo answers you, only on this laptop': 'Eco te responde, solo en este portátil', 'Echo': 'Eco', 'Sunset.png': 'Atardecer.png',
  'Hi! I only live on this laptop. Send me anything. "photo" gets you one, and "away" makes me disappear for a bit.': '¡Hola! Solo vivo en este portátil. Envíame lo que quieras. Con «foto» te mando una y con «ausente» desaparezco un rato.',
  'I\'m back! Did you see the second check?': '¡Ya estoy! ¿Has visto el segundo check?', 'Thanks for the {what}!': '¡Gracias por {what}!', 'Good question. Maybe?': 'Buena pregunta. ¿Quizá?',
  'Ooh nice': 'Qué chulo', 'Haha, deal': 'Jaja, hecho', 'Tell me more': 'Cuéntame más', 'On my way': 'Voy para allá', 'Perfect': 'Perfecto',
  'More': 'Más', 'file': 'archivo', 'Holding {what}. Pick who gets it.': 'Tienes {what}. Elige quién lo recibe.', 'Delivered to {to}': 'Entregado a {to}', 'Sent. It hasn\'t reached {to} yet': 'Enviado. Aún no le ha llegado a {to}',
  'Reply to {name}': 'Responde a {name}', 'Message {name}': 'Escribe a {name}', 'Text for your phone': 'Texto para tu móvil', 'Send': 'Enviar', 'Click to reply': 'Clic para responder', 'Write a message': 'Escribir un mensaje', 'Open what {name} sent you': 'Abrir lo que te ha enviado {name}',
  // main.js: tray, notifications, shortcuts, actions
  'Beam · Not set up yet': 'Beam · Sin configurar', 'Beam · {state}': 'Beam · {state}', 'Received files folder': 'Carpeta de archivos recibidos',
  'Text from {from}, copied': 'Texto de {from}, copiado', 'Text from {from}': 'Texto de {from}', 'From {from}': 'De {from}',
  'Friend request from {name}': 'Solicitud de amistad de {name}', 'Click to answer in Beam': 'Haz clic para responder en Beam',
  'Send files to your phone and friends': 'Envía archivos a tu móvil y a tus amigos', 'Send to {to} with Beam': 'Enviar a {to} con Beam',
  'File no longer exists': 'El archivo ya no existe', 'Copied, paste anywhere': 'Copiado, pégalo donde quieras', 'Couldn\'t copy': 'No se ha podido copiar', 'Nothing to save': 'No hay nada que guardar', 'Saved to Downloads': 'Guardado en Descargas',
  'Beam hotkey unavailable': 'El atajo de Beam no está disponible', '{key} is used by another app. Pick another one in Beam → Settings.': '{key} lo usa otra app. Elige otro en Beam → Ajustes.',
  // errors, from here and from the server
  'Beam isn\'t set up yet': 'Beam aún no está configurado', 'No connection': 'Sin conexión', 'This laptop was signed out of Beam': 'Este portátil ya no tiene la sesión de Beam iniciada', 'Server error {n}': 'Error {n} del servidor',
  'Couldn\'t zip the folder': 'No se ha podido comprimir la carpeta', 'Over 50 MB, too big': 'Pasa de 50 MB, es demasiado grande', 'Interrupted': 'Interrumpido',
  'Can\'t reach Beam. Check your internet connection': 'No se puede conectar con Beam. Comprueba tu conexión a internet', 'That doesn\'t look like an invite. Paste the whole link': 'Eso no parece una invitación. Pega el enlace entero', 'That doesn\'t look like an invite': 'Eso no parece una invitación',
  'Too many tries. Wait a few minutes.': 'Demasiados intentos. Espera unos minutos.', 'This invite has expired or was already used. Ask for a new one.': 'Esta invitación ha caducado o ya se ha usado. Pide otra.',
  'Wrong or expired code. Make a new one on the laptop.': 'Código incorrecto o caducado. Crea otro en el portátil.', 'Type a name': 'Escribe un nombre', 'Type your name': 'Escribe tu nombre',
  'Only the owner can do that': 'Eso solo puede hacerlo el dueño', 'Those two can\'t be connected': 'No se puede conectar a esas dos personas', 'That person isn\'t on Beam anymore': 'Esa persona ya no está en Beam', 'You\'re not friends on Beam anymore': 'Ya no sois amigos en Beam',
  'That\'s this device': 'Es este mismo dispositivo', 'nothing to send': 'No hay nada que enviar', 'File too big (50 MB max)': 'Archivo demasiado grande (máx. 50 MB)', 'Text too long': 'Texto demasiado largo',
  // setup window
  'Set up Beam': 'Configurar Beam', 'Welcome to Beam': 'Te damos la bienvenida a Beam', 'Send photos, files, text and links between your laptop, your phone and your friends. Drop it in, and it\'s there.': 'Envía fotos, archivos, textos y enlaces entre tu portátil, tu móvil y tus amigos. Lo sueltas y ya está allí.',
  'Laptop ↔ phone': 'Portátil ↔ móvil', 'Screenshots to your phone, photos to your laptop, in one drop.': 'Capturas a tu móvil y fotos a tu portátil, de una vez.',
  'To friends': 'A tus amigos', 'Whoever invited you is already there, and you can add others on Beam. What you send reaches their laptop and phone.': 'Quien te ha invitado ya está ahí y puedes añadir a más gente de Beam. Lo que envías les llega al portátil y al móvil.',
  'Nothing to sign up for': 'Sin registros', 'No email, no password. Things are deleted from the server after 24 hours.': 'Sin correo ni contraseña. Todo se borra del servidor a las 24 horas.', 'Takes about 2 minutes': 'Se tarda unos 2 minutos', 'Let\'s go': 'Empezar',
  'Paste your invite': 'Pega tu invitación', 'The link your friend sent you. It looks like <code>beam….workers.dev/join?c=K7QM3XPA</code>': 'El enlace que te han enviado. Se parece a <code>beam….workers.dev/join?c=K7QM3XPA</code>', 'Paste the link here': 'Pega aquí el enlace',
  'Already use Beam on another device?': '¿Ya usas Beam en otro dispositivo?', 'On that laptop, open Beam → <b>Settings</b> → <b>Pair a phone</b> → <b>Show code</b>, and type the 6 digits above. This laptop joins your account.': 'En ese portátil, abre Beam → <b>Ajustes</b> → <b>Conectar un móvil</b> → <b>Ver código</b> y escribe arriba los 6 números. Este portátil se une a tu cuenta.', 'Continue': 'Continuar',
  'What\'s your name?': '¿Cómo te llamas?', 'Friends see it when you send them something, like "From <span id="nameEcho">Diego</span>".': 'Tus amigos lo ven cuando les envías algo, como «De <span id="nameEcho">Diego</span>».',
  'How it works': 'Cómo funciona', 'Beam sits by the clock, out of the way, until you need it.': 'Beam se queda junto al reloj, sin molestar, hasta que lo necesites.', 'Copy something and press <span id="hotkey"></span>': 'Copia algo y pulsa <span id="hotkey"></span>',
  'Your phone and friends come down holding it: pick one, or press Enter. Press it twice for your list and settings.': 'Tu móvil y tus amigos bajan con ello: elige a alguien o pulsa Intro. Púlsalo dos veces para ver tu lista y los ajustes.',
  'Drag something to the top of the screen': 'Arrastra algo a la parte de arriba de la pantalla', 'Your phone and your friends pop out there. Drop it on whoever gets it.': 'Ahí aparecen tu móvil y tus amigos. Suéltalo encima de quien lo reciba.',
  'Or right-click any file → Send to': 'O clic derecho en un archivo → Enviar a', 'On Windows 11 that\'s under <i>Show more options</i>.': 'En Windows 11 está en <i>Mostrar más opciones</i>.',
  'Things sent to you pop up': 'Lo que te envían aparece solo', 'as a bubble you can answer, copy or drag out. Text is copied for you.': 'en una burbuja que puedes responder, copiar o arrastrar fuera. El texto se copia solo.',
  'Start Beam with Windows<small>So things sent to you arrive even if you didn\'t open it.</small>': 'Abrir Beam al iniciar Windows<small>Así te llega todo aunque no lo hayas abierto.</small>', 'Got it': 'Entendido',
  'Connect your phone': 'Conecta tu móvil', '<b>Scan this</b> with your phone\'s camera and open the link.': '<b>Escanea esto</b> con la cámara del móvil y abre el enlace.',
  '<b>iPhone:</b> it has to be in <b>Safari</b>. If it opens in Chrome, the page gives you the link to copy. Then add Beam to your Home Screen, as it shows you, and open it from there.': '<b>iPhone:</b> tiene que ser en <b>Safari</b>. Si se abre en Chrome, la página te da el enlace para copiarlo. Después añade Beam a la pantalla de inicio, como te indica, y ábrelo desde ahí.',
  'Type this code: <span class="digits" id="code">--- ---</span>': 'Escribe este código: <span class="digits" id="code">--- ---</span>', 'Tap <b>Turn on notifications</b> when the phone asks. Without them you won\'t know when something arrives.': 'Toca <b>Activar notificaciones</b> cuando te lo pida el móvil. Sin ellas no sabrás cuándo te llega algo.',
  '<span class="spin"></span>Waiting for your phone…': '<span class="spin"></span>Esperando a tu móvil…', 'Skip for now': 'Ahora no', 'Phone connected, notifications on': 'Móvil conectado, con notificaciones', 'Phone connected. Now turn on notifications on the phone': 'Móvil conectado. Ahora activa las notificaciones en el móvil',
  'You\'re all set': 'Todo listo', 'You\'re all set, {name}': 'Todo listo, {name}', 'Press {keys} any time, or click Beam by the clock.': 'Pulsa {keys} cuando quieras o haz clic en Beam junto al reloj.',
  'Invite more friends': 'Invita a más amigos', 'In Beam, <b>+ Add friends</b> has a link like the one you got.': 'En Beam, <b>+ Añadir amigos</b> tiene un enlace como el tuyo.', 'Phone later?': '¿El móvil, más tarde?', 'Beam → Settings → Pair a phone shows this QR code again.': 'Beam → Ajustes → Conectar un móvil vuelve a mostrar este código QR.',
  'Invited by <b>{name}</b>': 'Te invita <b>{name}</b>', 'Pairing code. This laptop joins your Beam account': 'Código de conexión. Este portátil se une a tu cuenta de Beam', 'Server key. This laptop signs in as the owner': 'Clave del servidor. Este portátil entra como dueño', 'Signing in…': 'Entrando…', 'Setting you up…': 'Preparándolo todo…',
};

let lang = 'es';
const t = (en, v = {}) => ((lang === 'es' && ES[en]) || en).replace(/\{(\w+)\}/g, (all, k) => (k in v ? v[k] : all));
// Errors travel in English and are translated where they're shown.
const tError = (msg) => { const m = /^(Server error|Error) (\d+)$/.exec(msg); return m ? t(`${m[1]} {n}`, { n: m[2] }) : t(msg); };

// Page texts are found by comparing what's written in the HTML with the list above, so the HTML stays in English.
// Runs before anything else touches the page; setLang can then switch back and forth.
const pageTexts = [];
if (typeof document !== 'undefined') {
  for (const el of document.querySelectorAll('body *')) {
    for (const a of ['title', 'placeholder', 'aria-label']) if (el.getAttribute(a) in ES) pageTexts.push([el, a, el.getAttribute(a)]);
    const html = el.innerHTML.trim().replace(/\s+/g, ' ');
    if (html in ES && !pageTexts.some(([p, a]) => !a && p.contains(el))) pageTexts.push([el, null, html]);
  }
}
function setLang(l) {
  lang = l === 'en' ? 'en' : 'es';
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  for (const [el, attr, en] of pageTexts) if (attr) el.setAttribute(attr, t(en)); else el.innerHTML = t(en);
}
if (typeof module !== 'undefined') module.exports = { t, setLang };
else setLang(lang);
