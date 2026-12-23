// ===== Poker Friends: Texas Hold'em en tiempo real con Firebase =====
// El anfitrión actúa de crupier: su navegador baraja, reparte y aplica las reglas.
// Los demás jugadores solo envían "acciones" que el anfitrión procesa.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, onSnapshot, collection, addDoc, deleteDoc, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { celebrar, limpiarVictoria } from "./efectos.js";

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
const nombreDe = u => u.displayName || u.email.split('@')[0];

let usuario, codigo, esHost = false, m = null; // m = estado de la mesa
let misCartas = [], mazo = [], manosMem = {}, cola = Promise.resolve();
const TIEMPO = 25000; // 25 s por turno
let armado, reloj, visto, inicio = 0, enviado, previa = '', tope = 0, manoPrevia;
const refMesa = () => doc(db, 'mesas', codigo);

// ---------- Inicio de sesión ----------
$('btnGoogle').onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(avisar);
$('btnEntrar').onclick = () => signInWithEmailAndPassword(auth, $('correo').value, $('clave').value).catch(avisar);
$('btnRegistrar').onclick = async () => {
  try {
    const c = await createUserWithEmailAndPassword(auth, $('correo').value, $('clave').value);
    await updateProfile(c.user, { displayName: $('nombre').value.trim() || $('correo').value.split('@')[0] });
    $('saludo').textContent = 'Hola, ' + nombreDe(c.user);
  } catch (e) { avisar(e); }
};
$('btnSalirCuenta').onclick = () => signOut(auth);
$('btnSalir').onclick = async () => { // al salir, tus fichas vuelven a tu bolsa
  const yo = m && m.jugadores.find(j => j.uid == usuario.uid);
  if (yo && !confirm(`Al salir recuperas ${yo.fichas} monedas. ¿Salir de la mesa?`)) return;
  if (yo) {
    if (esHost) await procesar({ data: () => ({ tipo: 'salir', uid: usuario.uid }) }); else await enviar('salir');
    perfil.monedas += yo.fichas; await guardarPerfil();
  }
  location.reload();
};
onAuthStateChanged(auth, u => {
  usuario = u;
  if (u) { $('saludo').textContent = 'Hola, ' + nombreDe(u); mostrar('lobby'); cargarPerfil().catch(avisar); } else mostrar('login');
});

// ---------- Lobby ----------
const nuevoJugador = (u, avatar = '') => ({ uid: u.uid, nombre: nombreDe(u), avatar, foto: u.photoURL || '', fichas: ENTRADA, ronda: 0, total: 0, doblado: true, allin: false, actuo: false });

$('btnCrear').onclick = async () => {
  try {
    codigo = Math.random().toString(36).slice(2, 7).toUpperCase();
    esHost = true;
    if (!await pagarEntrada()) return;
    await setDoc(refMesa(), { anfitrion: usuario.uid, estado: 'espera', fase: '', jugadores: [nuevoJugador(usuario, perfil.avatar)],
      comunitarias: [], reveladas: {}, bote: 0, apuesta: 0, turno: -1, boton: -1, mensaje: 'Comparte el código con tus amigos y reparte cuando estén listos.' });
    entrar();
  } catch (e) { avisar(e); }
};

$('btnUnirse').onclick = async () => {
  try {
    codigo = $('codigo').value.trim().toUpperCase();
    const s = await getDoc(refMesa());
    if (!s.exists()) return alert('Esa mesa no existe. Revisa el código.');
    esHost = s.data().anfitrion == usuario.uid; // si el anfitrión recarga, vuelve a ser crupier
    if (!s.data().jugadores.some(j => j.uid == usuario.uid) && !await pagarEntrada()) return;
    // se envía siempre, para actualizar la foto si ya estabas en la mesa
    await addDoc(collection(refMesa(), 'acciones'), { tipo: 'unirse', uid: usuario.uid, nombre: nombreDe(usuario), avatar: perfil.avatar, foto: usuario.photoURL || '', ts: serverTimestamp() });
    entrar();
  } catch (e) { avisar(e); }
};

function entrar() {
  mostrar('mesa');
  onSnapshot(refMesa(), s => { m = s.data(); render(); });
  onSnapshot(doc(refMesa(), 'manos', usuario.uid), s => { misCartas = s.exists() ? s.data().cartas : []; render(); });
  if (esHost) // solo el anfitrión procesa las acciones, una por una y en orden
    onSnapshot(query(collection(refMesa(), 'acciones'), orderBy('ts')), s =>
      s.docChanges().forEach(c => { if (c.type == 'added') cola = cola.then(() => procesar(c.doc)).catch(console.error); }));
}

