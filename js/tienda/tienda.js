// ===== Tienda de Poker Friends: marcos de avatar, dorsos de cartas y bebidas para enviar =====
// Se paga con las monedas de tu bolsa. Lo comprado se guarda en tu perfil (perfil.inventario).


export const MARCOS = [
  { id: 'oro', nombre: 'Marco dorado', precio: 800 },
  { id: 'hielo', nombre: 'Marco hielo', precio: 1200 },
  { id: 'neon', nombre: 'Marco neón', precio: 2000 },
  { id: 'fuego', nombre: 'Marco fuego', precio: 3500 },
  { id: 'rubi', nombre: 'Marco rubí', precio: 5000 }
];
export const DORSOS = [
  { id: 'oro', nombre: 'Dorso dorado', precio: 1000 },
  { id: 'azul', nombre: 'Dorso azul real', precio: 1500 },
  { id: 'negro', nombre: 'Dorso negro elegante', precio: 2500 },
  { id: 'neon', nombre: 'Dorso neón', precio: 4000 }
];
export const REGALOS = [ // bebidas y detalles que se envían a otro jugador desde la mesa
  { id: 'cafe', emoji: '☕', nombre: 'un café', precio: 30 },
  { id: 'cerveza', emoji: '🍺', nombre: 'una cerveza', precio: 50 },
  { id: 'pizza', emoji: '🍕', nombre: 'una pizza', precio: 60 },
  { id: 'vino', emoji: '🍷', nombre: 'una copa de vino', precio: 80 },
  { id: 'coctel', emoji: '🍹', nombre: 'un cóctel', precio: 100 },
  { id: 'rosa', emoji: '🌹', nombre: 'una rosa', precio: 120 },
  { id: 'champan', emoji: '🍾', nombre: 'una botella de champán', precio: 300 }
];

document.head.insertAdjacentHTML('beforeend', `<style>
.avatar.marco-oro{border-color:#ffd86b;box-shadow:0 0 0 3px #b8801f,0 0 14px rgba(255,216,107,.8)}
.avatar.marco-hielo{border-color:#d9f6ff;box-shadow:0 0 0 3px #5ec8ff,0 0 16px rgba(94,200,255,.9)}
.avatar.marco-neon{border-color:#00f0ff;box-shadow:0 0 0 3px #ff2bd6,0 0 18px #00f0ff}
.avatar.marco-fuego{border-color:#ff9a1f;box-shadow:0 0 0 3px #e5301b,0 0 20px #ff6a00}
.avatar.marco-rubi{border-color:#ff5a7a;box-shadow:0 0 0 3px #7a0f2b,0 0 20px #ff2a55}
.carta.dorso.d-oro{background:repeating-linear-gradient(45deg,#e0a62b 0 4px,#9a6a10 4px 8px);border-color:#fff3d0}
.carta.dorso.d-azul{background:repeating-linear-gradient(45deg,#1d3f8f 0 4px,#12285e 4px 8px)}
.carta.dorso.d-negro{background:repeating-linear-gradient(45deg,#2a2a30 0 4px,#101014 4px 8px);border-color:#e8b341}
.carta.dorso.d-neon{background:repeating-linear-gradient(45deg,#ff2bd6 0 4px,#4b0f9a 4px 8px);border-color:#00f0ff}
#tienda .rejilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:.6rem}
#tienda .producto{background:#161b24;border:1px solid #2b3240;border-radius:10px;padding:.6rem;display:flex;flex-direction:column;align-items:center;gap:.35rem;text-align:center;font-size:.8rem}
#tienda .producto button{padding:.4rem .6rem;font-size:.8rem;width:100%}
#tienda h4{margin:.8rem 0 .4rem;color:var(--oro)}
#dlgRegalos{background:var(--panel);color:var(--marfil);border:2px solid var(--oro);border-radius:14px;max-width:340px;width:90%}
#dlgRegalos::backdrop{background:rgba(0,0,0,.6)}
#dlgRegalos select{width:100%;padding:.6rem;border-radius:8px;background:#10141a;color:var(--marfil);border:1px solid #39404d;margin:.3rem 0 .6rem}
#dlgRegalos .regalosGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(80px,1fr));gap:.5rem;margin-bottom:.8rem}
#dlgRegalos .regalo{font-size:1.1rem;padding:.6rem .3rem}
.regaloVuelo{font-size:2rem;z-index:6}
</style>`);

let construida = false, refrescarTienda = () => {};

