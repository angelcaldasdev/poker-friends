// ===== Mascotas acompañantes de la tienda y nombre de la crupier =====
// Dibujos propios en SVG. id: [nombre, precio, dibujo]
const svg = (claro, oscuro, cuerpo) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130"><defs><linearGradient id="p" x2="1" y2="1"><stop stop-color="${claro}"/><stop offset="1" stop-color="${oscuro}"/></linearGradient></defs><ellipse cx="60" cy="124" rx="40" ry="5" fill="#0005"/>${cuerpo}</svg>`;
const ojos = (iris, y = 48) => [45, 75].map(x => `<circle cx="${x}" cy="${y}" r="9" fill="#fff"/><circle cx="${x}" cy="${y}" r="7" fill="${iris}"/><ellipse cx="${x}" cy="${y}" rx="3.2" ry="5.5" fill="#111"/><circle cx="${x + 2.5}" cy="${y - 3}" r="2.3" fill="#fff"/>`).join('');
const patas = (color, borde) => [46, 74].map(x => `<ellipse cx="${x}" cy="118" rx="12" ry="8" fill="${color}" stroke="${borde}"/><path d="M${x - 4} 119v6M${x + 4} 119v6" stroke="${borde}" stroke-width="1.5"/>`).join('');
const bigotes = color => `<path d="M40 60L12 54M40 64H11M41 68L15 75M80 60l28-6M80 64h29M79 68l26 7" stroke="${color}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
const gato = ([claro, oscuro, pecho, raya, iris, bigote], ancho = 27) => svg(claro, oscuro,
  `<path d="M80 112q34 4 30-26-3-10-11-5 8 18-19 17z" fill="url(#p)" stroke="${oscuro}"/>
<ellipse cx="60" cy="93" rx="${ancho}" ry="27" fill="url(#p)"/><ellipse cx="60" cy="98" rx="${ancho - 12}" ry="19" fill="${pecho}"/>
<path d="M27 44L24 8l27 17h18L96 8l-3 36q8 35-33 35T27 44z" fill="url(#p)"/><path d="M29 16l4 19 13-9zM91 16l-4 19-13-9z" fill="#f4a9a0"/>
<path d="M49 27l4 12M60 25v14M71 27l-4 12M30 56l12 3M90 56l-12 3M${60 - ancho + 3} 90l12 4M${60 + ancho - 3} 90l-12 4" stroke="${raya}" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="60" cy="65" rx="18" ry="11" fill="${pecho}"/>${ojos(iris)}<path d="M55 59h10l-5 6z" fill="#e0707a"/><path d="M60 65q-4 7-10 2M60 65q4 7 10 2" fill="none" stroke="#5a2d22" stroke-width="1.5"/>
${bigotes(bigote)}${patas(pecho, oscuro)}<path d="M40 77q20 10 40 0" stroke="#c0392b" stroke-width="5" fill="none"/><circle cx="60" cy="85" r="5" fill="#f2c83b" stroke="#9a6a10"/>`);

const GATOS = {
  brasa: ['Charmander, gato naranja', 4000, gato(['#ffb347', '#e0781a', '#ffe6bd', '#a84f0c', '#5c8f22', '#7a3a08'], 34)],
  coco: ['Coco, cocodrilo', 3000, svg('#6fcf72', '#2f7a38',
    `<path d="M80 108q36 10 34-30-6 22-30 14z" fill="url(#p)"/><path d="M92 99l3-11 6 8zM104 92l4-10 4 10z" fill="#2f7a38"/>
<ellipse cx="60" cy="94" rx="28" ry="26" fill="url(#p)"/><ellipse cx="60" cy="99" rx="17" ry="19" fill="#e4f2a8"/><path d="M47 92h26M45 100h30M48 108h24" stroke="#b9cf6a" stroke-width="1.5"/>
<circle cx="42" cy="32" r="16" fill="url(#p)"/><circle cx="78" cy="32" r="16" fill="url(#p)"/><rect x="18" y="38" width="84" height="40" rx="20" fill="url(#p)"/>${ojos('#e8b341', 31)}
<g fill="#1f5224"><circle cx="50" cy="53" r="2.5"/><circle cx="70" cy="53" r="2.5"/><circle cx="27" cy="52" r="2"/><circle cx="93" cy="52" r="2"/></g>
<path d="M26 63q34 18 68 0" fill="none" stroke="#1f5224" stroke-width="3" stroke-linecap="round"/><path d="M34 67l4 7 4-4zM52 72l4 7 4-7zM78 70l4 4 4-7z" fill="#fff"/>
${patas('#6fcf72', '#1f5224')}`)],
  toby: ['Toby, perrito', 2800, svg('#eab272', '#bd7d3c',
    `<path d="M82 106q30-6 24-32-10-4-10 6 4 18-18 17z" fill="url(#p)"/><ellipse cx="60" cy="93" rx="28" ry="27" fill="url(#p)"/><ellipse cx="60" cy="99" rx="16" ry="20" fill="#fdeed5"/>
<circle cx="60" cy="47" r="33" fill="url(#p)"/><path d="M34 20Q6 20 12 66q16 8 24-26zM86 20q28 0 22 46-16 8-24-26z" fill="#8a5226"/><ellipse cx="60" cy="65" rx="21" ry="15" fill="#fdeed5"/>
${ojos('#6b3d1c', 44)}<ellipse cx="60" cy="58" rx="8" ry="5.5" fill="#241309"/><circle cx="58" cy="56" r="1.8" fill="#fff"/><path d="M53 70q7 20 14 0z" fill="#ec6b78"/><path d="M48 66q6 7 12 0 6 7 12 0" fill="none" stroke="#5a2d12" stroke-width="1.8"/>
<g fill="#a8713c"><circle cx="44" cy="64" r="1.3"/><circle cx="41" cy="69" r="1.3"/><circle cx="76" cy="64" r="1.3"/><circle cx="79" cy="69" r="1.3"/></g>
${patas('#fdeed5', '#bd7d3c')}<path d="M39 77q21 11 42 0" stroke="#1679b8" stroke-width="6" fill="none"/><circle cx="60" cy="87" r="6" fill="#f2c83b" stroke="#9a6a10"/>`)],
  sombra: ['Sombra, gata negra', 3000, gato(['#4a4a56', '#17171d', '#6b6b78', '#6b6b78', '#f2c83b', '#e8e8f0'])],
  nube: ['Nube, gatita blanca', 2500, gato(['#ffffff', '#d9d5cc', '#fffaf0', '#c9c4b8', '#2d8fd0', '#8d887c'])]
};

export const imagenMascota = id => GATOS[id] ? 'data:image/svg+xml,' + encodeURIComponent(GATOS[id][2]) : 'misha.svg';
export const nombreMascota = id => GATOS[id]?.[0] || 'Misha dorada';

document.head.insertAdjacentHTML('beforeend', `<style>
#tienda .rejilla.mascotas{grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}
#tienda .mascotas img{width:120px}
#tienda .mascotas b{font-size:.9rem}
.mesaWrap .mascota{width:58px;top:38px}
@media(max-width:640px){.mesaWrap .mascota{width:40px;top:32px}}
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