// ---------- Acciones del jugador ----------
function enviar(tipo, monto = 0) {
  if (tipo != 'salir') { enviado = m.jugada; $('acciones').hidden = true; } // evita el doble envío
  return addDoc(collection(refMesa(), 'acciones'), { tipo, monto, uid: usuario.uid, ts: serverTimestamp() })
    .catch(e => { enviado = null; render(); avisar(e); });
}
// El monto de la barra son las fichas que vas a poner en esta jugada
let preparada, previos = {}, manoFichas, celebrado;
const yoMismo = () => m.jugadores.find(x => x.uid == usuario.uid);
const limites = j => ({ min: Math.min(m.apuesta - j.ronda + 20, j.fichas), max: j.fichas });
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
$('btnMenos').onclick = () => poner(+$('montoSubir').value - 10);
$('btnMas').onclick = () => poner(+$('montoSubir').value + 10);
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
  return jugar({ uid: j.uid, tipo: j.ronda < m.apuesta ? 'retirarse' : 'igualar' });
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
      if (ya) Object.assign(ya, { avatar: a.avatar || '', foto: a.foto || '' });
      else m.jugadores.push(nuevoJugador({ uid: a.uid, displayName: a.nombre, photoURL: a.foto }, a.avatar));
      await publicar();
    } else if (a.tipo == 'salir') { // el jugador se va: se retira y queda en 0
      const j = m.jugadores.find(x => x.uid == a.uid);
      if (j && m.estado == 'mano' && m.jugadores[m.turno] == j) await jugar({ uid: a.uid, tipo: 'retirarse' });
      if (j) { j.doblado = true; j.fichas = 0; }
      if (m.estado == 'mano' && m.jugadores.filter(x => !x.doblado).length == 1) showdown();
      await publicar();
    } else if (m.estado == 'mano') await jugar(a);
  } finally { if (d.ref) await deleteDoc(d.ref); }
}

async function iniciarMano() {
  if (m.jugadores.filter(j => j.fichas > 0).length < 2) return alert('Se necesitan al menos 2 jugadores con fichas.');
  m.jugadores.forEach(j => { j.ronda = 0; j.total = 0; j.allin = false; j.actuo = false; j.doblado = j.fichas <= 0; });
  mazo = barajar(); manosMem = {}; m.comunitarias = []; m.reveladas = {}; m.fase = 'preflop'; m.estado = 'mano';
  m.mano = (m.mano || 0) + 1; m.jugada = (m.jugada || 0) + 1;
  m.boton = siguiente(m.boton);
  const sb = siguiente(m.boton), bb = siguiente(sb);
  apostar(sb, 10); apostar(bb, 20); m.apuesta = 20; // ciegas 10 / 20
  for (const j of m.jugadores.filter(j => !j.doblado)) { // 2 cartas en un documento privado
    manosMem[j.uid] = mazo.splice(0, 2);
    await setDoc(doc(refMesa(), 'manos', j.uid), { cartas: manosMem[j.uid] });
  }
  m.turno = siguiente(bb);
  m.mensaje = 'Nueva mano. Ciegas 10 / 20.';
  m.ganadores = [];
  if (m.turno < 0) return avanzar();
  await publicar();
}

