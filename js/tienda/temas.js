// ===== Colecciones originales para la tienda: Héroes y Piratas =====
import { MARCOS, DORSOS } from "./tienda.js";

// id, nombre, precio, borde, halo
const marcos = [
  ['rayo', 'Héroes: Rayo cósmico', 2500, '#fff36b', '#5b2bd6'],
  ['escudo', 'Héroes: Escudo estelar', 3000, '#e8f4ff', '#0f8f8a'],
  ['titan', 'Héroes: Titán de meteorito', 4500, '#b9c2b0', '#4a5a3a'],
  ['tesoro', 'Piratas: Tesoro', 2500, '#ffe28a', '#7a4a10'],
  ['marea', 'Piratas: Gran marea', 3500, '#bff4ff', '#0b4f8a']
];
// id, nombre, precio, emblema, color 1, color 2
const dorsos = [
  ['rayo', 'Héroes: Rayo', 2000, '⚡', '#5b2bd6', '#1b0f4a'],
  ['estrella', 'Héroes: Estrella', 2500, '★', '#0f8f8a', '#063b46'],
  ['ancla', 'Piratas: Ancla', 2000, '⚓', '#0b4f8a', '#062540'],
  ['calavera', 'Piratas: Calavera', 3000, '☠', '#2a2a30', '#0b0b0e']
];

let css = '';
marcos.forEach(([id, nombre, precio, borde, halo]) => {
  MARCOS.push({ id, nombre, precio });
  css += `.avatar.marco-${id}{border-color:${borde};box-shadow:0 0 0 4px ${halo},0 0 0 6px ${borde},0 0 22px ${halo}}`;
});
dorsos.forEach(([id, nombre, precio, emblema, c1, c2]) => {
  DORSOS.push({ id, nombre, precio });
  css += `.carta.dorso.d-${id}{background:radial-gradient(circle,${c1} 0 30%,${c2} 75%);border-color:#ffe28a}
.carta.dorso.d-${id}::before{content:"${emblema}";color:#ffe28a;font-size:1.3em}`;
});
document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
