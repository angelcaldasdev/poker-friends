// ===== Voz en vivo de la mesa (WebRTC): el audio viaja directo entre los jugadores =====
// Firestore solo se usa para que los navegadores se "presenten" (señalización); el audio no pasa por Firebase.
import { collection, doc, setDoc, deleteDoc, addDoc, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// STUN gratis (sin cuentas). Si a algún amigo no le llega el audio, agrega aquí un servidor TURN gratuito:
// { urls: 'turn:HOST:PUERTO', username: 'USUARIO', credential: 'CLAVE' }   (por ejemplo, de Open Relay)
const SERVIDORES_ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const LATIDO_MS = 15000;  // cada cuánto avisas que sigues en la voz
const VIVO_MS = 45000;    // sin latido en este tiempo, se considera desconectado

document.head.insertAdjacentHTML('beforeend', `<style>
#voz{background:var(--panel);border:1px solid #2b3240;border-radius:12px;padding:.8rem .9rem}
#voz .vozBarra{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}
#voz .apagado{background:var(--rojo);color:#fff}
#voz label{font-size:.85rem;opacity:.85;display:flex;gap:.3rem;align-items:center}
#voz .vozLista{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.6rem}
#voz .chip{display:flex;align-items:center;gap:.4rem;background:#232a36;border:2px solid transparent;border-radius:99px;padding:.25rem .7rem;font-size:.85rem}
#voz .chip.habla{border-color:#2ecc71;box-shadow:0 0 10px #2ecc71}
#voz .punto{width:9px;height:9px;border-radius:50%;background:#556}
#voz .chip.habla .punto{background:#2ecc71}
#voz .chip small{opacity:.6}
#voz .chip button{padding:.1rem .4rem;background:transparent;font-size:.9rem}
#voz>small{display:block;margin-top:.5rem;opacity:.6}
</style>`);

export function abrirVoz(db, codigo, usuario, nombre) {
  if (document.getElementById('voz')) return;

  // ---------- Estructura (se inserta dentro de la mesa, encima del chat) ----------
  const caja = document.createElement('div');
  caja.id = 'voz';
  caja.innerHTML = `<div class="vozBarra">
      <button class="entrarVoz">🎧 Entrar a la voz</button>
      <button class="micVoz" hidden></button>
      <label class="pulsarVoz" hidden><input type="checkbox"> Pulsar para hablar (tecla V)</label>
      <button class="salirVoz sec" hidden>Salir de la voz</button>
    </div>
    <div class="vozLista"></div>
    <small>Usa audífonos para evitar el eco. Tu micrófono solo se enciende cuando entras a la voz.</small>`;
  const mesa = document.getElementById('mesa'), ancla = document.getElementById('chat') || mesa.querySelector('.aviso');
  if (ancla) ancla.before(caja); else mesa.append(caja);

  const botonEntrar = caja.querySelector('.entrarVoz'), botonMic = caja.querySelector('.micVoz');
  const casillaPulsar = caja.querySelector('.pulsarVoz'), botonSalir = caja.querySelector('.salirVoz'), lista = caja.querySelector('.vozLista');

  // ---------- Estado ----------
  const refPresencia = doc(db, 'mesas', codigo, 'voz', usuario.uid);
  const senales = collection(db, 'mesas', codigo, 'senales');
  const miSesion = crypto.randomUUID();           // distingue esta visita de una anterior (por si recargas la página)
  const pares = {}, presentes = {}, analizadores = {}; // pares: conexiones; presentes: quién está en la voz
  let flujo, contexto, dentro = false, latido, barrido, bajaPresencia, bajaSenales, cola = Promise.resolve();
  let microActivo = true, soloPulsar = false, mantenido = false;

  // ---------- Micrófono ----------
  function aplicarMic() {
    const encendido = soloPulsar ? mantenido : microActivo;
    flujo?.getAudioTracks().forEach(pista => pista.enabled = encendido);
    botonMic.textContent = soloPulsar ? (mantenido ? '🎤 Hablando…' : '🎤 Mantén para hablar') : (microActivo ? '🎤 Micrófono activado' : '🔇 Micrófono silenciado');
    botonMic.classList.toggle('apagado', !encendido);
  }
  botonMic.onclick = () => { if (!soloPulsar) { microActivo = !microActivo; aplicarMic(); } };
  const pulsar = valor => { if (soloPulsar) { mantenido = valor; aplicarMic(); } };
  botonMic.onpointerdown = () => pulsar(true);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => botonMic.addEventListener(ev, () => pulsar(false)));
  casillaPulsar.querySelector('input').onchange = e => { soloPulsar = e.target.checked; mantenido = false; aplicarMic(); };
  const esTecla = e => e.key.toLowerCase() == 'v' && !/INPUT|TEXTAREA/.test(e.target.tagName);
  addEventListener('keydown', e => { if (esTecla(e) && !e.repeat) pulsar(true); });
  addEventListener('keyup', e => { if (esTecla(e)) pulsar(false); });

  // ---------- Quién habla (mide el volumen de cada audio) ----------
  function vigilar(clave, stream) {
    const nodo = contexto.createAnalyser();
    nodo.fftSize = 256;
    contexto.createMediaStreamSource(stream).connect(nodo); // no se conecta a los parlantes: el sonido sale por <audio>
    analizadores[clave] = { nodo, datos: new Uint8Array(nodo.frequencyBinCount) };
  }
  setInterval(() => {
    for (const [clave, a] of Object.entries(analizadores)) {
      a.nodo.getByteFrequencyData(a.datos);
      const nivel = a.datos.reduce((suma, v) => suma + v, 0) / a.datos.length;
      lista.querySelector(`[data-u="${clave}"]`)?.classList.toggle('habla', nivel > 14);
    }
  }, 150);

  // ---------- Lista de personas en la voz ----------
  const ESTADOS = { new: 'conectando…', connecting: 'conectando…', connected: '', disconnected: 'reconectando…', failed: 'sin conexión', closed: '' };
  function pintar() {
    lista.replaceChildren();
    if (!dentro) return;
    const personas = [{ uid: usuario.uid, nombre: nombre + ' (tú)' }, ...Object.entries(pares).map(([uid, p]) => ({ uid, nombre: p.nombre, par: p }))];
    personas.forEach(p => {
      const chip = document.createElement('span'), punto = document.createElement('i'), texto = document.createElement('span');
      chip.className = 'chip'; chip.dataset.u = p.uid; punto.className = 'punto';
      texto.textContent = p.nombre; // textContent: no se puede inyectar HTML
      chip.append(punto, texto);
      if (p.par) {
        const estado = document.createElement('small'), vol = document.createElement('button');
        estado.textContent = ESTADOS[p.par.pc.connectionState] || '';
        vol.type = 'button'; vol.title = 'Silenciar o activar a este jugador';
        vol.textContent = p.par.silenciado ? '🔇' : '🔊';
        vol.onclick = () => { p.par.silenciado = !p.par.silenciado; if (p.par.audio) p.par.audio.muted = p.par.silenciado; pintar(); };
        chip.append(estado, vol);
      }
      lista.append(chip);
    });
  }

  // ---------- Conexiones entre jugadores ----------
  const mandar = (para, tipo, datos) =>
    addDoc(senales, { de: usuario.uid, para, ses: miSesion, tipo, datos: JSON.stringify(datos) }).catch(console.error);

  function cerrarPar(uid) {
    const par = pares[uid];
    if (!par) return;
    par.pc.close();
    if (par.audio) { par.audio.srcObject = null; par.audio.remove(); }
    delete analizadores[uid]; delete pares[uid];
  }

  function crearPar(uid, nombreRemoto, ses) {
    cerrarPar(uid);
    const pc = new RTCPeerConnection({ iceServers: SERVIDORES_ICE }), par = { pc, ses, nombre: nombreRemoto, cola: [], silenciado: false };
    pares[uid] = par;
    flujo.getTracks().forEach(pista => pc.addTrack(pista, flujo));
    pc.onicecandidate = e => { if (e.candidate) mandar(uid, 'candidato', e.candidate.toJSON()); };
    pc.onconnectionstatechange = pintar;
    pc.ontrack = e => {
      par.audio = new Audio(); par.audio.autoplay = true; par.audio.hidden = true;
      par.audio.srcObject = e.streams[0]; par.audio.muted = par.silenciado;
      caja.append(par.audio); par.audio.play().catch(() => {});
      vigilar(uid, e.streams[0]);
    };
    pintar();
    return par;
  }

  async function ofrecer(uid) { // lo hace el jugador con el uid "menor" para que no choquen las dos ofertas
    const pc = pares[uid].pc;
    await pc.setLocalDescription(await pc.createOffer());
    mandar(uid, 'oferta', pc.localDescription.toJSON());
  }
  async function vaciarCola(par) { for (const c of par.cola.splice(0)) await par.pc.addIceCandidate(c).catch(console.error); }

  async function recibir(s) { // procesa un mensaje de señalización dirigido a mí
    const datos = JSON.parse(s.datos);
    let par = pares[s.de];
    if (!par || par.ses != s.ses) { // conexión nueva (o la otra persona recargó la página)
      if (s.tipo == 'respuesta') return;
      par = crearPar(s.de, presentes[s.de]?.nombre || 'Jugador', s.ses);
    }
    if (s.tipo == 'oferta') {
      await par.pc.setRemoteDescription(datos); await vaciarCola(par);
      await par.pc.setLocalDescription(await par.pc.createAnswer());
      mandar(s.de, 'respuesta', par.pc.localDescription.toJSON());
    } else if (s.tipo == 'respuesta') {
      await par.pc.setRemoteDescription(datos); await vaciarCola(par);
    } else if (par.pc.remoteDescription) await par.pc.addIceCandidate(datos).catch(console.error);
    else par.cola.push(datos); // el candidato llegó antes que la oferta: se guarda
  }

  function alCambiarPresencia(cambios) {
    cambios.forEach(c => {
      const uid = c.doc.id, d = c.doc.data();
      if (uid == usuario.uid) return;
      if (c.type == 'removed') { cerrarPar(uid); delete presentes[uid]; return; }
      presentes[uid] = d;
      if (Date.now() - d.latido > VIVO_MS) return; // presencia vieja (alguien que cerró sin salir)
      if (!pares[uid] || pares[uid].ses != d.sesion) {
        crearPar(uid, d.nombre, d.sesion);
        if (usuario.uid < uid) ofrecer(uid).catch(console.error);
      }
    });
    pintar();
  }
  function barrer() { // cierra a quien dejó de enviar latidos
    for (const uid of Object.keys(pares)) if (!presentes[uid] || Date.now() - presentes[uid].latido > VIVO_MS) cerrarPar(uid);
    pintar();
  }
  const escribirPresencia = () => setDoc(refPresencia, { uid: usuario.uid, nombre, sesion: miSesion, latido: Date.now() });

  // ---------- Entrar y salir de la voz ----------
  function mostrarBotones(adentro) {
    botonEntrar.hidden = adentro;
    botonMic.hidden = casillaPulsar.hidden = botonSalir.hidden = !adentro;
  }

  async function entrar() {
    if (!navigator.mediaDevices || !window.RTCPeerConnection) return alert('Tu navegador no permite la voz en vivo.');
    try { flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { return alert('Necesito permiso para usar el micrófono. Actívalo en el candado de la barra de direcciones.'); }
    contexto = new AudioContext();
    vigilar(usuario.uid, flujo);
    dentro = true; microActivo = true; soloPulsar = false; mantenido = false;
    casillaPulsar.querySelector('input').checked = false;
    aplicarMic(); mostrarBotones(true);
    // 1) primero escucho mensajes dirigidos a mí; 2) luego anuncio mi presencia; 3) luego miro quién más está
    bajaSenales = onSnapshot(query(senales, where('para', '==', usuario.uid)), snap =>
      snap.docChanges().forEach(c => {
        if (c.type != 'added') return;
        const s = c.doc.data();
        deleteDoc(c.doc.ref).catch(() => {});
        cola = cola.then(() => recibir(s)).catch(console.error);
      }), e => console.error('Voz:', e));
    await escribirPresencia();
    latido = setInterval(() => escribirPresencia().catch(() => {}), LATIDO_MS);
    barrido = setInterval(barrer, LATIDO_MS);
    bajaPresencia = onSnapshot(collection(db, 'mesas', codigo, 'voz'), snap => alCambiarPresencia(snap.docChanges()), e => console.error('Voz:', e));
    pintar();
  }

  async function salir() {
    dentro = false;
    clearInterval(latido); clearInterval(barrido);
    bajaPresencia?.(); bajaSenales?.();
    Object.keys(pares).forEach(cerrarPar);
    flujo?.getTracks().forEach(pista => pista.stop()); // apaga el micrófono
    flujo = null; contexto?.close(); contexto = null;
    Object.keys(analizadores).forEach(k => delete analizadores[k]);
    mostrarBotones(false); pintar();
    await deleteDoc(refPresencia).catch(() => {});
  }

  botonEntrar.onclick = entrar;
  botonSalir.onclick = salir;
  addEventListener('pagehide', () => { if (dentro) deleteDoc(refPresencia).catch(() => {}); });
}
