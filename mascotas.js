// ===== Mascotas acompañantes de la tienda y nombre de la crupier =====
// id: [nombre, precio, pelaje, manchas, ojos]
const GATOS = {
  brasa: ['Charmander, gato naranja', 4000, '<path d="M72 100q28 2 20-28" fill="none" stroke="#e8851f" stroke-width="12" stroke-linecap="round"/><ellipse cx="50" cy="82" rx="33" ry="27" fill="#f39a2d"/><ellipse cx="50" cy="90" rx="19" ry="17" fill="#ffe2b0"/><path d="M19 40L17 10l22 13h22l22-13-2 30q6 28-31 28T19 40z" fill="#f39a2d"/><path d="M41 24l3 11M50 23v13M59 24l-3 11M20 74l11 3M19 86l12 1M80 74l-11 3M81 86l-12 1" stroke="#a84f0c" stroke-width="4" stroke-linecap="round"/><ellipse cx="50" cy="55" rx="17" ry="10" fill="#ffe2b0"/><g fill="#4b7a1f"><circle cx="38" cy="43" r="6"/><circle cx="62" cy="43" r="6"/></g><g fill="#111"><circle cx="38" cy="43" r="3"/><circle cx="62" cy="43" r="3"/></g><path d="M46 50h8l-4 5zM50 55q-4 6-8 2M50 55q4 6 8 2" fill="#d9726b" stroke="#6b3408" stroke-width="1.5"/>'],
  coco: ['Coco, cocodrilo', 3000, '<path d="M66 96q30 10 30-20-8 12-26 6z" fill="#3f8f45"/><ellipse cx="46" cy="82" rx="27" ry="25" fill="#4aa552"/><ellipse cx="46" cy="87" rx="15" ry="18" fill="#d8eb9a"/><g fill="#4aa552"><circle cx="30" cy="22" r="13"/><circle cx="62" cy="22" r="13"/><rect x="14" y="26" width="64" height="38" rx="19"/></g><g fill="#fff"><circle cx="30" cy="21" r="8"/><circle cx="62" cy="21" r="8"/></g><g fill="#111"><circle cx="31" cy="22" r="4"/><circle cx="61" cy="22" r="4"/><circle cx="38" cy="38" r="2"/><circle cx="54" cy="38" r="2"/></g><path d="M20 48q26 14 52 0" fill="none" stroke="#1f5224" stroke-width="3"/><path d="M28 52l4 7 4-5M56 54l4 5 4-7" fill="#fff"/>'],
  toby: ['Toby, perrito', 2800, '<path d="M72 92q22-4 16-26" fill="none" stroke="#b9773a" stroke-width="9" stroke-linecap="round"/><ellipse cx="50" cy="82" rx="26" ry="26" fill="#d99a58"/><ellipse cx="50" cy="88" rx="14" ry="18" fill="#fbe8cd"/><circle cx="50" cy="40" r="29" fill="#d99a58"/><path d="M28 18Q4 20 10 54q12 6 20-20zM72 18q24 2 18 36-12 6-20-20z" fill="#8a5226"/><ellipse cx="50" cy="52" rx="16" ry="12" fill="#fbe8cd"/><g fill="#2a1a10"><circle cx="39" cy="36" r="5"/><circle cx="61" cy="36" r="5"/><ellipse cx="50" cy="47" rx="6" ry="4"/></g><path d="M45 57q5 12 10 0z" fill="#e0606b"/>'],
  sombra: ['Sombra, gata negra', 3000, '#2b2b33', '#55555f', '#f2c83b'],
  nube: ['Nube, gatita blanca', 2500, '#f4f1ea', '#b9b6ae', '#2d7fb8']
};
const dibujo = ([, , pelo, mancha, ojo]) => pelo[0] == '<'
  ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 110">${pelo}</svg>` : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 110"><path d="M68 98q28 4 22-26" fill="none" stroke="${mancha}" stroke-width="10" stroke-linecap="round"/><ellipse cx="50" cy="80" rx="25" ry="27" fill="${pelo}"/><path d="M24 38L20 6l22 16h16L80 6l-4 32q4 26-26 26T24 38z" fill="${pelo}"/><path d="M42 22l4 14M50 21v15M58 22l-4 14" stroke="${mancha}" stroke-width="4" stroke-linecap="round"/><g fill="${ojo}"><circle cx="39" cy="42" r="6"/><circle cx="61" cy="42" r="6"/></g><path d="M39 38v8M61 38v8" stroke="#111" stroke-width="3"/><path d="M46 51h8l-4 5z" fill="#d9726b"/></svg>`;

export const imagenMascota = id => GATOS[id] ? 'data:image/svg+xml,' + encodeURIComponent(dibujo(GATOS[id])) : 'misha.svg';
export const nombreMascota = id => GATOS[id]?.[0] || 'Misha dorada';

document.head.insertAdjacentHTML('beforeend', `<style>
#tienda .mascotas img{width:70px}
.nombreCrupier{position:absolute;left:50%;top:21%;transform:translateX(-50%);z-index:3;background:#0b0e13;color:var(--oro);border:1px solid var(--oro);border-radius:99px;padding:0 .8rem;font:800 .85rem Fraunces,serif}
.oyente{position:absolute;left:12px;top:46px;font-size:1.1rem;z-index:4}
</style>`);
document.querySelector('.mesaWrap').insertAdjacentHTML('beforeend', '<span class="nombreCrupier">Aby</span>');

let listo = false;
export function iniciarMascotas(ctx) {
  const contenido = document.querySelector('#tienda .contTienda');
  if (listo || !contenido) return;
  listo = true;
  function pintar() {
    if (contenido.querySelector('.mascotas')) return;
    const perfil = ctx.obtenerPerfil(), rejilla = document.createElement('div');
    rejilla.className = 'rejilla mascotas';
    Object.entries(GATOS).forEach(([id, [nombre, precio]]) => {
      const clave = 'mascota:' + id, mio = (perfil.inventario || []).includes(clave), puesto = perfil.mascota == id;
      const t = document.createElement('div');
      t.className = 'producto';
      t.innerHTML = `<img src="${imagenMascota(id)}" alt=""><b>${nombre}</b><button>${puesto ? 'Quitar ✔' : mio ? 'Llevar a la mesa' : 'Comprar · ' + precio}</button>`;
      t.querySelector('button').onclick = async () => {
        if (!mio) {
          if (perfil.monedas < precio) return alert(`Te faltan ${precio - perfil.monedas} monedas.`);
          if (!confirm(`¿Comprar "${nombre}" por ${precio} monedas?`)) return;
          perfil.monedas -= precio;
          perfil.inventario = [...(perfil.inventario || []), clave];
          ctx.anotar(-precio);
        }
        perfil.mascota = puesto ? '' : id;
        await ctx.guardar(); ctx.pintar();
        rejilla.remove();
        contenido.querySelector('.mishaCard')?.remove(); // se redibujan con el estado nuevo
      };
      rejilla.append(t);
    });
    const misha = contenido.querySelector('.mishaCard');
    misha ? misha.after(rejilla) : contenido.prepend(rejilla);
  }
  new MutationObserver(pintar).observe(contenido, { childList: true });
  pintar();
}
