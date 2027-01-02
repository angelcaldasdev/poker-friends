// ===== Marcos temáticos, dorsos originales y reproductor de Spotify =====
import { MARCOS, DORSOS } from "../tienda/tienda.js";

const anillo = (forma, color, veces = 12) => Array.from({ length: veces }, (_, k) =>
  `<path transform="rotate(${k * 360 / veces}) translate(0 -38)" d="${forma}" fill="${color}"/>`).join('');
const futbol = '<path d="M-44 44V-40H44V44" fill="none" stroke="#fff" stroke-width="5"/><path d="M-44-28H44M-30-40v12M-10-40v12M10-40v12M30-40v12" stroke="#fff" stroke-width="1.5"/><circle cx="34" cy="36" r="13" fill="#fff" stroke="#111" stroke-width="2"/><path d="M34 30l6 4-2 7h-8l-2-7z" fill="#111"/>';

const marcos = [ // id, nombre, precio, color del borde, dibujo
  ['llamas', 'Aro de fuego', 4000, '#ff6a00', anillo('M-7 4Q-10-4 0-12Q-1-4 7-3Q10 4 0 7Z', '#ff8c1a')],
  ['hojas', 'Naturaleza', 3000, '#2e8b3d', anillo('M0-10Q11 0 0 9Q-11 0 0-10Z', '#4fc35f')],
  ['oceano', 'Océano', 3500, '#1179c4', anillo('M-11 3Q-5-10 6-6Q0-4 2 0Q8-2 11 3Q0 9-11 3Z', '#4fc8ff')],
  ['viento', 'Viento', 3000, '#bfefff', anillo('M-13 2Q0-12 13-3Q2-6-13 2Z', '#e6fbff', 8)],
  ['futbol', 'Fútbol', 2500, '#1f9d55', futbol]
];
const dorsos = [ // id, nombre, precio, emblema, color 1, color 2
  ['mapa', 'Piratas: Mapa del tesoro', 3500, '✕', '#c89b5a', '#5a3a14'],
  ['rumbo', 'Piratas: Rumbo norte', 3000, '✦', '#127a8a', '#06303a'],
  ['ciudad', 'Héroes: Guardia nocturna', 3500, '☾', '#34418f', '#0b0f2a'],
  ['cosmos', 'Héroes: Energía cósmica', 4000, '✺', '#a12b9a', '#24083a']
];

let css = '';
marcos.forEach(([id, nombre, precio, color, dibujo]) => {
  MARCOS.push({ id, nombre, precio });
  const svg = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-52 -52 104 104">${dibujo}</svg>`);
  css += `.avatar.marco-${id}{position:relative;border-color:${color};box-shadow:0 0 16px ${color}}
.avatar.marco-${id}::before{content:"";position:absolute;inset:-17px;background:url("data:image/svg+xml,${svg}") center/contain no-repeat;pointer-events:none;z-index:1}`;
});
dorsos.forEach(([id, nombre, precio, emblema, c1, c2]) => {
  DORSOS.push({ id, nombre, precio });
  css += `.carta.dorso.d-${id}{background:radial-gradient(circle,${c1} 0 30%,${c2} 75%);border-color:#ffe28a}
.carta.dorso.d-${id}::before{content:"${emblema}";color:#ffe28a;font-size:1.3em}`;
});
document.head.insertAdjacentHTML('beforeend', `<style>${css}
#tienda .producto .avatar{margin:12px}
#btnSpotify{position:fixed;left:1rem;bottom:10.5rem;z-index:25;width:42px;height:42px;padding:0;border-radius:50%;background:#1db954}
#spotify{position:fixed;left:4.5rem;bottom:1rem;z-index:26;width:min(320px,75vw);background:#10141a;border:2px solid #1db954;border-radius:14px;padding:.6rem;display:flex;flex-direction:column;gap:.4rem}
#spotify[hidden]{display:none}
#spotify iframe{width:100%;border:0;border-radius:10px}
</style>`);

