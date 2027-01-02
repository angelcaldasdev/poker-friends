// ===== Poker Friends: Texas Hold'em en tiempo real con Firebase =====
// El anfitrión actúa de crupier: su navegador baraja, reparte y aplica las reglas.
// Los demás jugadores solo envían "acciones" que el anfitrión procesa.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, onSnapshot, collection, addDoc, deleteDoc, query, orderBy, where, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { celebrar, limpiarVictoria } from "./juego/efectos.js"; // sonidos y celebración
import { abrirChat } from "./social/chat.js"; // chat de texto y notas de voz
import { abrirVoz } from "./social/voz.js"; // voz en vivo (WebRTC)
import { iniciarCuenta, reservarNombre } from "./jugador/cuenta.js"; // nombre único, historial y mesa activa
import { montarAcceso, esperarRegistro } from "./jugador/sesion.js"; // acceso a la cuenta
import "./juego/mejoras.js"; // suspenso, reparto automático y victoria
import { iniciarTienda, abrirRegalos } from "./tienda/tienda.js"; // accesorios y bebidas
import "./tienda/temas.js"; // colecciones de héroes y piratas
import "./social/novedades.js"; // marcos, dorsos y Spotify
import "./social/youtube.js"; // reproductor de YouTube
import { resumen, verPerfil, avisarVisita } from "./jugador/perfil.js"; // perfil de compañeros
import { imagenMascota, iniciarMascotas } from "./tienda/mascotas.js"; // gatos y crupier Aby
import { montarInvitado, iniciarExtras } from "./jugador/extras.js"; // diseño, invitado y Misha

const app = initializeApp({
  apiKey: "AIzaSyBkGo9d_9tb_1psGy6C-2EXJ0OZh1Tmx64",
  authDomain: "poker-friends-f749f.firebaseapp.com",
  projectId: "poker-friends-f749f",
  storageBucket: "poker-friends-f749f.firebasestorage.app",
  messagingSenderId: "898771354971",
  appId: "1:898771354971:web:60481b7c813ea36c69c67e"
});
const auth = getAuth(app), db = getFirestore(app);

// ---------- Utilidades ----------
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); // evita inyectar HTML
const mostrar = p => ['login', 'lobby', 'mesa'].forEach(x => $(x).hidden = x != p);
const avisar = e => alert(e.message || e);
const nombreDe = u => (usuario && u.uid == usuario.uid && perfil?.nombre) || u.displayName || (u.email || 'Jugador').split('@')[0];

let usuario, codigo, esHost = false, m = null; // m = estado de la mesa
let misCartas = [], mazo = [], manosMem = {}, cola = Promise.resolve();
const TIEMPO = 25000; // 25 s por turno
let armado, reloj, visto, inicio = 0, enviado, previa = '', tope = 0, manoPrevia;
const refMesa = () => doc(db, 'mesas', codigo);

// ---------- Inicio de sesión ----------
montarAcceso(auth); // botones de Google, entrar y crear cuenta (sesion.js)
montarInvitado(auth);
$('btnSalirCuenta').onclick = () => signOut(auth);
let saliendo = false;
$('btnSalir').onclick = async () => { // al salir, tus fichas vuelven a tu bolsa
  if (saliendo) return;
  const yo = m && m.jugadores.find(j => j.uid == usuario.uid);
  if (perfil.pendiente?.mesa == codigo && !(yo && yo.fichas > 0)) { // pagaste y aún no te sentaban
    saliendo = true;
    await devolverPendiente().catch(avisar);
    return location.reload();
  }
  if (!yo) return location.reload();
  const fichas = Math.max(0, yo.fichas) + (yo.extra || 0) + (enCamino && yo.rid !== enCamino.rid ? enCamino.monto : 0), mano = m.mano; // se guardan ANTES de salir
  const enJuego = m.estado == 'mano' && yo.total > 0, neto = yo.fichas - (yo.inicio ?? yo.fichas);
  const aviso = esHost && m.estado == 'mano' ? '\nOjo: eres el crupier y la mano quedará detenida.' : '';
  if (!confirm(`Al salir recuperas ${fichas} monedas. ¿Salir de la mesa?${aviso}`)) return;
  saliendo = true;
  try {
    if (esHost) {
      const tarea = cola.then(() => procesar({ data: () => ({ tipo: 'salir', uid: usuario.uid }) }));
      cola = tarea.catch(console.error);
      await tarea;
    } else await enviar('salir');
    perfil.monedas += fichas; perfil.enMesa = null;
    if (enJuego) { perfil.ultimaMano = codigo + ':' + mano; perfil.neto = (perfil.neto || 0) + neto; }
    await guardarPerfil();
    if (enJuego) await anotar('mano', neto, { mano, saldo: fichas });
    if (fichas > 0) await anotar('salida', fichas);
    location.reload();
  } catch (e) { saliendo = false; avisar(e); }
};
onAuthStateChanged(auth, u => {
  usuario = u;
  if (u) { $('saludo').textContent = 'Hola, ' + nombreDe(u); mostrar('lobby'); cargarPerfil().catch(avisar); } else mostrar('login');
});

// ---------- Lobby ----------
const estilo = () => ({ marco: perfil.marco || '', dorso: perfil.dorso || '', mascota: perfil.mascota || '', ficha: resumen(perfil) });
const MAXIMO = 9; // jugadores por mesa
const sentadosDe = d => d.jugadores.filter(j => !j.salio).length;
const MINIMO = 50; // entrada estándar y mínima
const entradaDe = t => t?.entrada || 2000; // las mesas antiguas eran de 2000
const ciegaGrande = t => 2 * Math.max(1, Math.floor(entradaDe(t) / 200));
const nuevoJugador = (u, avatar = '', fichas = MINIMO) => ({ uid: u.uid, nombre: nombreDe(u), avatar, foto: u.photoURL || '', marco: '', dorso: '', fichas, ronda: 0, total: 0, doblado: true, allin: false, actuo: false });

$('btnCrear').onclick = async () => {
  try {
    const monto = Math.floor(+($('montoMesa')?.value ?? MINIMO));
    if (!(monto >= MINIMO && monto <= perfil.monedas)) return alert(`La entrada debe ser de al menos ${MINIMO} y no mayor que tu saldo (${perfil.monedas}).`);
    codigo = Math.random().toString(36).slice(2, 7).toUpperCase();
    esHost = true;
    if (!await pagarEntrada(monto)) return;
    await setDoc(refMesa(), { anfitrion: usuario.uid, entrada: monto, estado: 'espera', fase: '', jugadores: [{ ...nuevoJugador(usuario, perfil.avatar, monto), ...estilo() }],
      comunitarias: [], reveladas: {}, bote: 0, apuesta: 0, turno: -1, boton: -1, mensaje: `Mesa de ${monto} fichas. Comparte el código con tus amigos.` });
    entrar();
  } catch (e) { avisar(e); }
};

