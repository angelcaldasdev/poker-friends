// Pruebas de Poker Friends. Se ejecutan con:  node --test
// Cargan la lógica REAL de app.js, sin navegador y sin tocar Firebase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const codigoApp = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

// Copia el trozo de app.js que va desde un texto hasta otro
function trozo(desde, hasta) {
  const a = codigoApp.indexOf(desde), b = codigoApp.indexOf(hasta, a);
  assert.ok(a >= 0 && b > a, `No encontré en app.js el bloque que empieza en: ${desde}`);
  return codigoApp.slice(a, b);
}

// Crea una mesa de mentira con el motor del juego
function crearJuego() {
  const entorno = vm.createContext({ crypto: globalThis.crypto, console });
  vm.runInContext(`
    var m = null, mazo = [], manosMem = {}, armado, reloj, cola = Promise.resolve();
    var TIEMPO = 25000, MAXIMO = 9, usuario = null;
    var setTimeout = () => 0, clearTimeout = () => {};  // el reloj se dispara a mano
    var doc = () => ({}), setDoc = async () => {}, deleteDoc = async () => {}, refMesa = () => ({});
    var alert = t => { throw new Error(t); };
    var nombreDe = u => u.displayName;
    ${trozo('const sentadosDe', "$('btnCrear')")}
    ${trozo('// ---------- Cartas', '// ---------- Pantalla de la mesa')}
    globalThis.juego = {
      iniciarMano, jugar, showdown, procesar, vencer, mejorMano, comparar,
      get mesa() { return m; }, set mesa(v) { m = v; },
      get cartas() { return manosMem; }, set cartas(v) { manosMem = v; },
      nuevaMesa(cuantos, fichas) {
        m = { entrada: fichas, estado: 'espera', boton: -1, comunitarias: [], reveladas: {}, apuesta: 0,
          jugadores: Array.from({ length: cuantos }, (_, i) => nuevoJugador({ uid: 'j' + i, displayName: 'Jugador ' + i }, '', fichas)) };
      }
    };
  `, entorno);
  return entorno.juego;
}

// Convierte "QA" + palo en el número de carta que usa el juego (0 a 51)
const carta = (valor, palo) => '23456789TJQKA'.indexOf(valor) + 13 * palo;
const mano = texto => texto.split(' ').map(x => carta(x[0], '♠♥♦♣'.indexOf(x[1])));
const totalFichas = mesa => mesa.jugadores.reduce((s, j) => s + j.fichas + (j.extra || 0) + (mesa.estado == 'mano' ? j.total : 0), 0);

test('con la misma pareja gana la carta más alta (Q-A contra Q-5)', () => {
  const j = crearJuego();
  const mesa = mano('Q♦ 9♠ 7♥ 4♣ 2♠');
  assert.ok(j.comparar(j.mejorMano([...mano('Q♠ A♥'), ...mesa]), j.mejorMano([...mano('Q♥ 5♣'), ...mesa])) > 0);
});

test('las jugadas se ordenan de menor a mayor', () => {
  const j = crearJuego();
  const jugadas = ['A♠ J♥ 8♦ 5♣ 3♠', '2♠ 2♥ 8♦ 5♣ 3♠', '2♠ 2♥ 8♦ 8♣ 3♠', '2♠ 2♥ 2♦ 5♣ 3♠', 'A♠ 2♥ 3♦ 4♣ 5♠',
    '2♠ 5♠ 7♠ 9♠ J♠', '2♠ 2♥ 2♦ 5♣ 5♠', '2♠ 2♥ 2♦ 2♣ 5♠', '5♠ 6♠ 7♠ 8♠ 9♠'].map(t => j.mejorMano(mano(t)));
  for (let i = 1; i < jugadas.length; i++) assert.ok(j.comparar(jugadas[i], jugadas[i - 1]) > 0, `falló la jugada ${i}`);
});