async function jugar(a) {
  const i = m.jugadores.findIndex(j => j.uid == a.uid), j = m.jugadores[i];
  if (i != m.turno) return; // ignora acciones fuera de turno
  if (a.tipo == 'retirarse') j.doblado = true;
  else if (a.tipo == 'igualar') apostar(i, m.apuesta - j.ronda);
  else if (a.tipo == 'subir') {
    const hasta = Math.min(Math.max(+a.monto || 0, m.apuesta + 20), j.ronda + j.fichas); // mínimo: subir 20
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

function showdown() { // reparte el bote principal y los secundarios (all-in)
  const vivos = m.jugadores.filter(j => !j.doblado), pts = {}, txt = [];
  if (vivos.length > 1) vivos.forEach(j => { pts[j.uid] = mejorMano([...manosMem[j.uid], ...m.comunitarias]); m.reveladas[j.uid] = manosMem[j.uid]; });
  let previo = 0;
  const premios = {};
  for (const nivel of [...new Set(vivos.map(j => j.total))].sort((a, b) => a - b)) {
    const pozo = m.jugadores.reduce((s, j) => s + Math.min(j.total, nivel) - Math.min(j.total, previo), 0);
    const elegibles = vivos.filter(j => j.total >= nivel);
    const top = vivos.length > 1 ? elegibles.map(j => pts[j.uid]).reduce((a, b) => comparar(a, b) >= 0 ? a : b) : null;
    const gan = top ? elegibles.filter(j => comparar(pts[j.uid], top) == 0) : elegibles;
    gan.forEach((j, i) => j.fichas += Math.floor(pozo / gan.length) + (i == 0 ? pozo % gan.length : 0));
    txt.push(`${gan.map(j => j.nombre).join(' y ')} gana${gan.length > 1 ? 'n' : ''} ${pozo}` + (top ? ` con ${NOMBRES[top[0]]}` : ''));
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
const dorso = '<span class="carta dorso chica"></span>';

function describirMano(cartas) {
  if (cartas.length == 2) return cartas[0] % 13 == cartas[1] % 13 ? 'Pareja' : 'Carta alta';
  const nombre = NOMBRES[mejorMano(cartas)[0]];
  return nombre[0].toUpperCase() + nombre.slice(1);
}

function render() {
  if (!m) return;
  if (m.jugada !== visto) { visto = m.jugada; inicio = Date.now(); }
  if (m.mano !== manoPrevia) { manoPrevia = m.mano; previa = ''; }
  if (previa == 'igualar' && m.apuesta > tope) previa = ''; // si subieron, no igualar a ciegas
  $('codigoMesa').textContent = codigo;
  $('bote').textContent = m.bote;
  $('mensaje').textContent = m.mensaje || '';
  $('comunes').innerHTML = m.comunitarias.map(c => carta(c)).join('');

  // Asientos en óvalo: yo siempre abajo
  const n = m.jugadores.length, yo = Math.max(0, m.jugadores.findIndex(j => j.uid == usuario.uid));
  let asientos = '', apuestas = '';
  const lugar = {};
  if (m.mano !== manoFichas) { manoFichas = m.mano; previos = {}; }
  m.jugadores.forEach((j, i) => {
    let giro = ((i - yo + n) % n) * 360 / n;
    if (giro > 180) giro -= 360;
    const ang = (90 + giro * .75) * Math.PI / 180; // deja libre arriba para la crupier
    const x = 50 + 43 * Math.cos(ang), y = 50 + 40 * Math.sin(ang);
    lugar[j.uid] = { x, y };
    if (j.total > (previos[j.uid] || 0)) volar(x, y);
    previos[j.uid] = j.total;
    const enMano = m.estado == 'mano' && !j.doblado, rev = m.reveladas[j.uid];
    const cartasAsiento = rev ? rev.map(c => carta(c, true)).join('') : (enMano && j.uid != usuario.uid ? dorso + dorso : '');
    const etiqueta = j.allin ? '<em class="etiqueta">ALL-IN</em>' : (j.doblado && m.estado == 'mano' ? '<em class="etiqueta gris">Fuera</em>' : '');
    const barra = i == m.turno ? `<i class="reloj" style="animation-delay:-${Date.now() - inicio}ms"></i>` : '';
    asientos += `<div class="asiento ${i == m.turno ? 'turno' : ''} ${j.doblado && m.estado == 'mano' ? 'fuera' : ''}" style="left:${x}%;top:${y}%">
      <div class="cartasAsiento">${cartasAsiento}</div>
      <div class="avatar" style="background:${colorDe(j.nombre)}">${avatarHtml(j.avatar, j.foto, j.nombre)}${i == m.boton ? '<b class="dealer">D</b>' : ''}</div>
      <div class="placa"><span>${esc(j.nombre)}</span><strong>${j.fichas}</strong></div>${barra}${etiqueta}</div>`;
    if (j.ronda) apuestas += `<div class="apuesta" style="left:${50 + (x - 50) * .55}%;top:${50 + (y - 50) * .55}%">${j.ronda}</div>`;
  });
  $('jugadores').innerHTML = asientos + apuestas;
  if (m.estado == 'mano') limpiarVictoria();
  else if (m.estado == 'fin' && m.ganadores?.length && celebrado !== m.mano) {
    celebrado = m.mano;
    celebrar(m.ganadores.map(g => ({ ...g, ...lugar[g.uid] })));
  }

  // Panel inferior
  $('misCartas').innerHTML = misCartas.map(c => carta(c)).join('');
  $('manoActual').textContent = m.estado != 'espera' && misCartas.length ? 'Tu jugada: ' + describirMano([...misCartas, ...m.comunitarias]) : '';
  const t = m.jugadores[m.turno], miTurno = m.estado == 'mano' && t && t.uid == usuario.uid;
  const yoJ = m.jugadores.find(j => j.uid == usuario.uid);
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
  $('btnIniciar').hidden = !(esHost && m.estado != 'mano' && m.jugadores.filter(j => j.fichas > 0).length > 1);
}

// ---------- Otros botones ----------
const falta = () => m.apuesta - yoMismo().ronda;
$('btnAllin').onclick = () => poner(yoMismo().fichas);
$('btnMitad').onclick = () => poner(falta() + m.bote / 2);
$('btnBote').onclick = () => poner(falta() + m.bote);
$('btnInvitar').onclick = () => navigator.clipboard.writeText(`${location.origin}${location.pathname}?mesa=${codigo}`).then(() => alert('Enlace copiado. Compártelo con tus amigos.'));
$('btnArriba').onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
const mesaEnlace = new URLSearchParams(location.search).get('mesa');
if (mesaEnlace) $('codigo').value = mesaEnlace.toUpperCase();

// ---------- Perfil y monedas (Firestore: usuarios/{uid}) ----------
const ENTRADA = 1000, TOPE = 5000, RECARGA = 500, CADA_MS = 2 * 3600 * 1000; // cada 2 h: +500, hasta 5000
const AVATARES = ['😎', '🤠', '🦊', '🐼', '🦁', '🐯', '🐸', '👑', '🦄', '🐙', '🤖', '👽'];
let perfil = null;
const refPerfil = () => doc(db, 'usuarios', usuario.uid);
const guardarPerfil = () => setDoc(refPerfil(), perfil);
const avatarHtml = (a, foto, nombre) => foto && (!a || a == 'foto') ? `<img src="${esc(foto)}" alt="" referrerpolicy="no-referrer">` : (a ? esc(a) : esc((nombre || '?')[0].toUpperCase()));

async function cargarPerfil() {
  const s = await getDoc(refPerfil()), ahora = Date.now();
  perfil = s.exists() ? s.data() : { monedas: TOPE, ultimaRecarga: ahora, avatar: usuario.photoURL ? 'foto' : '😎' };
  const periodos = Math.floor((ahora - perfil.ultimaRecarga) / CADA_MS);
  if (periodos > 0) {
    perfil.monedas = Math.max(perfil.monedas, Math.min(perfil.monedas + periodos * RECARGA, TOPE));
    perfil.ultimaRecarga += periodos * CADA_MS;
  }
  await guardarPerfil();
  $('selectorAvatar').innerHTML = (usuario.photoURL ? ['foto'] : []).concat(AVATARES)
    .map(a => `<button class="op" data-a="${a}" title="Elegir avatar">${avatarHtml(a, usuario.photoURL, nombreDe(usuario))}</button>`).join('');
  pintarPerfil();
}

function pintarPerfil() {
  $('monedas').textContent = perfil.monedas;
  $('btnAvatar').innerHTML = avatarHtml(perfil.avatar, usuario.photoURL, nombreDe(usuario));
  const falta = Math.max(0, perfil.ultimaRecarga + CADA_MS - Date.now());
  $('recarga').textContent = `Próxima recarga: +${RECARGA} en ${Math.floor(falta / 3600000)} h ${Math.floor(falta % 3600000 / 60000)} min (hasta ${TOPE})`;
}
setInterval(() => perfil && usuario && pintarPerfil(), 60000);

async function pagarEntrada() {
  if (perfil.monedas < ENTRADA) { alert(`Necesitas ${ENTRADA} monedas para sentarte. Tienes ${perfil.monedas}. Espera la próxima recarga.`); return false; }
  perfil.monedas -= ENTRADA; await guardarPerfil(); pintarPerfil(); return true;
}

$('btnAvatar').onclick = () => { $('selectorAvatar').hidden = !$('selectorAvatar').hidden; };
$('selectorAvatar').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  perfil.avatar = b.dataset.a; await guardarPerfil(); pintarPerfil(); $('selectorAvatar').hidden = true;
};
$('anio').textContent = new Date().getFullYear();

// Sonidos (generados con Web Audio, sin archivos) y celebración del ganador
let ctx, musica, siguiente = 0, pulso = 0, silencio = false;
document.head.insertAdjacentHTML('beforeend', `<style>
.victoria{position:absolute;left:50%;top:55%;z-index:20;transform:translate(-50%,-50%);width:min(90%,520px);text-align:center;pointer-events:none;background:#0b0e13ee;border:3px solid var(--oro);border-radius:20px;padding:1rem;box-shadow:0 0 50px var(--oro);animation:entra .5s cubic-bezier(.2,1.6,.4,1)}
.victoria h2{font-size:clamp(1.5rem,5vw,2.6rem);color:var(--oro);margin:0}
.victoria p{margin:.3rem 0;font-size:1.2rem;font-weight:700}
@keyframes entra{from{transform:translate(-50%,-50%) scale(.3);opacity:0}}
.confeti{position:fixed;top:-12px;width:9px;height:14px;z-index:30;pointer-events:none}
#btnSonido{position:fixed;left:1rem;bottom:7rem;z-index:25;width:42px;height:42px;padding:0;border-radius:50%}
</style>`);

function nota(freq, t, dur, vol, tipo = 'sine', salida = musica) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + .02);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(salida);
  o.start(t); o.stop(t + dur);
}
function escobilla(t, vol) { // platillo suave
  const b = ctx.createBuffer(1, ctx.sampleRate * .15, ctx.sampleRate), d = b.getChannelData(0);
  d.forEach((_, i) => d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = vol;
  s.connect(f).connect(g).connect(musica); s.start(t);
}
const hz = n => 440 * 2 ** ((n - 69) / 12);
// Jazz: ii-V-I-VI con bajo caminante y acordes con swing
const ACORDES = [[62, 65, 69, 72], [59, 65, 69, 74], [60, 64, 67, 71], [61, 64, 67, 70]];
const BAJO = [[38, 41, 45, 44], [43, 47, 50, 49], [36, 40, 43, 44], [45, 43, 40, 39]];
function tocar() {
  if (document.getElementById('mesa').hidden) return;
  if (siguiente < ctx.currentTime) siguiente = ctx.currentTime + .05;
  while (siguiente < ctx.currentTime + 1.2) {
    const c = (pulso >> 2) % 4, b = pulso % 4, t = siguiente;
    nota(hz(BAJO[c][b]), t, .55, .22, 'triangle');
    escobilla(t, .06);
    if (b % 2) {
      escobilla(t + .4, .04);
      ACORDES[c].forEach(n => nota(hz(n), t + .4, .5, .025));
    }
    siguiente += .6; pulso++;
  }
}
addEventListener('pointerdown', () => { // el navegador exige un clic antes de sonar
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  musica = ctx.createGain();
  musica.gain.value = silencio ? 0 : .7;
  musica.connect(ctx.destination);
  setInterval(tocar, 200);
});

const boton = document.createElement('button');
boton.id = 'btnSonido'; boton.title = 'Activar o silenciar sonido'; boton.textContent = '🔊';
boton.onclick = () => {
  silencio = !silencio;
  boton.textContent = silencio ? '🔇' : '🔊';
  if (musica) musica.gain.value = silencio ? 0 : .7;
};
document.body.append(boton);

export function limpiarVictoria() {
  document.querySelector('.victoria')?.remove();
}

export function celebrar(ganadores) {
  limpiarVictoria();
  const mesa = document.querySelector('.mesaWrap'), caja = document.createElement('div');
  caja.className = 'victoria';
  ganadores.forEach(g => {
    const h = document.createElement('h2'), p = document.createElement('p');
    h.textContent = `🏆 ¡${g.nombre} gana!`;
    p.textContent = `+${g.monto} fichas ${g.mano}`;
    caja.append(h, p);
    for (let k = 0; k < 14; k++) { // fichas del bote hacia el ganador
      const f = document.createElement('span');
      f.className = 'ficha voladora';
      mesa.append(f);
      f.animate([{ left: '50%', top: '55%' }, { left: `${g.x + (k % 5 - 2) * 1.5}%`, top: `${g.y + (k % 3) * 2}%` }],
        { duration: 1000, delay: k * 90, easing: 'ease-in', fill: 'both' }).onfinish = () => setTimeout(() => f.remove(), 800);
    }
  });
  mesa.append(caja);
  setTimeout(() => caja.remove(), 6000);
  for (let k = 0; k < 80; k++) {
    const c = document.createElement('i');
    c.className = 'confeti';
    c.style.cssText = `left:${Math.random() * 100}vw;background:hsl(${Math.random() * 360} 90% 60%)`;
    document.body.append(c);
    c.animate([{ transform: 'none' }, { transform: `translateY(105vh) rotate(${Math.random() * 900}deg)` }],
      { duration: 2000 + Math.random() * 2000, fill: 'both' }).onfinish = () => c.remove();
  }
  if (ctx && !silencio) { // fanfarria
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => nota(hz(n), t + i * .12, .4, .2, 'square', ctx.destination));
    [72, 76, 79, 84].forEach(n => nota(hz(n), t + .55, 1.3, .12, 'sawtooth', ctx.destination));
  }
}