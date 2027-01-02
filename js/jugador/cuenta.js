// ===== Cuenta del jugador: nombre único, editar perfil, historial y mesa activa =====
import { doc, getDoc, setDoc, writeBatch, collection, query, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// El nombre (en minúsculas y sin tildes) es el ID del documento en la colección "nombres".
// Firestore no permite crear dos documentos con el mismo ID, así que el nombre no se puede repetir.
const clave = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, '_');
const NOMBRE_VALIDO = /^[\p{L}\p{N} ._-]{3,16}$/u;

// Primer ingreso: busca un nombre libre a partir del que ya tienes (si está ocupado, agrega un número)
export async function reservarNombre(db, uid, deseado) {
  let base = (deseado || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 13).trim();
  if (base.length < 3) base = 'Jugador';
  for (let i = 0; i < 60; i++) {
    const nombre = i ? base + (i + 1) : base, ref = doc(db, 'nombres', clave(nombre));
    try {
      const existente = await getDoc(ref);
      if (existente.exists()) { if (existente.data().uid == uid) return nombre; continue; }
      await setDoc(ref, { uid });
      return nombre;
    } catch { /* alguien lo ocupó justo ahora: se prueba el siguiente */ }
  }
  throw new Error('No se encontró un nombre libre. Intenta de nuevo.');
}

// Cambio de nombre: reserva el nuevo y libera el anterior en una sola operación
export async function cambiarNombre(db, uid, viejo, nuevo) {
  nuevo = nuevo.trim().replace(/\s+/g, ' ');
  if (!NOMBRE_VALIDO.test(nuevo)) throw new Error('El nombre debe tener de 3 a 16 caracteres: letras, números, espacios, punto, guion o guion bajo.');
  const claveNueva = clave(nuevo), claveVieja = clave(viejo || ''), ocupado = new Error('Ese nombre ya está en uso. Prueba con otro.');
  if (claveNueva != claveVieja) { // si solo cambias mayúsculas o tildes, el nombre sigue siendo tuyo
    if ((await getDoc(doc(db, 'nombres', claveNueva))).exists()) throw ocupado;
    const lote = writeBatch(db);
    lote.set(doc(db, 'nombres', claveNueva), { uid });
    if (claveVieja && (await getDoc(doc(db, 'nombres', claveVieja))).data()?.uid == uid) lote.delete(doc(db, 'nombres', claveVieja));
    await lote.commit().catch(() => { throw ocupado; });
  }
  return nuevo;
}

const ETIQUETAS = { entrada: 'Entrada a mesa', salida: 'Salida de mesa', recompra: 'Recarga en mesa', recarga: 'Recarga gratis', inicio: 'Saldo inicial' };
let construido = false, refrescarUI = () => {};

