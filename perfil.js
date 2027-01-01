import { nombreMascota } from "./mascotas.js";
// ===== Perfil de un compañero de mesa: estadísticas, forma de juego y compras =====
import { MARCOS, DORSOS } from "./tienda.js";

const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;

// Resumen público que viaja con el jugador a la mesa (sin correo ni saldo)
export function resumen(perfil) {
  const s = perfil.stats || {};
  return {
    manos: s.manos || 0, ganadas: s.ganadas || 0, subir: s.subir || 0,
    igualar: s.igualar || 0, retirarse: s.retirarse || 0,
    inventario: perfil.inventario || []
  };
}

const nombreItem = clave => {
  const [tipo, id] = clave.split(':');
  if (tipo == 'mascota') return nombreMascota(id);
  return (tipo == 'marco' ? MARCOS : DORSOS).find(x => x.id == id)?.nombre || id;
};

document.head.insertAdjacentHTML('beforeend', `<style>
#jugadores .avatar{pointer-events:auto;cursor:pointer}
#dlgPerfil{background:#121a2e;color:var(--marfil);border:2px solid var(--oro);border-radius:16px;width:min(92vw,420px);text-align:center}
#dlgPerfil::backdrop{background:#000a}
#dlgPerfil .medidores{display:flex;justify-content:space-around;gap:.5rem;margin:.8rem 0}
#dlgPerfil .aro{width:78px;height:78px;margin:0 auto .3rem;border-radius:50%;display:grid;place-items:center;font-weight:800;background:radial-gradient(#121a2e 56%,transparent 58%),conic-gradient(var(--c) var(--v),#2b3654 0)}
#dlgPerfil .chips{display:flex;flex-wrap:wrap;gap:.4rem;justify-content:center;margin-bottom:.8rem}
#dlgPerfil .chips span{border:1px solid var(--oro);border-radius:99px;padding:.2rem .7rem;font-size:.8rem}
</style>`);

export function verPerfil(jugador) {
  const f = jugador.ficha || {};
  let d = document.getElementById('dlgPerfil');
  if (!d) { d = document.createElement('dialog'); d.id = 'dlgPerfil'; document.body.append(d); }
  const acciones = (f.subir || 0) + (f.igualar || 0) + (f.retirarse || 0);
  const agresivo = pct(f.subir || 0, (f.subir || 0) + (f.igualar || 0));
  const estilo = acciones < 10 ? 'Aún hay pocos datos' : agresivo >= 40 ? 'Juego agresivo' : agresivo >= 20 ? 'Juego equilibrado' : 'Juego pasivo';
  const aro = (valor, color, texto) => `<div><div class="aro" style="--v:${valor}%;--c:${color}">${valor}%</div><small>${texto}</small></div>`;
  d.innerHTML = `<h2></h2><p>${f.manos || 0} manos · ${f.ganadas || 0} ganadas (${pct(f.ganadas, f.manos)}%)</p><b>${estilo}</b>
    <div class="medidores">${aro(agresivo, '#ff4d6d', 'Agresividad')}${aro(pct(f.subir, acciones), '#e8b341', 'Sube')}${aro(pct(f.retirarse, acciones), '#5ec8ff', 'Se retira')}</div>
    <h4>Sus compras</h4><div class="chips"></div><button>Cerrar</button>`;
  d.querySelector('h2').textContent = jugador.nombre;
  const chips = d.querySelector('.chips');
  (f.inventario || []).forEach(clave => {
    const c = document.createElement('span'); c.textContent = nombreItem(clave); chips.append(c);
  });
  if (!chips.children.length) chips.textContent = 'Todavía no compró nada.';
  d.querySelector('button').onclick = () => d.close();
  d.showModal();
}