// ctx: { obtenerPerfil, guardar, pintar, anotar, alEquipar } (lo entrega app.js)
export function iniciarTienda(ctx) {
  if (construida) return refrescarTienda();
  construida = true;
  const caja = document.createElement('details'), ancla = document.getElementById('historial');
  caja.id = 'tienda';
  caja.innerHTML = '<summary>🛒 Tienda</summary><div class="contTienda"></div>';
  if (ancla) ancla.after(caja); else document.getElementById('btnCrear').before(caja);
  const contenido = caja.querySelector('.contTienda');

  async function accion(tipo, producto) { // comprar, equipar o quitar
    const perfil = ctx.obtenerPerfil(), clave = `${tipo}:${producto.id}`;
    if (!(perfil.inventario || []).includes(clave)) {
      if (perfil.monedas < producto.precio) return alert(`Te faltan ${producto.precio - perfil.monedas} monedas.`);
      if (!confirm(`¿Comprar "${producto.nombre}" por ${producto.precio} monedas?`)) return;
      perfil.monedas -= producto.precio;
      perfil.inventario = [...(perfil.inventario || []), clave];
      perfil[tipo] = producto.id; // al comprar, se equipa
      await ctx.anotar('compra', -producto.precio, producto.nombre);
    } else perfil[tipo] = perfil[tipo] == producto.id ? '' : producto.id;
    await ctx.guardar(); ctx.pintar(); ctx.alEquipar(); refrescarTienda();
  }

  function rejilla(lista, tipo) {
    const perfil = ctx.obtenerPerfil(), grid = document.createElement('div');
    grid.className = 'rejilla';
    lista.forEach(producto => {
      const tarjeta = document.createElement('div'), vista = document.createElement('span'), nombre = document.createElement('b'), boton = document.createElement('button');
      const mio = (perfil.inventario || []).includes(`${tipo}:${producto.id}`), puesto = perfil[tipo] == producto.id;
      tarjeta.className = 'producto';
      if (tipo == 'marco') { vista.className = `avatar marco-${producto.id}`; vista.style.background = '#2b3240'; vista.textContent = '♠'; }
      else vista.className = `carta dorso chica d-${producto.id}`;
      nombre.textContent = producto.nombre;
      boton.textContent = puesto ? 'Quitar ✔' : mio ? 'Equipar' : `Comprar · ${producto.precio}`;
      boton.className = mio ? 'sec' : '';
      boton.onclick = () => accion(tipo, producto);
      tarjeta.append(vista, nombre, boton); grid.append(tarjeta);
    });
    return grid;
  }
  const texto = (etiqueta, contenidoTexto) => { const e = document.createElement(etiqueta); e.textContent = contenidoTexto; return e; };

  refrescarTienda = () => contenido.replaceChildren(
    texto('h4', 'Marcos de avatar'), rejilla(MARCOS, 'marco'),
    texto('h4', 'Dorsos de cartas (los ven tus rivales)'), rejilla(DORSOS, 'dorso'),
    texto('small', '🍺 Las bebidas y detalles se envían desde la mesa, con el botón "Bebidas".'));
  refrescarTienda();
}

// ---------- Menú para enviar una bebida a otro jugador (dentro de la mesa) ----------
export function abrirRegalos({ jugadores, monedas, enviar }) {
  if (!jugadores.length) return alert('No hay otros jugadores en la mesa.');
  let dialogo = document.getElementById('dlgRegalos');
  if (!dialogo) { dialogo = document.createElement('dialog'); dialogo.id = 'dlgRegalos'; document.body.append(dialogo); }
  dialogo.innerHTML = `<h3>Enviar una bebida</h3>
    <label>Para <select class="para"></select></label>
    <p class="saldoRegalos"></p><div class="regalosGrid"></div><button class="cerrar sec">Cerrar</button>`;
  const lista = dialogo.querySelector('.para'), grid = dialogo.querySelector('.regalosGrid');
  jugadores.forEach(j => { const o = document.createElement('option'); o.value = j.uid; o.textContent = j.nombre; lista.append(o); });
  dialogo.querySelector('.saldoRegalos').textContent = `Tu saldo: ${monedas} monedas`;
  REGALOS.forEach(r => {
    const b = document.createElement('button');
    b.className = 'regalo'; b.textContent = `${r.emoji} ${r.precio}`; b.title = r.nombre; b.disabled = monedas < r.precio;
    b.onclick = async () => { dialogo.close(); await enviar(r, lista.value); };
    grid.append(b);
  });
  dialogo.querySelector('.cerrar').onclick = () => dialogo.close();
  dialogo.showModal();
}