// ctx: { db, obtenerUsuario, obtenerPerfil, guardar, pintar, cobrar, volver } (lo entrega app.js)
export function iniciarCuenta(ctx) {
  if (construido) return refrescarUI();
  construido = true;
  document.head.insertAdjacentHTML('beforeend', `<style>
  #lobby details{background:#10141a;border:1px solid #2b3240;border-radius:10px;padding:.2rem .8rem .7rem}
  #lobby summary{cursor:pointer;font-weight:700;padding:.6rem 0;color:var(--oro)}
  #lobby details small{display:block;opacity:.7;margin-top:.4rem}
  .histLista{max-height:240px;overflow-y:auto;font-size:.82rem}
  .histFila{display:flex;justify-content:space-between;gap:.6rem;padding:.35rem 0;border-bottom:1px solid #222836}
  .histFila small{display:block;margin:0}
  .pos{color:#35d27c;font-weight:700}.neg{color:#ff6b6b;font-weight:700}
  #mesaActiva{background:#3b2a0e;border:1px solid var(--oro);border-radius:10px;padding:.7rem}
  #mesaActiva p{margin:0 0 .5rem}
  </style>`);

  const aviso = document.createElement('div'), editar = document.createElement('details'), hist = document.createElement('details');
  aviso.id = 'mesaActiva'; aviso.hidden = true;
  editar.id = 'editarPerfil'; hist.id = 'historial';
  editar.innerHTML = `<summary>✏️ Editar perfil</summary>
    <div class="fila"><input class="nuevoNombre" maxlength="16" placeholder="Tu nombre en la mesa" aria-label="Nombre"><button class="guardarNombre">Guardar</button></div>
    <small class="msgNombre"></small>
    <small>Tu nombre es único: nadie más puede usarlo. Para cambiar tu avatar, toca tu foto.</small>`;
  hist.innerHTML = `<summary>📜 Mi historial</summary><p class="resumenHist"></p><div class="histLista"></div>`;
  document.getElementById('btnCrear').before(aviso, editar, hist);

  // ---------- Cambiar nombre ----------
  const campo = editar.querySelector('.nuevoNombre'), mensaje = editar.querySelector('.msgNombre');
  editar.querySelector('.guardarNombre').onclick = async () => {
    const perfil = ctx.obtenerPerfil(), usuario = ctx.obtenerUsuario();
    try {
      perfil.nombre = await cambiarNombre(ctx.db, usuario.uid, perfil.nombre, campo.value);
      await ctx.guardar(); ctx.pintar();
      mensaje.textContent = 'Nombre actualizado ✔ (en las mesas se verá la próxima vez que te sientes)';
    } catch (e) { mensaje.textContent = e.message; }
  };

  // ---------- Historial (movimientos de tu cuenta, no se pueden editar ni borrar) ----------
  async function cargarHistorial() {
    const perfil = ctx.obtenerPerfil(), usuario = ctx.obtenerUsuario(), lista = hist.querySelector('.histLista'), neto = perfil.neto || 0;
    hist.querySelector('.resumenHist').textContent = `Saldo: ${perfil.monedas} monedas · Resultado acumulado en mesas: ${neto > 0 ? '+' : ''}${neto}`;
    const datos = await getDocs(query(collection(ctx.db, 'usuarios', usuario.uid, 'movimientos'), orderBy('ts', 'desc'), limit(50)));
    lista.replaceChildren();
    datos.forEach(d => {
      const x = d.data(), fila = document.createElement('div'), izq = document.createElement('span'), der = document.createElement('span');
      const titulo = x.tipo == 'mano' ? `Mano ${x.mano} · mesa ${x.mesa}` : (ETIQUETAS[x.tipo] || x.tipo) + (x.mesa ? ` · mesa ${x.mesa}` : '');
      const detalle = document.createElement('small');
      detalle.textContent = (x.ts ? x.ts.toDate().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : '') +
        (x.tipo == 'mano' ? ` · en mesa: ${x.saldo}` : ` · saldo: ${x.saldo}`);
      izq.append(titulo, detalle);
      der.className = x.monto >= 0 ? 'pos' : 'neg'; der.textContent = (x.monto > 0 ? '+' : '') + x.monto;
      fila.className = 'histFila'; fila.append(izq, der); lista.append(fila);
    });
    if (!lista.children.length) lista.textContent = 'Aún no hay movimientos.';
  }
  hist.ontoggle = () => { if (hist.open) cargarHistorial().catch(console.error); };

  // ---------- Mesa activa: si cerraste sin salir, puedes volver o cobrar tus fichas ----------
  refrescarUI = () => {
    const perfil = ctx.obtenerPerfil(), mesa = perfil.enMesa;
    campo.value = perfil.nombre || '';
    aviso.hidden = !mesa;
    if (!mesa) return;
    const texto = document.createElement('p'), fila = document.createElement('div'), volver = document.createElement('button'), retirar = document.createElement('button');
    texto.textContent = `Quedaste sentado en la mesa ${mesa}.`;
    fila.className = 'fila'; volver.textContent = 'Volver a la mesa'; retirar.textContent = 'Retirar mis fichas'; retirar.className = 'sec';
    volver.onclick = () => ctx.volver(mesa);
    retirar.onclick = async () => {
      retirar.disabled = true;
      try { const n = await ctx.cobrar(mesa); alert(n > 0 ? `Se guardaron ${n} fichas en tu bolsa.` : 'No tenías fichas en esa mesa.'); }
      catch (e) { alert(e.message || e); }
      refrescarUI();
    };
    fila.append(volver, retirar);
    aviso.replaceChildren(texto, fila);
  };
  refrescarUI();
}
