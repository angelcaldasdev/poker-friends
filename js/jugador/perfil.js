import { nombreMascota } from "../tienda/mascotas.js";
// ===== Perfil de un compañero de mesa: estadísticas, forma de juego y compras =====
import { MARCOS, DORSOS } from "../tienda/tienda.js";

const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;

// Resumen público que viaja con el jugador a la mesa (sin correo ni saldo)
export function resumen(perfil) {
  const s = perfil.stats || {};
  return {
    manos: s.manos || 0, ganadas: s.ganadas || 0, subir: s.subir || 0,
    igualar: s.igualar || 0, retirarse: s.retirarse || 0,
    maxGanancia: s.maxGanancia || 0, maxPerdida: s.maxPerdida || 0,
    desde: perfil.creado || 0,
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
#dlgPerfil .datos{display:flex;gap:.6rem;margin:.8rem 0}
#dlgPerfil .datos div{flex:1;border:1px solid #2b3654;border-radius:10px;padding:.5rem}
#dlgPerfil .datos small{display:block}
#dlgPerfil .pos{color:#35d27c}
#dlgPerfil .neg{color:#ff6b6b}
#avisoVisita{position:fixed;top:1rem;left:50%;transform:translateX(-50%);z-index:50;width:max-content;max-width:92%;background:#121a2e;color:#fff;border:2px solid var(--oro);border-radius:99px;padding:.6rem 1.2rem}
#dlgPerfil .medidores{display:flex;justify-content:space-around;gap:.5rem;margin:.8rem 0}
#dlgPerfil .aro{width:78px;height:78px;margin:0 auto .3rem;border-radius:50%;display:grid;place-items:center;font-weight:800;background:radial-gradient(#121a2e 56%,transparent 58%),conic-gradient(var(--c) var(--v),#2b3654 0)}
#dlgPerfil .chips{display:flex;flex-wrap:wrap;gap:.4rem;justify-content:center;margin-bottom:.8rem}
#dlgPerfil .chips span{border:1px solid var(--oro);border-radius:99px;padding:.2rem .7rem;font-size:.8rem}
</style>`);

// ---------- Tipo de jugador según cómo apuesta ----------
function tipoDeJugador(acciones, agresividad, retiro) {
  if (acciones < 10) return ['🐣 Novato', 'Aún hay pocos datos para conocer su estilo.'];
  const selectivo = retiro >= 35; // se retira seguido: elige bien sus manos
  const agresivo = agresividad >= 35; // prefiere subir antes que igualar
  if (selectivo && agresivo) return ['🦈 Tiburón', 'Juega pocas manos, pero las ataca.'];
  if (selectivo) return ['🪨 La Roca', 'Espera buenas cartas y arriesga poco.'];
  if (agresivo) return ['🔥 Arriesgado', 'Entra a muchas manos y sube seguido.'];
  return ['🐟 Curioso', 'Entra a muchas manos y casi siempre iguala.'];
}

const fechaDeIngreso = ms => ms
  ? new Date(ms).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })
  : 'Sin dato';

// ---------- Aviso: "Fulano visitó tu perfil" ----------
export function avisarVisita(nombre) {
  document.getElementById('avisoVisita')?.remove();
  const aviso = document.createElement('div');
  aviso.id = 'avisoVisita';
  aviso.setAttribute('role', 'status');
  aviso.textContent = `👀 ${nombre} visitó tu perfil`;
  document.body.append(aviso);
  setTimeout(() => aviso.remove(), 5000);
}

export function verPerfil(jugador) {
  const f = jugador.ficha || {};
  let d = document.getElementById('dlgPerfil');
  if (!d) { d = document.createElement('dialog'); d.id = 'dlgPerfil'; document.body.append(d); }
  const acciones = (f.subir || 0) + (f.igualar || 0) + (f.retirarse || 0);
  const agresivo = pct(f.subir || 0, (f.subir || 0) + (f.igualar || 0));
  const [tipo, descripcion] = tipoDeJugador(acciones, agresivo, pct(f.retirarse, acciones));
  const aro = (valor, color, texto) => `<div><div class="aro" style="--v:${valor}%;--c:${color}">${valor}%</div><small>${texto}</small></div>`;
  d.innerHTML = `<h2></h2><p>${f.manos || 0} manos · ${f.ganadas || 0} ganadas (${pct(f.ganadas, f.manos)}%)</p><b>${tipo}</b><br><small>${descripcion}</small>
    <div class="datos">
      <div><small>Máxima ganancia</small><b class="pos">+${Number(f.maxGanancia) || 0}</b></div>
      <div><small>Máxima pérdida</small><b class="neg">${Number(f.maxPerdida) || 0}</b></div>
    </div>
    <small>📅 Se unió: ${fechaDeIngreso(f.desde)}</small>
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