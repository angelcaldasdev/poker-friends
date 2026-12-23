// ===== Poker Friends: Texas Hold'em en tiempo real con Firebase =====
// Idea: el ANFITRIÓN de la mesa actúa de crupier (su navegador baraja, reparte y aplica las reglas).
// Los demás jugadores solo envían "acciones" (igualar, subir, retirarse) que el anfitrión procesa.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, onSnapshot, collection, addDoc, deleteDoc, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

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
$('btnSalir').onclick = () => location.reload();
onAuthStateChanged(auth, u => {
  usuario = u;
  if (u) { $('saludo').textContent = 'Hola, ' + nombreDe(u); mostrar('lobby'); } else mostrar('login');
});

// ---------- Lobby ----------
const nuevoJugador = u => ({ uid: u.uid, nombre: nombreDe(u), fichas: 1000, ronda: 0, total: 0, doblado: true, allin: false, actuo: false });

$('btnCrear').onclick = async () => {
  try {
    codigo = Math.random().toString(36).slice(2, 7).toUpperCase();
    esHost = true;
    await setDoc(refMesa(), { anfitrion: usuario.uid, estado: 'espera', fase: '', jugadores: [nuevoJugador(usuario)],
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
    if (!s.data().jugadores.some(j => j.uid == usuario.uid))
      await addDoc(collection(refMesa(), 'acciones'), { tipo: 'unirse', uid: usuario.uid, nombre: nombreDe(usuario), ts: serverTimestamp() });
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
const enviar = (tipo, monto = 0) => addDoc(collection(refMesa(), 'acciones'), { tipo, monto, uid: usuario.uid, ts: serverTimestamp() }).catch(avisar);
$('btnRetirarse').onclick = () => enviar('retirarse');
$('btnIgualar').onclick = () => enviar('igualar');
$('btnSubir').onclick = () => enviar('subir', +$('montoSubir').value);
$('btnIniciar').onclick = () => { cola = cola.then(iniciarMano).catch(avisar); };

// ---------- Cartas: 0..51 -> valor = c % 13 + 2 (2..14), palo = c / 13 ----------
const carta = (c, chica) => `<span class="carta ${chica ? 'chica' : ''} ${[1, 2].includes(c / 13 | 0) ? 'roja' : ''}">${'23456789TJQKA'[c % 13].replace('T', '10')}${'♠♥♦♣'[c / 13 | 0]}</span>`;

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
function mejorMano(c) {
  let mejor = null;
  for (let i = 0; i < 7; i++) for (let k = i + 1; k < 7; k++) { // descarta 2 de las 7 cartas
    const p = evaluar5(c.filter((_, x) => x != i && x != k));
    if (!mejor || comparar(p, mejor) > 0) mejor = p;
  }
  return mejor;
}

// ---------- Motor del juego (solo corre en el navegador del anfitrión) ----------
const publicar = () => { m.bote = m.jugadores.reduce((s, j) => s + j.total, 0); return setDoc(refMesa(), m); };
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
      if (!m.jugadores.some(j => j.uid == a.uid)) m.jugadores.push({ ...nuevoJugador({ uid: a.uid, displayName: a.nombre }) });
      await publicar();
    } else if (m.estado == 'mano') await jugar(a);
  } finally { await deleteDoc(d.ref); }
}

async function iniciarMano() {
  if (m.jugadores.filter(j => j.fichas > 0).length < 2) return alert('Se necesitan al menos 2 jugadores con fichas.');
  m.jugadores.forEach(j => { j.ronda = 0; j.total = 0; j.allin = false; j.actuo = false; j.doblado = j.fichas <= 0; });
  mazo = barajar(); manosMem = {}; m.comunitarias = []; m.reveladas = {}; m.fase = 'preflop'; m.estado = 'mano';
  m.boton = siguiente(m.boton);
  const sb = siguiente(m.boton), bb = siguiente(sb);
  apostar(sb, 10); apostar(bb, 20); m.apuesta = 20; // ciegas 10 / 20
  for (const j of m.jugadores.filter(j => !j.doblado)) { // cada jugador recibe sus 2 cartas en un documento privado
    manosMem[j.uid] = mazo.splice(0, 2);
    await setDoc(doc(refMesa(), 'manos', j.uid), { cartas: manosMem[j.uid] });
  }
  m.turno = siguiente(bb);
  m.mensaje = 'Nueva mano. Ciegas 10 / 20.';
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
  if (m.jugadores.filter(j => !j.doblado && !j.allin).length < 2) return cerrarRonda(); // todos all-in: se reparte todo
  m.turno = siguiente(m.boton);
}

function showdown() { // reparte el bote principal y los botes secundarios (all-in)
  const vivos = m.jugadores.filter(j => !j.doblado), pts = {}, txt = [];
  if (vivos.length > 1) vivos.forEach(j => { pts[j.uid] = mejorMano([...manosMem[j.uid], ...m.comunitarias]); m.reveladas[j.uid] = manosMem[j.uid]; });
  let previo = 0;
  for (const nivel of [...new Set(vivos.map(j => j.total))].sort((a, b) => a - b)) {
    const pozo = m.jugadores.reduce((s, j) => s + Math.min(j.total, nivel) - Math.min(j.total, previo), 0);
    const elegibles = vivos.filter(j => j.total >= nivel);
    const top = vivos.length > 1 ? elegibles.map(j => pts[j.uid]).reduce((a, b) => comparar(a, b) >= 0 ? a : b) : null;
    const gan = top ? elegibles.filter(j => comparar(pts[j.uid], top) == 0) : elegibles;
    gan.forEach((j, i) => j.fichas += Math.floor(pozo / gan.length) + (i == 0 ? pozo % gan.length : 0));
    txt.push(`${gan.map(j => j.nombre).join(' y ')} gana${gan.length > 1 ? 'n' : ''} ${pozo}` + (top ? ` con ${NOMBRES[top[0]]}` : ''));
    previo = nivel;
  }
  m.estado = 'fin'; m.fase = 'showdown'; m.turno = -1; m.mensaje = txt.join(' · ');
}

// ---------- Pantalla de la mesa ----------
function render() {
  if (!m) return;
  $('codigoMesa').textContent = codigo;
  $('bote').textContent = 'Bote: ' + m.bote;
  $('mensaje').textContent = m.mensaje || '';
  $('comunes').innerHTML = m.comunitarias.map(c => carta(c)).join('');
  $('misCartas').innerHTML = misCartas.map(c => carta(c)).join('');
  $('jugadores').innerHTML = m.jugadores.map((j, i) => `
    <div class="jugador ${i == m.turno ? 'turno' : ''} ${j.doblado ? 'fuera' : ''}">
      <b>${esc(j.nombre)}</b>${i == m.boton ? ' (D)' : ''}<br>
      Fichas: ${j.fichas}${j.ronda ? ' · apuesta ' + j.ronda : ''}${j.allin ? ' · ALL-IN' : ''}
      <div class="cartas" style="min-height:0">${(m.reveladas[j.uid] || []).map(c => carta(c, true)).join('')}</div>
    </div>`).join('');
  const turnoDe = m.jugadores[m.turno];
  const miTurno = m.estado == 'mano' && turnoDe && turnoDe.uid == usuario.uid;
  $('acciones').hidden = !miTurno;
  if (miTurno) { const falta = m.apuesta - turnoDe.ronda; $('btnIgualar').textContent = falta > 0 ? 'Igualar ' + Math.min(falta, turnoDe.fichas) : 'Pasar'; }
  $('btnIniciar').hidden = !(esHost && m.estado != 'mano' && m.jugadores.filter(j => j.fichas > 0).length > 1);
}