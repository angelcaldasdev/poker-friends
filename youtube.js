// ===== Reproductor de YouTube: escuchar y compartir con la mesa =====
// Reutiliza el mismo canal de la música de Spotify (acción "musica" en Firestore),
// así no hay que cambiar la base de datos ni sus reglas.

// Devuelve { video, lista } si el enlace es de YouTube; si no lo es, devuelve null
function leerEnlace(enlace) {
  let direccion;
  try { direccion = new URL(enlace); } catch { return null; }
  const dominio = direccion.hostname.replace(/^(www|m|music)\./, '');
  let video = null, lista = null;
  if (dominio === 'youtu.be') video = direccion.pathname.slice(1);
  else if (dominio === 'youtube.com') {
    const ruta = direccion.pathname.match(/^\/(shorts|live|embed)\/([\w-]+)/);
    video = ruta ? ruta[2] : direccion.searchParams.get('v');
    lista = direccion.searchParams.get('list');
  } else return null;
  if (video && !/^[\w-]{11}$/.test(video)) video = null;
  return video || lista ? { video, lista } : null;
}

// ---------- Botón y panel ----------
document.head.insertAdjacentHTML('beforeend', `<style>
#btnYoutube{position:fixed;left:1rem;bottom:14rem;z-index:25;width:42px;height:42px;padding:0;border-radius:50%;background:#e62117;color:#fff}
#youtube{position:fixed;left:4.5rem;bottom:1rem;z-index:26;width:min(360px,75vw);background:#10141a;border:2px solid #e62117;border-radius:14px;padding:.6rem;display:flex;flex-direction:column;gap:.4rem}
#youtube[hidden]{display:none}
#youtube iframe{width:100%;height:205px;border:0;border-radius:10px}
</style>`);

const botonYoutube = document.createElement('button');
const panelYoutube = document.createElement('div');
botonYoutube.id = 'btnYoutube';
botonYoutube.title = 'YouTube';
botonYoutube.textContent = '▶';
panelYoutube.id = 'youtube';
panelYoutube.hidden = true;
panelYoutube.innerHTML = `
  <input placeholder="Pega un enlace de YouTube">
  <button class="cargar">Cargar</button>
  <div class="visor"></div>
  <button class="compartir">📢 Compartir con la mesa</button>
  <small class="deQuien"></small>
  <small class="oyentes"></small>
  <button class="sec quitar">Quitar y volver al jazz</button>`;
document.body.append(botonYoutube, panelYoutube);

const campoEnlace = panelYoutube.querySelector('input');
const visorVideo = panelYoutube.querySelector('.visor');
const textoDeQuien = panelYoutube.querySelector('.deQuien');
const textoOyentes = panelYoutube.querySelector('.oyentes');

let reproductor = null;   // reproductor activo
let estaSonando = false;  // para avisar a la mesa solo cuando cambia

const avisar = (nombre, detalle) => dispatchEvent(new CustomEvent(nombre, { detail: detalle }));

function avisarEscucha(activo) {
  if (activo === estaSonando) return;
  estaSonando = activo;
  avisar('spotify-estado', activo); // enciende o apaga el 🎧 en la mesa
}

// Carga la librería oficial de YouTube una sola vez
let promesaApi = null;
function cargarApi() {
  promesaApi ??= new Promise((listo, fallo) => {
    window.onYouTubeIframeAPIReady = listo;
    const guion = document.createElement('script');
    guion.src = 'https://www.youtube.com/iframe_api';
    guion.onerror = () => { promesaApi = null; guion.remove(); fallo(); };
    document.body.append(guion);
  });
  return promesaApi;
}

function detener() {
  reproductor?.destroy();
  reproductor = null;
  visorVideo.innerHTML = '';
  textoDeQuien.textContent = '';
  avisarEscucha(false);
}

let turnoCarga = 0; // si llegan dos canciones seguidas, gana la última
async function poner(enlace) {
  const datos = leerEnlace(enlace);
  if (!datos) return alert('Copia el enlace desde YouTube: Compartir → Copiar.');
  const turno = ++turnoCarga;
  detener();
  avisar('reproductor-activo', 'youtube'); // apaga Spotify
  avisar('musica-propia', true);           // calla el jazz
  try { await cargarApi(); } catch { return alert('No se pudo conectar con YouTube.'); }
  if (turno !== turnoCarga) return;

  const hueco = document.createElement('div');
  visorVideo.replaceChildren(hueco);
  const opciones = { playsinline: 1, rel: 0 };
  if (!datos.video) Object.assign(opciones, { listType: 'playlist', list: datos.lista });

  reproductor = new YT.Player(hueco, {
    width: '100%',
    height: '205',
    ...(datos.video && { videoId: datos.video }),
    playerVars: opciones,
    events: {
      onStateChange: e => avisarEscucha(e.data === YT.PlayerState.PLAYING),
      onError: () => { textoDeQuien.textContent = '⚠️ Este video no se puede reproducir fuera de YouTube. Prueba con otro.'; }
    }
  });
}

// ---------- Botones ----------
botonYoutube.onclick = () => {
  panelYoutube.hidden = !panelYoutube.hidden;
  if (!panelYoutube.hidden) avisar('panel-abierto', 'youtube');
};
panelYoutube.querySelector('.cargar').onclick = () => poner(campoEnlace.value.trim());
panelYoutube.querySelector('.quitar').onclick = () => {
  turnoCarga++;
  detener();
  campoEnlace.value = '';
  avisar('musica-propia', false);
};
panelYoutube.querySelector('.compartir').onclick = () => {
  const enlace = campoEnlace.value.trim();
  if (document.getElementById('mesa').hidden) return alert('Entra a una mesa para compartir tu música.');
  if (!leerEnlace(enlace)) return alert('Primero pega un enlace válido de YouTube.');
  avisar('spotify-compartir', enlace);
};

// ---------- Lo que llega desde la mesa o desde Spotify ----------
addEventListener('spotify-mesa', ev => {
  const { enlace, nombre } = ev.detail;
  if (!leerEnlace(enlace)) return; // es de Spotify
  campoEnlace.value = enlace;
  panelYoutube.hidden = false;
  avisar('panel-abierto', 'youtube');
  poner(enlace).then(() => { textoDeQuien.textContent = `🎶 ${nombre} puso un video para la mesa. Pulsa ▶ para escucharlo.`; });
});
addEventListener('spotify-oyentes', ev => {
  textoOyentes.textContent = ev.detail ? '🎧 Escuchando: ' + ev.detail : '';
});
addEventListener('reproductor-activo', ev => { if (ev.detail !== 'youtube') { turnoCarga++; detener(); } });
addEventListener('panel-abierto', ev => { if (ev.detail !== 'youtube') panelYoutube.hidden = true; });
