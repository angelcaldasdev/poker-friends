// ===== Chat de la mesa: mensajes de texto y notas de voz (gratis, guardado en Firestore) =====
// Las notas de voz son cortas (máx. 12 s, audio liviano) y se guardan dentro del mensaje.
// Así no necesitamos Firebase Storage, que requiere un plan de pago.
import { collection, addDoc, onSnapshot, query, orderBy, limitToLast, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const MAX_SEGUNDOS = 12;        // duración máxima de una nota de voz
const MAX_BYTES_AUDIO = 250000; // tope de tamaño (un documento de Firestore admite hasta 1 MB)

document.head.insertAdjacentHTML('beforeend', `<style>
#chat{background:var(--panel);border:1px solid #2b3240;border-radius:12px;padding:.2rem .9rem .9rem;color-scheme:dark}
#chat summary{cursor:pointer;font-weight:700;padding:.7rem 0;color:var(--oro);list-style:none}
#chat summary::-webkit-details-marker{display:none}
#chat .nuevos{background:var(--rojo);color:#fff;border-radius:99px;padding:0 .5rem;font-size:.75rem;margin-left:.4rem}
#chat .msgs{max-height:220px;overflow-y:auto;display:flex;flex-direction:column;gap:.4rem;padding:.2rem 0}
#chat .burbuja{max-width:85%;background:#232a36;border-radius:12px 12px 12px 2px;padding:.4rem .7rem;word-break:break-word}
#chat .burbuja.mia{align-self:flex-end;background:#4a3b12;border-radius:12px 12px 2px 12px}
#chat .burbuja b{display:block;font-size:.7rem;color:var(--oro)}
#chat .burbuja audio{display:block;height:34px;max-width:100%;margin-top:.3rem}
#chat form{display:flex;gap:.4rem;align-items:center;margin-top:.6rem}
#chat .estado{flex:1;color:#ff7b7b;font-weight:700}
#chat .mic{background:#2b3240;color:var(--marfil)}
#chat .mic.grabando{background:var(--rojo);color:#fff;animation:latido 1s infinite}
@keyframes latido{50%{opacity:.6}}
@media(max-width:640px){#chat .msgs{max-height:160px}}
</style>`);

export function abrirChat(db, codigo, usuario, nombre, alEscribir = () => {}) {
  if (document.getElementById('chat')) return; // ya está abierto

  // ---------- Estructura (se inserta dentro de la mesa) ----------
  const caja = document.createElement('details');
  caja.id = 'chat'; caja.open = true;
  caja.innerHTML = `<summary>Chat de la mesa <b class="nuevos" hidden></b></summary>
    <div class="msgs" aria-live="polite"></div>
    <form>
      <input class="texto" maxlength="300" placeholder="Escribe un mensaje…" autocomplete="off" aria-label="Mensaje">
      <span class="estado" hidden></span>
      <button type="button" class="cancelarNota sec" hidden title="Cancelar nota de voz">✕</button>
      <button type="button" class="mic" title="Grabar nota de voz">🎤</button>
      <button type="submit" class="mandar">Enviar</button>
    </form>`;
  const mesa = document.getElementById('mesa'), aviso = mesa.querySelector('.aviso');
  if (aviso) aviso.before(caja); else mesa.append(caja);

  const lista = caja.querySelector('.msgs'), texto = caja.querySelector('.texto'), formulario = caja.querySelector('form');
  const botonMic = caja.querySelector('.mic'), botonCancelar = caja.querySelector('.cancelarNota');
  const botonEnviar = caja.querySelector('.mandar'), estado = caja.querySelector('.estado'), contador = caja.querySelector('.nuevos');
  const coleccion = collection(db, 'mesas', codigo, 'chat');
  let sinLeer = 0, primeraCarga = true, ultimoEnvio = 0;
  ['focus', 'input'].forEach(ev => texto.addEventListener(ev, () => alEscribir())); // si te toca jugar, se reinicia tu reloj

  // ---------- Enviar ----------
  async function mandar(datos) {
    if (Date.now() - ultimoEnvio < 800) return; // anti-spam: máx. un mensaje cada 0,8 s
    ultimoEnvio = Date.now();
    try { await addDoc(coleccion, { uid: usuario.uid, nombre, ...datos, ts: serverTimestamp() }); }
    catch (e) { alert('No se pudo enviar el mensaje: ' + (e.message || e)); }
  }
  formulario.onsubmit = e => {
    e.preventDefault();
    const mensaje = texto.value.trim();
    if (!mensaje) return;
    texto.value = '';
    mandar({ texto: mensaje.slice(0, 300) });
  };

  // ---------- Recibir (los mensajes se arman con textContent: no se puede inyectar HTML) ----------
  function burbuja(d, mio) {
    const b = document.createElement('div'), quien = document.createElement('b');
    b.className = 'burbuja' + (mio ? ' mia' : '');
    quien.textContent = mio ? 'Tú' : d.nombre;
    b.append(quien);
    if (d.texto) { const t = document.createElement('span'); t.textContent = d.texto; b.append(t); }
    if (typeof d.audio == 'string' && d.audio.startsWith('data:audio/')) {
      const a = document.createElement('audio');
      a.controls = true; a.preload = 'none'; a.src = d.audio;
      b.append(a);
    }
    return b;
  }
  onSnapshot(query(coleccion, orderBy('ts'), limitToLast(50)), snap => {
    const abajo = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 60;
    let propio = false;
    snap.docChanges().forEach(c => {
      if (c.type != 'added') return;
      const d = c.doc.data(), mio = d.uid == usuario.uid;
      propio = propio || mio;
      lista.append(burbuja(d, mio));
      if (!mio && !primeraCarga && !caja.open) { sinLeer++; contador.textContent = sinLeer; contador.hidden = false; }
    });
    primeraCarga = false;
    if (abajo || propio) lista.scrollTop = lista.scrollHeight;
  }, e => console.error('Chat:', e));
  caja.ontoggle = () => { if (caja.open) { sinLeer = 0; contador.hidden = true; lista.scrollTop = lista.scrollHeight; } };

  // ---------- Notas de voz ----------
  let grabador, flujo, trozos = [], descartar = false, reloj, inicio = 0;
  const modoGrabacion = grabando => {
    texto.hidden = botonEnviar.hidden = grabando;
    estado.hidden = botonCancelar.hidden = !grabando;
    botonMic.classList.toggle('grabando', grabando);
    botonMic.textContent = grabando ? '■ Enviar' : '🎤';
  };

  async function empezar() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return alert('Tu navegador no permite grabar notas de voz.');
    try { flujo = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return alert('Necesito permiso para usar el micrófono. Actívalo en el candado de la barra de direcciones.'); }
    alEscribir(); // grabar también cuenta como "estoy ocupado"
    const formato = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(f => MediaRecorder.isTypeSupported(f));
    grabador = new MediaRecorder(flujo, formato ? { mimeType: formato, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 });
    trozos = []; descartar = false; inicio = Date.now();
    grabador.ondataavailable = e => { if (e.data.size) trozos.push(e.data); };
    grabador.onstop = terminar;
    grabador.start();
    modoGrabacion(true);
    reloj = setInterval(() => {
      const segundos = Math.floor((Date.now() - inicio) / 1000);
      estado.textContent = `Grabando ${segundos} s de ${MAX_SEGUNDOS} s`;
      if (segundos >= MAX_SEGUNDOS && grabador.state == 'recording') grabador.stop(); // se envía sola al llegar al máximo
    }, 250);
  }

  function terminar() {
    clearInterval(reloj);
    flujo.getTracks().forEach(pista => pista.stop()); // apaga el micrófono
    modoGrabacion(false);
    if (descartar) return;
    const nota = new Blob(trozos, { type: grabador.mimeType }), segundos = Math.round((Date.now() - inicio) / 1000);
    if (nota.size > MAX_BYTES_AUDIO) return alert('La nota quedó muy larga. Intenta con una más corta.');
    const lector = new FileReader();
    lector.onload = () => mandar({ audio: lector.result, seg: segundos });
    lector.readAsDataURL(nota);
  }

  botonMic.onclick = () => (grabador && grabador.state == 'recording') ? grabador.stop() : empezar();
  botonCancelar.onclick = () => { descartar = true; grabador.stop(); };
}