// ===== Revelado con suspenso, reparto automático y victoria sin tapar las cartas =====
const ESPERA = 10; // segundos antes de repartir la siguiente mano
const $ = id => document.getElementById(id);
const comunes = $('comunes'), mensaje = $('mensaje'), mesa = document.querySelector('.mesaWrap');

document.head.insertAdjacentHTML('beforeend', `<style>
@keyframes voltear{0%{transform:rotateY(180deg) scale(1.15);filter:brightness(0)}49%{filter:brightness(0)}50%{filter:brightness(1)}100%{transform:none}}
body>.victoria{position:fixed;top:.5rem;left:50%;transform:translateX(-50%);animation:none;padding:.5rem 1rem;width:min(94%,520px)}
body>.victoria h2{font-size:1.4rem}
body>.victoria p{font-size:1rem}
.cartaVuelo{position:absolute;z-index:6;pointer-events:none}
</style>`);

// ---------- Cartas comunes una por una ----------
let turnos = [], finRevelado = 0, carteles = [];
new MutationObserver(() => {
  const cartas = [...comunes.children], ahora = Date.now();
  if (cartas.length < turnos.length) { // mano nueva
    turnos = []; finRevelado = 0;
    carteles.forEach(clearTimeout);
    document.querySelector('body>.victoria')?.remove();
  }
  const nuevas = cartas.length - turnos.length;
  if (nuevas > 0) {
    let cuando = Math.max(ahora, finRevelado);
    for (let i = turnos.length; i < cartas.length; i++) {
      // el turn y el river esperan más, para el suspenso
      cuando += i < 3 ? 350 : 1600;
      turnos[i] = cuando;
    }
    finRevelado = cuando + 700;
    mensaje.style.visibility = 'hidden';
    carteles.push(setTimeout(() => mensaje.style.visibility = '', finRevelado - ahora));
  }
  cartas.forEach((c, i) => c.style.animation = `voltear .7s ${turnos[i] - ahora}ms both`);
}).observe(comunes, { childList: true });

// ---------- El cartel de victoria espera a la última carta y sale arriba ----------
new MutationObserver(cambios => cambios.forEach(c => c.addedNodes.forEach(n => {
  if (!n.classList?.contains('victoria')) return;
  n.remove();
  const copia = n.cloneNode(true); // efectos.js borra el original a los 6 s
  carteles.push(setTimeout(() => {
    document.body.append(copia);
    setTimeout(() => copia.remove(), 5000);
  }, Math.max(0, finRevelado - Date.now())));
}))).observe(mesa, { childList: true });

// ---------- La crupier reparte ----------
let manoAnterior = '';
new MutationObserver(() => {
  const mano = $('misCartas').textContent;
  if (!mano || mano == manoAnterior) return;
  manoAnterior = mano;
  const asientos = [...document.querySelectorAll('#jugadores .asiento:not(.fuera)')];
  [0, 1].forEach(vuelta => asientos.forEach((a, i) => {
    const carta = document.createElement('span');
    carta.className = 'carta dorso chica cartaVuelo';
    carta.style.animation = 'none';
    mesa.append(carta);
    carta.animate([{ left: '48%', top: '18%' }, { left: a.style.left, top: a.style.top }],
      { duration: 450, delay: (vuelta * asientos.length + i) * 130, fill: 'both' }).onfinish = () => carta.remove();
  }));
}).observe($('misCartas'), { childList: true });

// ---------- Reparto automático (el botón solo aparece en el navegador del crupier) ----------
let desde = 0;
setInterval(() => {
  const boton = $('btnIniciar');
  if (boton.hidden || $('mesa').hidden) { desde = 0; return; }
  desde ||= Date.now();
  const faltan = ESPERA - Math.floor((Date.now() - desde) / 1000);
  boton.textContent = `Repartiendo en ${Math.max(0, faltan)} s`;
  if (faltan <= 0) { desde = 0; boton.click(); }
}, 500);
