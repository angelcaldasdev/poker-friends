// ===== Acceso: crear cuenta, iniciar sesión, "recordarme" y recuperar contraseña =====
// Las cuentas viven en Firebase Authentication (en sus servidores, con la contraseña protegida).
// En el navegador solo se guarda la SESIÓN (un permiso temporal), nunca la contraseña.
import { GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, sendPasswordResetEmail, setPersistence, browserLocalPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const NOMBRE_VALIDO = /^[\p{L}\p{N} ._-]{3,16}$/u;
const ERRORES = {
  'auth/email-already-in-use': 'Ese correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.',
  'auth/invalid-email': 'El correo no es válido.',
  'auth/weak-password': 'La contraseña es muy débil: usa al menos 6 caracteres.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'No existe una cuenta con ese correo.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
  'auth/popup-closed-by-user': 'Cerraste la ventana de Google antes de terminar.',
  'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes.',
  'auth/cancelled-popup-request': ''
};
const mensajeError = e => ERRORES[e.code] ?? e.message;

// app.js espera a que termine el registro antes de crear el perfil (así el nombre elegido se respeta)
let registro = Promise.resolve();
export const esperarRegistro = () => registro.catch(() => {});

export function montarAcceso(auth) {
  const $ = id => document.getElementById(id);
  const nombre = $('nombre'), correo = $('correo'), clave = $('clave'), botonEntrar = $('btnEntrar'), botonCrear = $('btnRegistrar');

  document.head.insertAdjacentHTML('beforeend', `<style>
  .opcionesAcceso{display:flex;flex-direction:column;gap:.4rem;text-align:left;font-size:.85rem}
  .opcionesAcceso label{display:flex;gap:.5rem;align-items:center}
  .opcionesAcceso input{flex:none;width:1rem;height:1rem;padding:0;accent-color:var(--oro)}
  .opcionesAcceso a{color:var(--oro)}
  #msgAcceso{min-height:1.3em;margin:0;font-size:.9rem;color:#ff9b9b}
  #msgAcceso.ok{color:#7dffa8}
  </style>`);

  // ---------- Elementos nuevos (se insertan en la pantalla de inicio de sesión) ----------
  const clave2 = document.createElement('input'), opciones = document.createElement('div'), mensaje = document.createElement('p');
  clave2.id = 'clave2'; clave2.type = 'password'; clave2.placeholder = 'Repite la contraseña'; clave2.autocomplete = 'new-password';
  opciones.className = 'opcionesAcceso';
  opciones.innerHTML = `<label><input type="checkbox" class="recordar" checked> Recordarme en este dispositivo</label>
    <label><input type="checkbox" class="mostrar"> Mostrar contraseña</label>
    <a href="#" class="olvide">¿Olvidaste tu contraseña?</a>`;
  mensaje.id = 'msgAcceso'; mensaje.setAttribute('aria-live', 'polite');
  clave.after(clave2); clave2.after(opciones); $('login').querySelector('.fila').after(mensaje);

  const recordar = opciones.querySelector('.recordar');
  const avisar = (texto, bien = false) => { mensaje.textContent = texto; mensaje.classList.toggle('ok', bien); };
  try { correo.value = localStorage.getItem('pf-correo') || ''; } catch { /* modo privado: no hay almacenamiento */ }

  // "Recordarme": la sesión se guarda en el navegador (localStorage) o solo hasta cerrar la pestaña
  const aplicarPersistencia = () => setPersistence(auth, recordar.checked ? browserLocalPersistence : browserSessionPersistence).catch(() => {});
  const guardarCorreo = () => { // solo el correo, nunca la contraseña
    try { recordar.checked ? localStorage.setItem('pf-correo', correo.value.trim()) : localStorage.removeItem('pf-correo'); } catch { /* sin almacenamiento */ }
  };

  // ---------- Dos modos: entrar o crear cuenta ----------
  let modo = 'entrar';
  function poner(nuevo) {
    modo = nuevo;
    nombre.hidden = clave2.hidden = nuevo != 'crear';
    nombre.placeholder = 'Tu nombre en el juego (3 a 16 caracteres, único)';
    botonEntrar.textContent = nuevo == 'crear' ? 'Ya tengo cuenta' : 'Entrar';
    botonCrear.textContent = nuevo == 'crear' ? 'Crear mi cuenta' : 'Crear cuenta nueva';
    botonEntrar.className = nuevo == 'crear' ? 'sec' : '';
    botonCrear.className = nuevo == 'crear' ? '' : 'sec';
    avisar('');
  }

  botonEntrar.onclick = async () => {
    if (modo == 'crear') return poner('entrar');
    if (!correo.value.trim() || !clave.value) return avisar('Escribe tu correo y tu contraseña.');
    try {
      await aplicarPersistencia(); guardarCorreo();
      await signInWithEmailAndPassword(auth, correo.value.trim(), clave.value);
    } catch (e) { avisar(mensajeError(e)); }
  };

  botonCrear.onclick = () => {
    if (modo == 'entrar') return poner('crear');
    const nombreElegido = nombre.value.trim().replace(/\s+/g, ' ');
    if (!NOMBRE_VALIDO.test(nombreElegido)) return avisar('El nombre debe tener de 3 a 16 caracteres: letras, números, espacios, punto, guion o guion bajo.');
    if (!correo.value.trim()) return avisar('Escribe tu correo.');
    if (clave.value.length < 6) return avisar('La contraseña debe tener al menos 6 caracteres.');
    if (clave.value != clave2.value) return avisar('Las contraseñas no coinciden.');
    registro = (async () => {
      await aplicarPersistencia(); guardarCorreo();
      const cuenta = await createUserWithEmailAndPassword(auth, correo.value.trim(), clave.value);
      await updateProfile(cuenta.user, { displayName: nombreElegido }); // si el nombre está ocupado, el juego te asigna uno parecido
    })();
    registro.catch(e => avisar(mensajeError(e)));
  };

  $('btnGoogle').onclick = async () => {
    try { await aplicarPersistencia(); await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (e) { avisar(mensajeError(e)); }
  };

  opciones.querySelector('.olvide').onclick = async e => {
    e.preventDefault();
    if (!correo.value.trim()) return avisar('Escribe tu correo arriba y vuelve a pulsar el enlace.');
    try {
      await sendPasswordResetEmail(auth, correo.value.trim());
      avisar('Te enviamos un correo para crear una nueva contraseña. Revisa también la carpeta de spam.', true);
    } catch (err) { avisar(mensajeError(err)); }
  };

  opciones.querySelector('.mostrar').onchange = e => [clave, clave2].forEach(campo => campo.type = e.target.checked ? 'text' : 'password');
  [nombre, correo, clave, clave2].forEach(campo => campo.onkeydown = e => { if (e.key == 'Enter') (modo == 'entrar' ? botonEntrar : botonCrear).click(); });
  poner('entrar');
}