// Cada jugador elige su propia música: pega un enlace de canción, álbum o playlist
const boton = document.createElement('button'), panel = document.createElement('div');
boton.id = 'btnSpotify'; boton.title = 'Spotify'; boton.textContent = '♫';
panel.id = 'spotify'; panel.hidden = true;
panel.innerHTML = '<input placeholder="Pega un enlace de Spotify"><button>Cargar</button><div></div><button class="compartir">📢 Compartir con la mesa</button><small class="deQuien"></small><small class="oyentes"></small><small>¿Suena solo una muestra? En PC, <a href="https://accounts.spotify.com/login" target="_blank" rel="noopener" style="color:#1db954">inicia sesión en Spotify</a> con este navegador y vuelve a cargar.</small><button class="sec">Quitar y volver al jazz</button>';
const campo = panel.querySelector('input'), cargar = panel.querySelector('button'), quitar = panel.querySelector('button.sec'), visor = panel.querySelector('div');
const musicaPropia = activa => dispatchEvent(new CustomEvent('musica-propia', { detail: activa }));
function poner(enlace) {
  const r = enlace.match(/open\.spotify\.com\/(?:intl-\w+\/)?(track|album|playlist)\/(\w+)/);
  if (!r) return alert('Copia el enlace desde Spotify: Compartir → Copiar enlace.');
  dispatchEvent(new CustomEvent('reproductor-activo', { detail: 'spotify' })); // apaga YouTube
  cargarReproductor(r[1], r[2]);
  try { localStorage.setItem('pf-spotify', enlace); } catch { /* sin almacenamiento */ }
  musicaPropia(true);
}
boton.onclick = () => {
  panel.hidden = !panel.hidden;
  if (!panel.hidden) dispatchEvent(new CustomEvent('panel-abierto', { detail: 'spotify' }));
};
cargar.onclick = () => poner(campo.value.trim());
quitar.onclick = () => {
  visor.innerHTML = ''; control = null; avisarEscucha(false); campo.value = '';
  try { localStorage.removeItem('pf-spotify'); } catch { /* sin almacenamiento */ }
  musicaPropia(false);
};
try { campo.value = localStorage.getItem('pf-spotify') || ''; } catch { /* sin almacenamiento */ }
document.body.append(boton, panel);

// ---------- Música compartida: el enlace viaja a la mesa y cada uno pulsa ▶ ----------
panel.querySelector('.compartir').onclick = () => {
  const enlace = campo.value.trim();
  if (document.getElementById('mesa').hidden) return alert('Entra a una mesa para compartir tu música.');
  if (!/open\.spotify\.com\/(?:intl-\w+\/)?(track|album|playlist)\/\w+/.test(enlace)) return alert('Primero pega un enlace válido de Spotify.');
  dispatchEvent(new CustomEvent('spotify-compartir', { detail: enlace }));
};
addEventListener('spotify-mesa', ev => {
  const { enlace, nombre } = ev.detail;
  if (!enlace.includes('open.spotify.com')) return; // es de YouTube
  dispatchEvent(new CustomEvent('panel-abierto', { detail: 'spotify' }));
  campo.value = enlace; poner(enlace); panel.hidden = false;
  panel.querySelector('.deQuien').textContent = `🎶 ${nombre} puso música para la mesa. Pulsa ▶ para escucharla.`;
});

// ---------- Reproductor con aviso de quién está escuchando ----------
var control, api, pendiente, sonando = false; // var: poner() puede usarlas desde antes
function avisarEscucha(activo) {
  if (activo === sonando) return;
  sonando = activo;
  dispatchEvent(new CustomEvent('spotify-estado', { detail: activo }));
}
function cargarReproductor(tipo, id) {
  const alto = tipo == 'track' ? 152 : 352; // en playlist o álbum se elige la canción ahí mismo
  visor.innerHTML = '<div></div>'; control = null; avisarEscucha(false);
  pendiente = { tipo, id, alto };
  if (api) return crear();
  if (document.getElementById('apiSpotify')) return;
  window.onSpotifyIframeApiReady = a => { api = a; crear(); };
  const s = document.createElement('script');
  s.id = 'apiSpotify'; s.src = 'https://open.spotify.com/embed/iframe-api/v1';
  document.body.append(s);
}
function crear() {
  const hueco = visor.firstElementChild;
  if (!hueco || !pendiente) return;
  api.createController(hueco, { uri: `spotify:${pendiente.tipo}:${pendiente.id}`, height: pendiente.alto, width: '100%' }, c => {
    control = c;
    c.addListener('playback_update', e => { if (c === control) avisarEscucha(!e.data.isPaused); });
  });
}
addEventListener('spotify-oyentes', ev => {
  panel.querySelector('.oyentes').textContent = ev.detail ? '🎧 Escuchando: ' + ev.detail : '';
});

// ---------- Convivencia con el reproductor de YouTube ----------
addEventListener('reproductor-activo', ev => {
  if (ev.detail === 'spotify') return;
  visor.innerHTML = ''; control = null; pendiente = null; avisarEscucha(false);
});
addEventListener('panel-abierto', ev => { if (ev.detail !== 'spotify') panel.hidden = true; });