$('btnUnirse').onclick = async () => {
  try {
    codigo = $('codigo').value.trim().toUpperCase();
    const s = await getDoc(refMesa());
    if (!s.exists()) return alert('Esa mesa no existe. Revisa el código.');
    await devolverPendiente(); // recupera un pago anterior que quedó en el aire
    const d = s.data(), yaEsta = d.jugadores.some(j => j.uid == usuario.uid && !j.salio);
    if (d.cerrada && d.anfitrion != usuario.uid) return alert('El creador salió de esta mesa. Pide que creen una nueva.');
    if (!yaEsta && sentadosDe(d) >= MAXIMO) return alert(`La mesa está llena (${MAXIMO} jugadores). No puede entrar nadie más.`);
    esHost = s.data().anfitrion == usuario.uid; // si el anfitrión recarga, vuelve a ser crupier
    // solo no pagas si tu bolsa dice que sigues sentado en esta mesa y aún tienes fichas
    const sentado = perfil.enMesa == codigo && s.data().jugadores.some(j => j.uid == usuario.uid && j.fichas > 0);
    const costo = entradaDe(s.data());
    if (!sentado && !(confirm(`La entrada es de ${costo} fichas. ¿Sentarte?`) && await pagarEntrada(costo))) return;
    // se envía siempre, para actualizar la foto si ya estabas en la mesa
    await addDoc(collection(refMesa(), 'acciones'), { tipo: 'unirse', uid: usuario.uid, nombre: nombreDe(usuario), avatar: perfil.avatar, foto: usuario.photoURL || '', entrada: !sentado, ...estilo(), ts: serverTimestamp() });
    entrar();
  } catch (e) { avisar(e); }
};

function entrar() {
  mostrar('mesa');
  abrirChat(db, codigo, usuario, nombreDe(usuario), alEscribir);
  abrirVoz(db, codigo, usuario, nombreDe(usuario));
  onSnapshot(refMesa(), s => { m = s.data(); render(); });
  onSnapshot(doc(refMesa(), 'manos', usuario.uid), s => { misCartas = s.exists() ? s.data().cartas : []; render(); });
  if (esHost) // solo el anfitrión procesa las acciones, una por una y en orden
    onSnapshot(query(collection(refMesa(), 'acciones'), orderBy('ts')), s =>
      s.docChanges().forEach(c => { if (c.type == 'added') cola = cola.then(() => procesar(c.doc)).catch(console.error); }));
}

// ---------- Acciones del jugador ----------
function enviar(tipo, monto = 0) {
  if (['subir', 'igualar', 'retirarse'].includes(tipo)) { // forma de juego (igualar sin deuda es "pasar")
    const gratis = tipo == 'igualar' && m.apuesta <= yoMismo().ronda;
    if (!gratis) { perfil.stats ||= {}; perfil.stats[tipo] = (perfil.stats[tipo] || 0) + 1; }
  }
  if (tipo != 'salir' && tipo != 'prorroga') { enviado = m.jugada; $('acciones').hidden = true; } // evita el doble envío
  return addDoc(collection(refMesa(), 'acciones'), { tipo, monto, uid: usuario.uid, ts: serverTimestamp() })
    .catch(e => { enviado = null; render(); avisar(e); });
}
// El monto de la barra son las fichas que vas a poner en esta jugada
let preparada, previos = {}, manoFichas, celebrado;
const yoMismo = () => m.jugadores.find(x => x.uid == usuario.uid);
const limites = j => ({ min: Math.min(m.apuesta - j.ronda + ciegaGrande(m), j.fichas), max: j.fichas });
function revisar() {
  const { min, max } = limites(yoMismo()), v = Math.floor(+$('montoSubir').value), ok = v >= min && v <= max;
  $('barra').value = v;
  $('btnSubir').disabled = !ok;
  $('btnSubir').textContent = ok ? (v == max ? 'All-in ' : 'Subir ') + v : 'Subir';
  $('rango').textContent = ok ? '' : `Mín. ${min}, máx. ${max}`;
}
function poner(v) {
  const { min, max } = limites(yoMismo());
  $('montoSubir').value = Math.max(min, Math.min(Math.round(v), max));
  revisar();
}
function subir() {
  if ($('btnSubir').disabled) return;
  enviar('subir', yoMismo().ronda + Math.floor(+$('montoSubir').value));
}
function volar(x, y) { // fichas: jugador -> centro -> crupier
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let k = 0; k < 4; k++) {
    const f = document.createElement('span');
    f.className = 'ficha voladora';
    document.querySelector('.mesaWrap').append(f);
    f.animate([{ left: x + '%', top: y + '%' }, { left: '50%', top: '56%', offset: .6 }, { left: '50%', top: '27%' }],
      { duration: 900, delay: k * 90, easing: 'ease-in-out', fill: 'both' }).onfinish = () => f.remove();
  }
}
$('btnRetirarse').onclick = () => enviar('retirarse');
$('btnIgualar').onclick = () => enviar('igualar');
$('btnSubir').onclick = subir;
$('montoSubir').oninput = revisar;
$('barra').oninput = e => poner(+e.target.value);
$('btnMenos').onclick = () => poner(+$('montoSubir').value - ciegaGrande(m));
$('btnMas').onclick = () => poner(+$('montoSubir').value + ciegaGrande(m));
$('montoSubir').onkeydown = e => { if (e.key == 'Enter') subir(); };
$('previas').onclick = e => { // jugada marcada antes de tu turno
  const b = e.target.closest('button'); if (!b) return;
  previa = previa == b.dataset.p ? '' : b.dataset.p; tope = m.apuesta; render();
};
$('btnIniciar').onclick = () => { cola = cola.then(iniciarMano).catch(avisar); };

