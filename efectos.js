// Sonidos (generados con Web Audio, sin archivos) y celebración del ganador
let ctx, musica, siguiente = 0, pulso = 0, silencio = false;
document.head.insertAdjacentHTML('beforeend', `<style>
.victoria{position:absolute;left:50%;top:55%;z-index:20;transform:translate(-50%,-50%);width:min(90%,520px);text-align:center;pointer-events:none;background:#0b0e13ee;border:3px solid var(--oro);border-radius:20px;padding:1rem;box-shadow:0 0 50px var(--oro);animation:entra .5s cubic-bezier(.2,1.6,.4,1)}
.victoria h2{font-size:clamp(1.5rem,5vw,2.6rem);color:var(--oro);margin:0}
.victoria p{margin:.3rem 0;font-size:1.2rem;font-weight:700}
@keyframes entra{from{transform:translate(-50%,-50%) scale(.3);opacity:0}}
.confeti{position:fixed;top:-12px;width:9px;height:14px;z-index:30;pointer-events:none}
#btnSonido{position:fixed;left:1rem;bottom:7rem;z-index:25;width:42px;height:42px;padding:0;border-radius:50%}
</style>`);

function nota(freq, t, dur, vol, tipo = 'sine', salida = musica) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + .02);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(salida);
  o.start(t); o.stop(t + dur);
}
function escobilla(t, vol) { // platillo suave
  const b = ctx.createBuffer(1, ctx.sampleRate * .15, ctx.sampleRate), d = b.getChannelData(0);
  d.forEach((_, i) => d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = vol;
  s.connect(f).connect(g).connect(musica); s.start(t);
}
const hz = n => 440 * 2 ** ((n - 69) / 12);
// Jazz: ii-V-I-VI con bajo caminante y acordes con swing
const ACORDES = [[62, 65, 69, 72], [59, 65, 69, 74], [60, 64, 67, 71], [61, 64, 67, 70]];
const BAJO = [[38, 41, 45, 44], [43, 47, 50, 49], [36, 40, 43, 44], [45, 43, 40, 39]];
function piano(n, t, dur, vol) { // fundamental y dos armónicos
  [1, 2, 3].forEach((h, i) => nota(hz(n) * h, t, dur / h, vol / (i * 3 + 1), i ? 'sine' : 'triangle'));
}
function tocar() {
  if (document.getElementById('mesa').hidden) return;
  if (siguiente < ctx.currentTime) siguiente = ctx.currentTime + .05;
  while (siguiente < ctx.currentTime + 1.2) {
    const c = (pulso >> 2) % 4, b = pulso % 4, t = siguiente;
    piano(BAJO[c][b], t, .9, .16); // mano izquierda
    if (b == 1 || b == 3) ACORDES[c].forEach((n, i) => piano(n, t + .4 + i * .012, 1.1, .035));
    escobilla(t, .02);
    [0, .4].forEach(d => { // melodía improvisada con swing
      if (Math.random() < .55) piano(ACORDES[c][Math.random() * 4 | 0] + 12, t + d, .8, .07);
    });
    siguiente += .65; pulso++;
  }
}
addEventListener('pointerdown', () => { // el navegador exige un clic antes de sonar
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  musica = ctx.createGain();
  musica.gain.value = silencio || propia ? 0 : .7;
  musica.connect(ctx.destination);
  setInterval(tocar, 200);
});

let propia = false; // Spotify cargado: se calla el jazz, los efectos siguen
addEventListener('musica-propia', ev => { propia = ev.detail; if (musica) musica.gain.value = silencio || propia ? 0 : .7; });

const boton = document.createElement('button');
boton.id = 'btnSonido'; boton.title = 'Activar o silenciar sonido'; boton.textContent = '🔊';
boton.onclick = () => {
  silencio = !silencio;
  boton.textContent = silencio ? '🔇' : '🔊';
  if (musica) musica.gain.value = silencio || propia ? 0 : .7;
};
document.body.append(boton);

export function limpiarVictoria() {
  document.querySelector('.victoria')?.remove();
}

export function celebrar(ganadores) {
  limpiarVictoria();
  const mesa = document.querySelector('.mesaWrap'), caja = document.createElement('div');
  caja.className = 'victoria';
  ganadores.forEach(g => {
    const h = document.createElement('h2'), p = document.createElement('p');
    h.textContent = `🏆 ¡${g.nombre} gana!`;
    p.textContent = `+${g.monto} fichas ${g.mano}`;
    caja.append(h, p);
    for (let k = 0; k < 14; k++) { // fichas del bote hacia el ganador
      const f = document.createElement('span');
      f.className = 'ficha voladora';
      mesa.append(f);
      f.animate([{ left: '50%', top: '55%' }, { left: `${g.x + (k % 5 - 2) * 1.5}%`, top: `${g.y + (k % 3) * 2}%` }],
        { duration: 1000, delay: k * 90, easing: 'ease-in', fill: 'both' }).onfinish = () => setTimeout(() => f.remove(), 800);
    }
  });
  mesa.append(caja);
  setTimeout(() => caja.remove(), 6000);
  for (let k = 0; k < 80; k++) {
    const c = document.createElement('i');
    c.className = 'confeti';
    c.style.cssText = `left:${Math.random() * 100}vw;background:hsl(${Math.random() * 360} 90% 60%)`;
    document.body.append(c);
    c.animate([{ transform: 'none' }, { transform: `translateY(105vh) rotate(${Math.random() * 900}deg)` }],
      { duration: 2000 + Math.random() * 2000, fill: 'both' }).onfinish = () => c.remove();
  }
  if (ctx && !silencio) { // fanfarria
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => nota(hz(n), t + i * .12, .4, .2, 'square', ctx.destination));
    [72, 76, 79, 84].forEach(n => nota(hz(n), t + .55, 1.3, .12, 'sawtooth', ctx.destination));
  }
}