test('por tiempo solo se puede pasar una vez en la misma mano', async () => {
  const j = crearJuego();
  j.nuevaMesa(2, 500);
  await j.iniciarMano();
  await j.jugar({ uid: j.mesa.jugadores[j.mesa.turno].uid, tipo: 'igualar' });
  const lento = j.mesa.jugadores[j.mesa.turno];
  await j.vencer(j.mesa.jugada); // primera vez: pasa
  assert.equal(lento.doblado, false);
  while (j.mesa.jugadores[j.mesa.turno] !== lento) await j.jugar({ uid: j.mesa.jugadores[j.mesa.turno].uid, tipo: 'igualar' });
  await j.vencer(j.mesa.jugada); // segunda vez: queda fuera
  assert.equal(lento.doblado, true);
});

test('recargar entre manos suma las fichas al instante', async () => {
  const j = crearJuego();
  j.nuevaMesa(2, 500);
  j.mesa.estado = 'fin';
  j.mesa.jugadores[0].fichas = 3;
  await j.procesar({ data: () => ({ tipo: 'recarga', uid: 'j0', rid: 1 }) });
  assert.equal(j.mesa.jugadores[0].fichas, 503);
});

test('recargar durante una mano queda para la siguiente', async () => {
  const j = crearJuego();
  j.nuevaMesa(2, 500);
  await j.iniciarMano();
  await j.procesar({ data: () => ({ tipo: 'recarga', uid: 'j0', rid: 1 }) });
  assert.equal(j.mesa.jugadores[0].extra, 500);
});

test('las fichas de quien se retira van al bote, aunque haya apostado más que los demás', async () => {
  const j = crearJuego();
  j.nuevaMesa(3, 500);
  const [a, b, c] = j.mesa.jugadores;
  // a y b están all-in con 100; c había puesto 300 y se retiró
  Object.assign(a, { total: 100, fichas: 0, allin: true, doblado: false });
  Object.assign(b, { total: 100, fichas: 0, allin: true, doblado: false });
  Object.assign(c, { total: 300, fichas: 200, doblado: true });
  j.cartas = { j0: mano('A♠ A♥'), j1: mano('K♠ K♥') };
  Object.assign(j.mesa, { estado: 'mano', fase: 'river', turno: 2, comunitarias: mano('2♦ 5♣ 7♠ 9♥ J♦') });
  j.showdown();
  assert.equal(a.fichas + b.fichas + c.fichas, 700);
});

test('1000 manos al azar: no se crean ni se pierden fichas', async () => {
  const j = crearJuego();
  for (let partida = 0; partida < 1000; partida++) {
    const cuantos = 2 + Math.floor(Math.random() * 8);
    j.nuevaMesa(cuantos, 500);
    j.mesa.jugadores.forEach(p => p.fichas = 1 + Math.floor(Math.random() * 1000)); // saldos distintos
    const antes = totalFichas(j.mesa);
    await j.iniciarMano();
    let pasos = 0;
    while (j.mesa.estado == 'mano') {
      assert.ok(++pasos < 500, 'la mano no termina nunca');
      const turno = j.mesa.jugadores[j.mesa.turno], azar = Math.random();
      if (azar < 0.08) await j.vencer(j.mesa.jugada);
      else await j.jugar({ uid: turno.uid, tipo: azar < 0.25 ? 'retirarse' : azar < 0.75 ? 'igualar' : 'subir', monto: Math.floor(Math.random() * 1000) });
    }
    assert.equal(totalFichas(j.mesa), antes, `partida ${partida}: el total de fichas cambió`);
    assert.ok(j.mesa.jugadores.every(p => p.fichas >= 0), 'hay fichas negativas');
    const repartidas = [...j.mesa.comunitarias, ...Object.values(j.cartas).flat()];
    assert.equal(new Set(repartidas).size, repartidas.length, 'hay cartas repetidas');
  }
});

test('la mascota de la mesa usa una plantilla y no texto literal', () => {
  assert.match(codigoApp, /\? `<img class="mascota" src="\$\{imagenMascota\(j\.mascota\)\}"/);
});
