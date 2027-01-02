// ===== Diseño nuevo, cuenta de invitado y Misha de la buena fortuna =====
import { signInAnonymously, updateProfile, setPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="css/diseno.css">');
const PRECIO_MISHA = 5000;

export function montarInvitado(auth) {
  const caja = document.createElement('div');
  caja.className = 'fila';
  caja.innerHTML = '<input maxlength="16" placeholder="Apodo de invitado"><button class="sec">Jugar como invitado</button>';
  const campo = caja.querySelector('input'), boton = caja.querySelector('button');
  boton.onclick = async () => {
    const apodo = campo.value.trim();
    if (apodo.length < 3) return alert('Escribe un apodo de al menos 3 caracteres.');
    boton.disabled = true;
    try {
      sessionStorage.setItem('pf-apodo', apodo);
      await setPersistence(auth, browserSessionPersistence); // termina al cerrar la pestaña
      const c = await signInAnonymously(auth);
      await updateProfile(c.user, { displayName: apodo });
    } catch (e) {
      alert(e.code == 'auth/admin-restricted-operation' ? 'Falta activar el acceso anónimo en Firebase.' : e.message);
    }
    boton.disabled = false;
  };
  document.querySelector('#login .aviso').before(caja);
}

let listo = false;
export function iniciarExtras(ctx) {
  const tienda = document.getElementById('tienda');
  if (listo || !tienda) return;
  listo = true;
  tienda.open = true;

  const rapidas = document.createElement('div'); // entradas con un toque
  rapidas.className = 'mesasRapidas';
  [50, 100, 500, 1000].forEach(n => {
    const b = document.createElement('button');
    b.textContent = n;
    b.onclick = () => document.getElementById('montoMesa').value = n;
    rapidas.append(b);
  });
  document.getElementById('btnCrear').before(rapidas);

  const contenido = tienda.querySelector('.contTienda');
  function pintarMisha() {
    if (contenido.querySelector('.mishaCard')) return;
    const perfil = ctx.obtenerPerfil(), tengo = (perfil.inventario || []).includes('mascota:misha');
    const tarjeta = document.createElement('div');
    tarjeta.className = 'mishaCard';
    tarjeta.innerHTML = `<img src="img/misha.svg" alt="Misha dorada"><div><h4>Misha, buena fortuna poker</h4>
      <small>Tu gatita dorada te acompaña en la mesa (adorno).</small></div>
      <button>${perfil.mascota == 'misha' ? 'Quitar ✔' : tengo ? 'Llevar a la mesa' : 'Comprar · ' + PRECIO_MISHA}</button>`;
    tarjeta.querySelector('button').onclick = async () => {
      if (!tengo) {
        if (perfil.monedas < PRECIO_MISHA) return alert(`Te faltan ${PRECIO_MISHA - perfil.monedas} monedas.`);
        if (!confirm(`¿Comprar a Misha por ${PRECIO_MISHA} monedas?`)) return;
        perfil.monedas -= PRECIO_MISHA;
        perfil.inventario = [...(perfil.inventario || []), 'mascota:misha'];
        perfil.mascota = 'misha';
        ctx.anotar(-PRECIO_MISHA);
      } else perfil.mascota = perfil.mascota == 'misha' ? '' : 'misha';
      await ctx.guardar(); ctx.pintar();
      contenido.querySelector('.mascotas')?.remove(); tarjeta.remove(); // el observador la vuelve a dibujar
    };
    contenido.prepend(tarjeta);
  }
  new MutationObserver(pintarMisha).observe(contenido, { childList: true });
  pintarMisha();
}