// ---------- Cartas: 0..51 -> valor = c % 13 + 2 (2..14), palo = c / 13 ----------
const FIGURAS = { // J, Q y K: gorro con pluma, tiara y corona
  J: '<path d="M4 18Q5 8 14 9q6 1 6 9zM13 9q1-7 9-7-2 7-9 7z"/><path d="M3 19h18v3H3z"/>',
  Q: '<path d="M3 18l2-9 4 5 3-9 3 9 4-5 2 9z"/><circle cx="5" cy="7" r="2"/><circle cx="12" cy="3" r="2"/><circle cx="19" cy="7" r="2"/><path d="M3 19h18v3H3z"/>',
  K: '<path d="M11 1h2v2h2v2h-2v3h-2V5H9V3h2zM3 18L2 8l6 4 4-4 4 4 6-4-1 10z"/><path d="M3 19h18v3H3z"/>'
};
const carta = (c, chica) => {
  const r = '23456789TJQKA'[c % 13].replace('T', '10'), p = '♠♥♦♣'[c / 13 | 0];
  const centro = FIGURAS[r] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${FIGURAS[r]}</svg>` : `<em>${p}</em>`;
  return `<span class="carta ${chica ? 'chica' : ''} ${p == '♥' || p == '♦' ? 'roja' : ''} ${FIGURAS[r] ? 'figura' : ''} ${r == 'A' ? 'as' : ''}"><i>${r}<br>${p}</i>${centro}<i class="abajo">${r}<br>${p}</i></span>`;
};

function barajar() {
  const b = [...Array(52).keys()], r = new Uint32Array(1);
  for (let i = 51; i > 0; i--) { crypto.getRandomValues(r); const j = r[0] % (i + 1); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

// ---------- Evaluador de manos (mejor combinación de 5 entre 7 cartas) ----------
const NOMBRES = ['carta alta', 'pareja', 'doble pareja', 'trío', 'escalera', 'color', 'full house', 'póker', 'escalera de color'];
function evaluar5(c) {
  const v = c.map(x => x % 13 + 2).sort((a, b) => b - a);
  const color = c.every(x => (x / 13 | 0) == (c[0] / 13 | 0));
  const g = {}; v.forEach(x => g[x] = (g[x] || 0) + 1);
  const grupos = Object.entries(g).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const rangos = grupos.map(x => x[1]), forma = grupos.map(x => x[0]).join('');
  let alta = 0; // carta más alta de la escalera (si hay)
  if (rangos.length == 5 && v[0] - v[4] == 4) alta = v[0];
  else if (v.join() == '14,5,4,3,2') alta = 5;
  const cat = alta && color ? 8 : forma == '41' ? 7 : forma == '32' ? 6 : color ? 5 : alta ? 4 : forma == '311' ? 3 : forma == '221' ? 2 : forma == '2111' ? 1 : 0;
  return [cat, ...(alta ? [alta] : rangos)];
}
const comparar = (a, b) => { for (let i = 0; i < 6; i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
function mejorMano(c) { // va quitando una carta hasta quedar en 5
  if (c.length == 5) return evaluar5(c);
  let mejor = null;
  c.forEach((_, i) => { const p = mejorMano(c.filter((_, x) => x != i)); if (!mejor || comparar(p, mejor) > 0) mejor = p; });
  return mejor;
}

// ---------- Motor del juego (solo corre en el navegador del anfitrión) ----------
const publicar = () => {
  m.bote = m.jugadores.reduce((s, j) => s + j.total, 0);
  if (m.estado == 'mano' && m.jugada !== armado) { // turno nuevo: arranca el reloj
    const n = armado = m.jugada;
    clearTimeout(reloj);
    reloj = setTimeout(() => { cola = cola.then(() => vencer(n)).catch(console.error); }, TIEMPO + 1000);
  }
  return setDoc(refMesa(), m);
};
function vencer(n) { // sin respuesta: pasa si es gratis; si hay que pagar, se retira
  if (m.estado != 'mano' || m.jugada !== n) return;
  const j = m.jugadores[m.turno];
  // se permite un solo "pasar" por tiempo en cada mano; a la segunda vez queda fuera
  const fuera = j.ronda < m.apuesta || j.vencido;
  j.vencido = true;
  m.aviso = { mano: m.mano, texto: `⏰ ${j.nombre} agotó su tiempo y ${fuera ? 'queda fuera de la mano' : 'pasa'}` };
  return jugar({ uid: j.uid, tipo: fuera ? 'retirarse' : 'igualar' });
}
const siguiente = (desde, ok = j => !j.doblado && !j.allin) => {
  const n = m.jugadores.length;
  for (let k = 1; k <= n; k++) { const i = ((desde + k) % n + n) % n; if (ok(m.jugadores[i])) return i; }
  return -1;
};
function apostar(i, monto) {
  const j = m.jugadores[i]; monto = Math.max(0, Math.min(monto, j.fichas));
  j.fichas -= monto; j.ronda += monto; j.total += monto;
  if (j.fichas == 0) j.allin = true;
}

async function procesar(d) {
  while (!m) await new Promise(r => setTimeout(r, 200));
  const a = d.data();
  try {
    if (a.tipo == 'unirse') {
      const ya = m.jugadores.find(j => j.uid == a.uid);
      if ((!ya || ya.salio) && sentadosDe(m) >= MAXIMO) return; // mesa llena
      if (ya) ya.salio = false;
      if (a.uid == m.anfitrion) m.cerrada = false;
      if (ya) { // ya estaba sentado: se actualiza y, si pagó de nuevo, recibe sus fichas
        Object.assign(ya, { nombre: a.nombre || ya.nombre, avatar: a.avatar || '', foto: a.foto || '' });
        if (a.entrada) ya.fichas = entradaDe(m);
      } else m.jugadores.push(nuevoJugador({ uid: a.uid, displayName: a.nombre, photoURL: a.foto }, a.avatar, entradaDe(m)));
      Object.assign(m.jugadores.find(j => j.uid == a.uid), { marco: a.marco || '', dorso: a.dorso || '', mascota: a.mascota || '', ficha: a.ficha || null });
      await publicar();
    } else if (a.tipo == 'regalo') { // bebida enviada a otro jugador
      m.regalo = { n: Date.now(), de: a.uid, para: a.para, emoji: a.emoji, nombre: a.nombre };
      await publicar();
    } else if (a.tipo == 'mostrar') { // el ganador sin rivales elige si enseña sus cartas
      if (m.decide == a.uid) {
        if (a.monto) m.reveladas[a.uid] = manosMem[a.uid];
        m.decide = '';
        await publicar();
      }
    } else if (a.tipo == 'propina') {
      const quien = m.jugadores.find(j => j.uid == a.uid)?.nombre || 'Un jugador';
      m.regalo = { n: Date.now(), de: a.uid, para: 'crupier', emoji: '💵' };
      m.mensaje = `💛 Aby agradece ${+a.monto} de propina a ${quien}`;
      await publicar();
    } else if (a.tipo == 'ficha') { // estadísticas al día
      const j = m.jugadores.find(x => x.uid == a.uid);
      if (j) { j.ficha = a.ficha; await publicar(); }
    } else if (a.tipo == 'visita') { // alguien miró el perfil de un compañero
      const quien = m.jugadores.find(j => j.uid == a.uid);
      if (quien) { m.visita = { n: Date.now(), para: a.para, nombre: quien.nombre }; await publicar(); }
    } else if (a.tipo == 'musica') { // canción compartida con toda la mesa
      m.musica = { n: Date.now(), enlace: a.enlace, nombre: m.jugadores.find(j => j.uid == a.uid)?.nombre || 'Un jugador' };
      await publicar();
    } else if (a.tipo == 'recarga') { // entre manos se suma; si hay una en curso, entra en la siguiente
      const j = m.jugadores.find(x => x.uid == a.uid);
      if (j && !j.salio) {
        // solo si hay una mano en juego se guarda para la siguiente
        if (m.estado == 'mano') j.extra = (j.extra || 0) + entradaDe(m);
        else {
          j.fichas += entradaDe(m);
          if (j.antes !== undefined) j.antes += entradaDe(m);
        }
        j.rid = a.rid;
        await publicar();
      }
    } else if (a.tipo == 'escucha') {
      const j = m.jugadores.find(x => x.uid == a.uid);
      if (j && !j.salio) { j.escucha = !!a.on; await publicar(); }
    } else if (a.tipo == 'salir') { // el jugador se va: se retira y queda en 0
      const j = m.jugadores.find(x => x.uid == a.uid);
      if (j && m.estado == 'mano' && m.jugadores[m.turno] == j) await jugar({ uid: a.uid, tipo: 'retirarse' });
      if (j) { j.doblado = true; j.fichas = 0; j.extra = 0; j.escucha = false; j.salio = true; }
      if (a.uid == m.anfitrion) m.cerrada = true;
      if (m.estado == 'mano' && m.jugadores.filter(x => !x.doblado).length == 1) showdown();
      await publicar();
    } else if (a.tipo == 'prorroga') { // está escribiendo en el chat: se reinicia su reloj (una vez por turno)
      const claveTurno = `${m.mano}-${m.fase}-${m.turno}`;
      if (m.estado == 'mano' && m.jugadores[m.turno]?.uid == a.uid && m.prorroga !== claveTurno) { m.prorroga = claveTurno; m.jugada = (m.jugada || 0) + 1; await publicar(); }
    } else if (m.estado == 'mano') await jugar(a);
  } finally { if (d.ref) await deleteDoc(d.ref); }
}

async function iniciarMano() {
  m.jugadores.forEach(j => { j.fichas += j.extra || 0; j.extra = 0; }); // recargas pedidas durante la mano
  m.boton = m.jugadores.slice(0, m.boton + 1).filter(j => !j.salio).length - 1;
  m.jugadores = m.jugadores.filter(j => !j.salio); // los que se fueron dejan la mesa
  if (m.jugadores.filter(j => j.fichas > 0).length < 2) return alert('Se necesitan al menos 2 jugadores con fichas.');
  m.jugadores.forEach(j => { j.ronda = 0; j.total = 0; j.allin = false; j.actuo = false; j.doblado = j.fichas <= 0; j.inicio = j.fichas; j.vencido = false; });
  mazo = barajar(); manosMem = {}; m.comunitarias = []; m.reveladas = {}; m.fase = 'preflop'; m.estado = 'mano';
  m.mano = (m.mano || 0) + 1; m.jugada = (m.jugada || 0) + 1;
  m.boton = siguiente(m.boton);
  const sb = siguiente(m.boton), bb = siguiente(sb);
  const grande = ciegaGrande(m);
  apostar(sb, grande / 2); apostar(bb, grande); m.apuesta = grande;
  for (const j of m.jugadores.filter(j => !j.doblado)) { // 2 cartas en un documento privado
    manosMem[j.uid] = mazo.splice(0, 2);
    await setDoc(doc(refMesa(), 'manos', j.uid), { cartas: manosMem[j.uid] });
  }
  m.turno = siguiente(bb);
  m.mensaje = `Nueva mano. Ciegas ${grande / 2} / ${grande}.`;
  m.ganadores = [];
  m.decide = '';
  if (m.turno < 0) return avanzar();
  await publicar();
}

async function jugar(a) {
  const i = m.jugadores.findIndex(j => j.uid == a.uid), j = m.jugadores[i];
  if (i != m.turno) return; // ignora acciones fuera de turno
  if (a.tipo == 'retirarse') j.doblado = true;
  else if (a.tipo == 'igualar') apostar(i, m.apuesta - j.ronda);
  else if (a.tipo == 'subir') {
    const hasta = Math.min(Math.max(+a.monto || 0, m.apuesta + ciegaGrande(m)), j.ronda + j.fichas); // mínimo: una ciega grande
    apostar(i, hasta - j.ronda);
    if (j.ronda > m.apuesta) { m.apuesta = j.ronda; m.jugadores.forEach(o => o.actuo = false); }
  }
  j.actuo = true;
  m.jugada = (m.jugada || 0) + 1;
  m.mensaje = '';
  await avanzar();
}

async function avanzar() {
  const vivos = m.jugadores.filter(j => !j.doblado);
  if (vivos.length == 1) showdown();
  else {
    const pend = vivos.filter(j => !j.allin && (!j.actuo || j.ronda < m.apuesta));
    if (pend.length) m.turno = siguiente(m.turno, j => pend.includes(j)); else cerrarRonda();
  }
  await publicar();
}

function cerrarRonda() {
  m.jugadores.forEach(j => { j.ronda = 0; j.actuo = false; }); m.apuesta = 0;
  const fases = ['preflop', 'flop', 'turn', 'river'], k = fases.indexOf(m.fase) + 1;
  if (k >= 4) return showdown();
  m.fase = fases[k]; m.comunitarias.push(...mazo.splice(0, k == 1 ? 3 : 1));
  if (m.jugadores.filter(j => !j.doblado && !j.allin).length < 2) return cerrarRonda(); // todos all-in
  m.turno = siguiente(m.boton);
}

// Valores que deciden la mano, en orden de importancia (ej.: Q, A, 9, 7)
const detalle = puntos => puntos.slice(1).map(v => '23456789TJQKA'[v - 2].replace('T', '10')).join(', ');

function showdown() { // reparte el bote principal y los secundarios (all-in)
  const vivos = m.jugadores.filter(j => !j.doblado), pts = {}, txt = [];
  m.jugadores.forEach(j => j.antes = j.fichas);
  m.decide = vivos.length == 1 && manosMem[vivos[0].uid] ? vivos[0].uid : '';
  if (m.decide) { // 7 segundos para elegir
    const n = m.mano;
    setTimeout(() => { cola = cola.then(() => { if (m.mano === n && m.decide) { m.decide = ''; return publicar(); } }).catch(console.error); }, 7000);
  }
  if (vivos.length > 1) vivos.forEach(j => { pts[j.uid] = mejorMano([...manosMem[j.uid], ...m.comunitarias]); m.reveladas[j.uid] = manosMem[j.uid]; });
  let previo = 0;
  const premios = {};
  const niveles = [...new Set(vivos.map(j => j.total))].sort((a, b) => a - b);
  for (const nivel of niveles) {
    // el último bote recoge también lo que apostaron de más quienes se retiraron
    const limite = nivel === niveles.at(-1) ? Infinity : nivel;
    const pozo = m.jugadores.reduce((s, j) => s + Math.min(j.total, limite) - Math.min(j.total, previo), 0);
    const elegibles = vivos.filter(j => j.total >= nivel);
    const top = vivos.length > 1 ? elegibles.map(j => pts[j.uid]).reduce((a, b) => comparar(a, b) >= 0 ? a : b) : null;
    const gan = top ? elegibles.filter(j => comparar(pts[j.uid], top) == 0) : elegibles;
    gan.forEach((j, i) => j.fichas += Math.floor(pozo / gan.length) + (i == 0 ? pozo % gan.length : 0));
    txt.push(elegibles.length == 1 && vivos.length > 1 // fichas que nadie pudo igualar: se devuelven
      ? `${gan[0].nombre} recupera ${pozo} (apuesta no igualada)`
      : `${gan.map(j => j.nombre).join(' y ')} ${gan.length > 1 ? 'empatan y se reparten' : 'gana'} ${pozo}` + (top ? ` con ${NOMBRES[top[0]]} (${detalle(top)})` : ''));
    if (vivos.length == 1 || m.jugadores.filter(j => j.total > previo).length > 1) // no contar devoluciones
      gan.forEach((j, i) => {
        const g = premios[j.uid] ||= { uid: j.uid, nombre: j.nombre, monto: 0, mano: top ? 'con ' + NOMBRES[top[0]] : '(los demás se retiraron)' };
        g.monto += Math.floor(pozo / gan.length) + (i == 0 ? pozo % gan.length : 0);
      });
    previo = nivel;
  }
  m.ganadores = Object.values(premios);
  m.estado = 'fin'; m.fase = 'showdown'; m.turno = -1; m.mensaje = txt.join(' · ');
}

// ---------- Pantalla de la mesa ----------
const colorDe = n => `hsl(${[...n].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 360} 55% 40%)`; // color único por nombre
const dorso = j => `<span class="carta dorso chica ${j.dorso ? 'd-' + esc(j.dorso) : ''}"></span>`;
let regaloVisto, musicaVista, visitaVista;
function mostrarRegalo(g, lugar) { // la bebida viaja de un asiento al otro
  const de = lugar[g.de], para = lugar[g.para];
  if (!de || !para) return;
  const e = document.createElement('span');
  e.className = 'regaloVuelo'; e.textContent = g.emoji; e.style.position = 'absolute';
  document.querySelector('.mesaWrap').append(e);
  e.animate([{ left: de.x + '%', top: de.y + '%' }, { left: para.x + '%', top: para.y + '%' }],
    { duration: 1200, easing: 'ease-in-out', fill: 'both' }).onfinish = () => setTimeout(() => e.remove(), g.para == 'crupier' ? 4000 : 45000);
}

function describirMano(cartas) {
  if (cartas.length == 2) return cartas[0] % 13 == cartas[1] % 13 ? 'Pareja' : 'Carta alta';
  const nombre = NOMBRES[mejorMano(cartas)[0]];
  return nombre[0].toUpperCase() + nombre.slice(1);
}

// Al terminar la mano: primero la mesa (3, 1, 1), luego cada jugador en orden y al final el ganador
let vistas, show = { mano: null };
function etapa() {
  const total = m.comunitarias.length;
  if (m.estado != 'fin') { if (m.estado == 'mano') vistas = total; return { comunes: total, abiertas: [], listo: false }; }
  if (m.decide) return { comunes: total, abiertas: [], listo: false };
  if (show.mano !== m.mano) {
    const n = m.jugadores.length;
    const orden = m.jugadores.map((_, i) => m.jugadores[(m.boton + 1 + i) % n].uid).filter(u => m.reveladas[u]);
    let c = vistas ?? total, ms = 0;
    const tablero = [], manos = [], desde = c;
    while (c < total) { ms += c < 3 ? 900 : 1900; c = c < 3 ? Math.min(3, total) : c + 1; tablero.push([ms, c]); }
    orden.forEach(u => { ms += 1400; manos.push([ms, u]); });
    const fin = vistas === undefined || !ms ? 0 : ms + 1200;
    show = { mano: m.mano, t0: Date.now(), desde, tablero, manos, fin };
    if (fin) [...tablero, ...manos, [fin]].forEach(([cuando]) => setTimeout(render, cuando + 30));
  }
  const pasado = Date.now() - show.t0, listo = pasado >= show.fin;
  const comunes = listo ? total : show.tablero.reduce((c, [ms, k]) => pasado >= ms ? k : c, show.desde);
  const abiertas = show.manos.filter(([ms]) => listo || pasado >= ms).map(x => x[1]);
  if (listo) abiertas.push(...Object.keys(m.reveladas));
  return { comunes, abiertas, listo };
}

function render() {
  if (!m) return;
  const e = etapa(), fin = m.estado == 'fin';
  if (m.jugada !== visto) { visto = m.jugada; inicio = Date.now(); }
  if (m.mano !== manoPrevia) { manoPrevia = m.mano; previa = ''; }
  if (previa == 'igualar' && m.apuesta > tope) previa = ''; // si subieron, no igualar a ciegas
  $('codigoMesa').textContent = `${codigo} · ${sentadosDe(m)}/${MAXIMO}`;
  $('bote').textContent = m.bote;
  const quien = m.decide && m.jugadores.find(j => j.uid == m.decide)?.nombre;
  $('mensaje').textContent = m.decide ? `⏳ ${quien} está decidiendo si mostrará sus cartas…` : fin && !e.listo ? 'Mostrando cartas…' : m.mensaje || '';
  $('decidir').hidden = !(fin && m.decide == usuario.uid);
  avisoMano.hidden = !(m.aviso && m.aviso.mano === m.mano);
  avisoMano.textContent = m.aviso?.texto || '';
  $('comunes').innerHTML = m.comunitarias.slice(0, e.comunes).map(c => carta(c)).join('');

  // Asientos en óvalo: yo siempre abajo
  const sentados = m.jugadores.filter(j => !j.salio), n = sentados.length, yo = Math.max(0, sentados.findIndex(j => j.uid == usuario.uid));
  let asientos = '', apuestas = '';
  const lugar = {};
  if (m.mano !== manoFichas) { manoFichas = m.mano; previos = {}; }
  sentados.forEach((j, k) => {
    const i = m.jugadores.indexOf(j);
    let giro = ((k - yo + n) % n) * 360 / n;
    if (giro > 180) giro -= 360;
    const ang = (90 + giro * .75) * Math.PI / 180; // deja libre arriba para la crupier
    const x = 50 + 43 * Math.cos(ang), y = 50 + 40 * Math.sin(ang);
    lugar[j.uid] = { x, y };
    if (j.total > (previos[j.uid] || 0)) volar(x, y);
    previos[j.uid] = j.total;
    const enMano = !j.doblado && (m.estado == 'mano' || (fin && !e.listo)), rev = (!fin || e.abiertas.includes(j.uid)) && m.reveladas[j.uid];
    const cartasAsiento = rev ? rev.map(c => carta(c, true)).join('') : (enMano && j.uid != usuario.uid ? dorso(j).repeat(2) : '');
    const etiqueta = j.allin ? '<em class="etiqueta">ALL-IN</em>' : (j.doblado && m.estado == 'mano' ? '<em class="etiqueta gris">Fuera</em>' : '');
    const barra = i == m.turno ? `<i class="reloj" style="animation-delay:-${Date.now() - inicio}ms"></i>` : '';
    const gano = fin && e.listo && m.ganadores?.some(g => g.uid == j.uid);
    asientos += `<div data-uid="${esc(j.uid)}" class="asiento ${gano ? 'ganador' : ''} ${i == m.turno ? 'turno' : ''} ${j.doblado && m.estado == 'mano' ? 'fuera' : ''}" style="left:${x}%;top:${y}%">
      <div class="cartasAsiento">${cartasAsiento}</div>
      <div class="avatar ${j.marco ? 'marco-' + esc(j.marco) : ''}" style="background:${colorDe(j.nombre)}">${avatarHtml(j.avatar, j.foto, j.nombre)}${i == m.boton ? '<b class="dealer">D</b>' : ''}</div>
      <div class="placa"><span>${esc(j.nombre)}</span><strong>${fin && !e.listo ? j.antes ?? j.fichas : j.fichas}${j.extra ? ` +${j.extra}` : ''}</strong></div>${j.escucha ? '<span class="oyente" title="Escuchando música">🎧</span>' : ''}${barra}${etiqueta}${j.mascota ? `<img class="mascota" src="${imagenMascota(j.mascota)}" alt="">` : ''}</div>`;
    if (j.ronda) apuestas += `<div class="apuesta" style="left:${50 + (x - 50) * .55}%;top:${50 + (y - 50) * .55}%">${j.ronda}</div>`;
  });
  $('jugadores').innerHTML = asientos + apuestas;
  lugar.crupier = { x: 50, y: 20 };
  if (m.musica && m.musica.n !== musicaVista) { // también la recibe quien llega después
    musicaVista = m.musica.n;
    dispatchEvent(new CustomEvent('spotify-mesa', { detail: m.musica }));
  }
  const nVisita = m.visita?.n || 0; // solo le avisa a quien fue visitado
  if (visitaVista !== undefined && nVisita && nVisita !== visitaVista && m.visita.para === usuario.uid) avisarVisita(m.visita.nombre);
  visitaVista = nVisita;
  const nRegalo = m.regalo?.n || 0;
  if (regaloVisto !== undefined && nRegalo && nRegalo !== regaloVisto) mostrarRegalo(m.regalo, lugar);
  regaloVisto = nRegalo;
  if (m.estado == 'mano') limpiarVictoria();
  else if (fin && e.listo && m.ganadores?.length && celebrado !== m.mano) {
    celebrado = m.mano;
    celebrar(m.ganadores.map(g => ({ ...g, ...lugar[g.uid] })));
  }

  // Panel inferior
  $('misCartas').innerHTML = misCartas.map(c => carta(c)).join('');
  $('manoActual').textContent = m.estado != 'espera' && misCartas.length ? 'Tu jugada: ' + describirMano([...misCartas, ...m.comunitarias.slice(0, e.comunes)]) : '';
  const t = m.jugadores[m.turno], miTurno = m.estado == 'mano' && t && t.uid == usuario.uid;
  const yoJ = m.jugadores.find(j => j.uid == usuario.uid);
  if (enCamino && yoJ?.rid === enCamino.rid) enCamino = null;
  botonFichas.hidden = !(yoJ && yoJ.fichas > 0);
  botonFichas.disabled = !!enCamino;
  botonFichas.textContent = `➕ ${entradaDe(m)} fichas`;
  dispatchEvent(new CustomEvent('spotify-oyentes', { detail: m.jugadores.filter(j => j.escucha && !j.salio).map(j => j.nombre).join(', ') }));
  if (!saliendo && perfil?.pendiente?.mesa == codigo) {
    if (yoJ && yoJ.fichas > 0 && !yoJ.salio) { perfil.pendiente = null; guardarPerfil(); } // ya estás sentado
    else if (!yoJ && sentadosDe(m) >= MAXIMO) {
      saliendo = true;
      devolverPendiente().then(() => { alert('La mesa se llenó. Te devolvimos tus fichas.'); location.reload(); });
    }
  }
  if (miTurno && previa && enviado !== m.jugada) { // ejecuta la jugada marcada
    const p = previa; previa = '';
    if (p == 'allin') enviar('subir', 999999);
    else enviar(p == 'pasar' && m.apuesta > t.ronda ? 'retirarse' : 'igualar');
  }
  $('acciones').hidden = !miTurno || enviado === m.jugada;
  $('previas').hidden = !(m.estado == 'mano' && !miTurno && yoJ && !yoJ.doblado && !yoJ.allin);
  [...$('previas').children].forEach(b => b.classList.toggle('marcado', b.dataset.p == previa));
  if (miTurno) {
    const falta = m.apuesta - t.ronda;
    $('btnIgualar').textContent = falta > 0 ? 'Igualar ' + Math.min(falta, t.fichas) : 'Pasar';
    const { min, max } = limites(t);
    $('barra').min = min; $('barra').max = max;
    if (preparada !== m.jugada) { preparada = m.jugada; poner(min); } else revisar();
  }
  // Recarga en la misma mesa y registro de cada mano en tu historial
  $('btnRecomprar').hidden = !(yoJ && yoJ.fichas <= 0 && ((m.estado != 'mano' && (!fin || e.listo)) || yoJ.doblado));
  if (yoJ?.extra) $('btnRecomprar').hidden = true;
  $('btnRecomprar').textContent = `Recargar ${entradaDe(m)} fichas`;
  if (!saliendo && fin && e.listo && yoJ && yoJ.total > 0 && perfil && perfil.ultimaMano !== codigo + ':' + m.mano) {
    const neto = yoJ.fichas - (yoJ.inicio ?? yoJ.fichas);
    perfil.ultimaMano = codigo + ':' + m.mano; perfil.neto = (perfil.neto || 0) + neto;
    perfil.stats ||= {};
    perfil.stats.manos = (perfil.stats.manos || 0) + 1;
    perfil.stats.maxGanancia = Math.max(perfil.stats.maxGanancia || 0, neto);
    perfil.stats.maxPerdida = Math.min(perfil.stats.maxPerdida || 0, neto);
    if (m.ganadores?.some(g => g.uid == usuario.uid)) perfil.stats.ganadas = (perfil.stats.ganadas || 0) + 1;
    guardarPerfil(); anotar('mano', neto, { mano: m.mano, saldo: yoJ.fichas });
    addDoc(collection(refMesa(), 'acciones'), { tipo: 'ficha', uid: usuario.uid, ficha: resumen(perfil), ts: serverTimestamp() }).catch(console.error);
  }
  $('btnIniciar').hidden = !(esHost && m.estado != 'mano' && (!fin || e.listo) && m.jugadores.filter(j => j.fichas + (j.extra || 0) > 0).length > 1);
}

// ---------- Otros botones ----------
const faltaPagar = () => m.apuesta - yoMismo().ronda;
$('btnAllin').onclick = () => poner(yoMismo().fichas);
$('btnMitad').onclick = () => poner(faltaPagar() + m.bote / 2);
$('btnBote').onclick = () => poner(faltaPagar() + m.bote);
$('btnInvitar').onclick = () => navigator.clipboard.writeText(`${location.origin}${location.pathname}?mesa=${codigo}`).then(() => alert('Enlace copiado. Compártelo con tus amigos.'));
$('btnArriba').onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
const mesaEnlace = new URLSearchParams(location.search).get('mesa');
if (mesaEnlace) $('codigo').value = mesaEnlace.toUpperCase();

// ---------- Perfil y monedas (Firestore: usuarios/{uid}) ----------
const TOPE = 5000, RECARGA = 500, CADA_MS = 2 * 3600 * 1000; // cada 2 h: +500, hasta 5000
const AVATARES = ['😎', '🤠', '🦊', '🐼', '🦁', '🐯', '🐸', '👑', '🦄', '🐙', '🤖', '👽'];
let perfil = null;
const refPerfil = () => doc(db, 'usuarios', usuario.uid);
const guardarPerfil = () => setDoc(refPerfil(), perfil);
// Historial: cada movimiento queda guardado
const anotar = (tipo, monto, extra = {}) => addDoc(collection(db, 'usuarios', usuario.uid, 'movimientos'),
  { tipo, monto, saldo: perfil.monedas, mesa: codigo || '', ts: serverTimestamp(), ...extra }).catch(console.error);
const avatarHtml = (a, foto, nombre) => a == 'foto' && foto || (!a && foto)
  ? `<img src="${esc(foto)}" alt="" referrerpolicy="no-referrer">`
  : (a && a != 'foto' ? esc(a) : esc((nombre || '?')[0].toUpperCase()));

// Una sola vez: calcula tus récords con las manos que ya estaban en tu historial
async function completarRecords() {
  perfil.stats ||= {};
  if (perfil.stats.maxGanancia !== undefined) return;
  const manos = await getDocs(query(collection(db, 'usuarios', usuario.uid, 'movimientos'), where('tipo', '==', 'mano')));
  const resultados = manos.docs.map(d => d.data().monto);
  perfil.stats.maxGanancia = resultados.reduce((mayor, n) => Math.max(mayor, n), 0);
  perfil.stats.maxPerdida = resultados.reduce((menor, n) => Math.min(menor, n), 0);
}

async function cargarPerfil() {
  await esperarRegistro(); // si acabas de crear la cuenta, espera tu nombre
  const s = await getDoc(refPerfil()), ahora = Date.now();
  perfil = s.exists() ? s.data() : { monedas: usuario.isAnonymous ? 500 : TOPE, ...(usuario.isAnonymous && { expira: ahora + 4 * 3600000 }), ultimaRecarga: ahora, avatar: usuario.photoURL ? 'foto' : '😎' };
  if (perfil.expira && ahora > perfil.expira) { alert('Tu sesión de invitado terminó.'); return signOut(auth); }
  const periodos = usuario.isAnonymous ? 0 : Math.floor((ahora - perfil.ultimaRecarga) / CADA_MS); // invitados sin recarga
  if (periodos > 0) {
    perfil.monedas = Math.max(perfil.monedas, Math.min(perfil.monedas + periodos * RECARGA, TOPE));
    perfil.ultimaRecarga += periodos * CADA_MS;
  }
  if (!perfil.nombre) perfil.nombre = await reservarNombre(db, usuario.uid, (usuario.isAnonymous && sessionStorage.getItem('pf-apodo')) || nombreDe(usuario)); // nombre único
  // Fecha en que se creó la cuenta (la guarda Firebase Authentication)
  perfil.creado ||= Date.parse(usuario.metadata.creationTime) || ahora;
  await completarRecords().catch(console.error);
  await guardarPerfil();
  if (!s.exists()) anotar('inicio', perfil.monedas);
  else if (perfil.monedas > s.data().monedas) anotar('recarga', perfil.monedas - s.data().monedas);
  iniciarCuenta(contextoCuenta);
  await devolverPendiente().catch(console.error);
  iniciarTienda({ obtenerPerfil: () => perfil, guardar: guardarPerfil, pintar: pintarPerfil, alEquipar: () => {},
    anotar: (tipo, monto, detalle) => anotar('Compra en tienda', monto, { detalle }) });
  if (!$('montoMesa')) $('btnCrear').insertAdjacentHTML('beforebegin',
    `<label class="fila">Fichas de entrada <input id="montoMesa" type="number" min="${MINIMO}" value="${MINIMO}"></label>`);
  iniciarExtras({ obtenerPerfil: () => perfil, guardar: guardarPerfil, pintar: pintarPerfil,
    anotar: monto => anotar('Compra en tienda', monto) });
  iniciarMascotas({ obtenerPerfil: () => perfil, guardar: guardarPerfil, pintar: pintarPerfil, anotar: monto => anotar('Compra en tienda', monto) });
  $('selectorAvatar').innerHTML = (usuario.photoURL ? ['foto'] : []).concat(AVATARES)
    .map(a => `<button class="op" data-a="${a}" title="Elegir avatar">${avatarHtml(a, usuario.photoURL, nombreDe(usuario))}</button>`).join('');
  pintarPerfil();
}

function pintarPerfil() {
  $('monedas').textContent = perfil.monedas;
  $('saludo').textContent = 'Hola, ' + nombreDe(usuario);
  $('btnAvatar').innerHTML = avatarHtml(perfil.avatar, usuario.photoURL, nombreDe(usuario));
  const falta = Math.max(0, perfil.ultimaRecarga + CADA_MS - Date.now());
  $('recarga').textContent = `Próxima recarga: +${RECARGA} en ${Math.floor(falta / 3600000)} h ${Math.floor(falta % 3600000 / 60000)} min (la recarga gratis llega hasta ${TOPE}; lo que ganes no tiene límite)`;
  if (usuario.isAnonymous) $('recarga').textContent = 'Invitado · sesión temporal de hasta 4 horas';
}
setInterval(() => perfil && usuario && pintarPerfil(), 60000);

async function pagarEntrada(monto, tipo = 'entrada') {
  if (perfil.monedas < monto) { alert(`Necesitas ${monto} monedas. Tienes ${perfil.monedas}. Espera la próxima recarga.`); return false; }
  perfil.monedas -= monto; perfil.enMesa = codigo; perfil.pendiente = { mesa: codigo, monto }; await guardarPerfil(); pintarPerfil(); anotar(tipo, -monto); return true;
}

$('btnAvatar').onclick = () => { $('selectorAvatar').hidden = !$('selectorAvatar').hidden; };
$('selectorAvatar').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  perfil.avatar = b.dataset.a; await guardarPerfil(); pintarPerfil(); $('selectorAvatar').hidden = true;
};
$('anio').textContent = new Date().getFullYear();

// ---------- Cobrar una mesa, recargar en la mesa y pedir más tiempo ----------
async function cobrarMesa(c) { // guarda en tu bolsa las fichas que dejaste en una mesa
  const s = await getDoc(doc(db, 'mesas', c)), yo = s.exists() && s.data().jugadores.find(j => j.uid == usuario.uid), fichas = yo ? Math.max(0, yo.fichas) + (yo.extra || 0) : 0;
  if (fichas > 0) await addDoc(collection(db, 'mesas', c, 'acciones'), { tipo: 'salir', monto: 0, uid: usuario.uid, ts: serverTimestamp() });
  perfil.monedas += fichas; perfil.enMesa = null; await guardarPerfil(); pintarPerfil();
  if (fichas > 0) await anotar('salida', fichas, { mesa: c });
  return fichas;
}
const contextoCuenta = { db, obtenerUsuario: () => usuario, obtenerPerfil: () => perfil, guardar: guardarPerfil, pintar: pintarPerfil,
  cobrar: cobrarMesa, volver: c => { $('codigo').value = c; $('btnUnirse').click(); } };

const botonRecompra = document.createElement('button'); // aparece cuando te quedas sin fichas
botonRecompra.id = 'btnRecomprar'; botonRecompra.hidden = true;
document.querySelector('.panel').append(botonRecompra);
botonRecompra.onclick = async () => {
  botonRecompra.disabled = true; // evita pagar dos veces
  setTimeout(() => botonRecompra.disabled = false, 4000);
  if (!await pagarEntrada(entradaDe(m), 'recompra')) return;
  await addDoc(collection(refMesa(), 'acciones'), { tipo: 'unirse', uid: usuario.uid, nombre: nombreDe(usuario), avatar: perfil.avatar, foto: usuario.photoURL || '', entrada: true, ...estilo(), ts: serverTimestamp() });
};

let prorrogaPedida = '';
function alEscribir() { // si te toca y escribes o grabas en el chat, se reinicia tu reloj (una vez por turno)
  if (!m || m.estado != 'mano' || m.jugadores[m.turno]?.uid != usuario.uid) return;
  const claveTurno = `${m.mano}-${m.fase}-${m.turno}`;
  if (prorrogaPedida == claveTurno) return;
  prorrogaPedida = claveTurno; enviar('prorroga');
}

const botonBebidas = document.createElement('button'); // botón "Bebidas" junto a Invitar
botonBebidas.className = 'sec'; botonBebidas.textContent = '🍺 Bebidas';
$('btnInvitar').before(botonBebidas);
botonBebidas.onclick = () => abrirRegalos({
  jugadores: m.jugadores.filter(j => j.uid != usuario.uid), monedas: perfil.monedas,
  enviar: async (regalo, para) => {
    if (perfil.monedas < regalo.precio) return;
    perfil.monedas -= regalo.precio; await guardarPerfil(); pintarPerfil();
    anotar('Bebida enviada', -regalo.precio);
    await addDoc(collection(refMesa(), 'acciones'), { tipo: 'regalo', uid: usuario.uid, para, emoji: regalo.emoji, nombre: regalo.nombre, ts: serverTimestamp() }).catch(avisar);
  }
});

const avisoMano = document.createElement('div');
avisoMano.className = 'avisoTiempo'; avisoMano.hidden = true;
$('mesa').append(avisoMano);
const decidir = document.createElement('div'); // botones para el ganador sin rivales
decidir.id = 'decidir'; decidir.className = 'fila'; decidir.hidden = true;
decidir.innerHTML = '<button data-v="1">Mostrar mis cartas</button><button class="sec" data-v="0">No mostrar</button>';
document.querySelector('.panel').append(decidir);
decidir.onclick = ev => {
  const b = ev.target.closest('button'); if (!b) return;
  decidir.hidden = true; enviar('mostrar', +b.dataset.v);
};

const botonPropina = document.createElement('button'), propinas = document.createElement('div');
botonPropina.className = 'sec'; botonPropina.textContent = '💵 Propina';
propinas.className = 'avisoTiempo fila'; propinas.hidden = true; propinas.style.top = '10rem';
propinas.innerHTML = '<span>Propina a Aby</span><input type="number" min="1" step="1" placeholder="Monto libre" aria-label="Monto de la propina"><button data-n="dar">Dar</button><button class="sec" data-n="cerrar">Cerrar</button>';
$('btnInvitar').before(botonPropina);
$('mesa').append(propinas);
botonPropina.onclick = () => propinas.hidden = !propinas.hidden;
propinas.onclick = async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const caja = propinas.querySelector('input');
  if (b.dataset.n == 'cerrar') return propinas.hidden = true;
  const monto = Math.floor(+caja.value);
  if (!(monto >= 1)) return alert('Escribe cuánto quieres dar (mínimo 1).');
  if (perfil.monedas < monto) return alert(`Solo tienes ${perfil.monedas} monedas.`);
  propinas.hidden = true; caja.value = '';
  perfil.monedas -= monto; await guardarPerfil(); pintarPerfil();
  anotar('Propina a Aby', -monto);
  await addDoc(collection(refMesa(), 'acciones'), { tipo: 'propina', monto, uid: usuario.uid, ts: serverTimestamp() }).catch(avisar);
};

const ultimaVisita = {}; // evita avisos repetidos: uno cada 30 s por jugador
function registrarVisita(para) {
  if (para === usuario.uid || Date.now() - (ultimaVisita[para] || 0) < 30000) return;
  ultimaVisita[para] = Date.now();
  addDoc(collection(refMesa(), 'acciones'), { tipo: 'visita', para, uid: usuario.uid, ts: serverTimestamp() }).catch(console.error);
}

$('jugadores').onclick = ev => { // tocar el avatar de un compañero abre su perfil
  if (!ev.target.closest('.avatar')) return;
  const j = m.jugadores.find(x => x.uid == ev.target.closest('.asiento').dataset.uid);
  if (!j) return;
  verPerfil(j);
  registrarVisita(j.uid);
};

addEventListener('spotify-compartir', ev => {
  addDoc(collection(refMesa(), 'acciones'), { tipo: 'musica', enlace: ev.detail, uid: usuario.uid, ts: serverTimestamp() }).catch(avisar);
});

async function devolverPendiente() { // pagaste una entrada y nunca llegaste a sentarte
  const p = perfil.pendiente;
  if (!p) return;
  const s = await getDoc(doc(db, 'mesas', p.mesa)), yo = s.exists() && s.data().jugadores.find(j => j.uid == usuario.uid);
  perfil.pendiente = null;
  if (yo && yo.fichas > 0 && !yo.salio) return guardarPerfil();
  // cancela el pedido de entrada: el anfitrión lo procesa después, en orden
  if (s.exists()) await addDoc(collection(db, 'mesas', p.mesa, 'acciones'), { tipo: 'salir', monto: 0, uid: usuario.uid, ts: serverTimestamp() });
  perfil.monedas += p.monto; perfil.enMesa = null;
  await guardarPerfil(); pintarPerfil();
  await anotar('salida', p.monto, { mesa: p.mesa });
}

var enCamino = null; // recarga pagada que el crupier aún no procesa
const botonFichas = document.createElement('button');
botonFichas.className = 'sec'; botonFichas.hidden = true;
$('btnInvitar').before(botonFichas);
botonFichas.onclick = async () => {
  const monto = entradaDe(m);
  if (m.cerrada) return alert('El creador salió: en esta mesa ya no se puede recargar.');
  if (perfil.monedas < monto) return alert(`Necesitas ${monto} monedas. Tienes ${perfil.monedas}.`);
  if (!confirm(`¿Sumar ${monto} fichas a la mesa?`)) return;
  enCamino = { rid: Date.now(), monto }; botonFichas.disabled = true;
  perfil.monedas -= monto; await guardarPerfil(); pintarPerfil(); anotar('recompra', -monto);
  await addDoc(collection(refMesa(), 'acciones'), { tipo: 'recarga', rid: enCamino.rid, uid: usuario.uid, ts: serverTimestamp() }).catch(avisar);
};
addEventListener('spotify-estado', ev => { // avisa a la mesa quién está escuchando
  if (!codigo || $('mesa').hidden) return;
  addDoc(collection(refMesa(), 'acciones'), { tipo: 'escucha', on: ev.detail, uid: usuario.uid, ts: serverTimestamp() }).catch(console.error);
});