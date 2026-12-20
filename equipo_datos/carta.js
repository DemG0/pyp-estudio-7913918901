(() => {
'use strict';
const BASE = (document.currentScript && document.currentScript.dataset.base) || 'equipo_datos/';
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const f1 = n => Math.round(n * 100) / 100;
const hsl = (h, s, l) => `hsl(${f1(h)},${f1(s)}%,${f1(l)}%)`;
const poner = (el, k, v) => { if (el && el.getAttribute(k) !== String(v)) el.setAttribute(k, v); };   // no repinta si no cambia

/* === P0 · ESCENARIO === */
// Un dedo gira, pellizco acerca, doble toque da la vuelta. Con ratón: arrastrar, rueda y doble clic.
const P0 = {
  fondoCentro: '#2a2833', fondoBorde: '#07070a',
  alto: 900, perspectiva: 1400,
  sensibilidad: 0.4, inercia: 0.92, vuelta: 0.03,
  zoom: 1, zoomMin: 0.6, zoomMax: 3,
  brillo: 0.35, brilloTamano: 0.6, brilloRecorrido: 0.9,
  sombra: 0.55
};
const escena = $('#escena'), carta = $('#carta'), sombra = $('#sombra'), raiz = document.documentElement.style;
const CALMA = matchMedia('(prefers-reduced-motion: reduce)');
const E = { rx: 0, ry: 0, vx: 0, vy: 0, lado: 0, arrastre: false, ultimoMov: 0, movido: 0,
            punteros: new Map(), pinch: null, tap: null, hBase: 400, hPuesto: -1, zFijo: 1 };

// Sitio y tamaño: la carta (con las líneas del marco que sobresalen) lo más grande que quepa encima de los botones.
function medir() {
  const w = escena.clientWidth, libre = escena.clientHeight;
  let m = 0;
  for (let n = 1; n <= 4; n++) if (P1['l' + n + 'Grosor'] > 0) m = Math.max(m, Math.max(P1['l' + n + 'Arriba'], P1['l' + n + 'Abajo']) + P1['l' + n + 'Grosor'] / 2);
  m = MARCOS[P1.forma]?.fuera ?? m / 1000;
  E.hBase = Math.max(120, Math.min(P0.alto, libre * 0.9 / (1 + 2 * m), w * 0.92 / (P1.proporcion + 2 * m)));
  raiz.setProperty('--prop', P1.proporcion);
  raiz.setProperty('--cy', f1(libre / 2) + 'px');
  escena.style.perspectiveOrigin = `50% ${f1(libre / 2)}px`;
  E.hPuesto = -1; seguir();
}
function ponerZoom(z) { P0.zoom = clamp(z, P0.zoomMin, P0.zoomMax); seguir(); }
function fijarZoom() { if (Math.abs(P0.zoom - 1) < 0.08) P0.zoom = 1; E.zFijo = P0.zoom; seguir(); }   // al soltar se redibuja nítida
function voltear() { E.lado ^= 1; E.vx = E.vy = 0; seguir(); }
function empezarPellizco() {
  const [a, b] = [...E.punteros.values()];
  E.arrastre = false; E.vx = E.vy = 0; E.tap = null;
  E.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: P0.zoom };
}
escena.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  escena.setPointerCapture(e.pointerId);
  E.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (E.punteros.size > 1) empezarPellizco();
  else { E.arrastre = true; E.vx = E.vy = 0; E.movido = 0; escena.classList.add('arrastrando'); }
  seguir();
});
escena.addEventListener('pointermove', e => {
  const p = E.punteros.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y, s = P0.sensibilidad;
  p.x = e.clientX; p.y = e.clientY;
  if (E.pinch) {
    const [a, b] = [...E.punteros.values()];
    ponerZoom(E.pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / E.pinch.d);
    return;
  }
  if (!E.arrastre) return;
  E.ry += dx * s;
  E.rx = clamp(E.rx - dy * s, -75, 75);
  E.vy = E.vy * 0.4 + dx * s * 0.6;
  E.vx = E.vx * 0.4 - dy * s * 0.6;
  E.movido += Math.abs(dx) + Math.abs(dy);
  E.ultimoMov = performance.now();
  seguir();
});
function soltar(e) {
  if (!E.punteros.delete(e.pointerId)) return;
  if (E.punteros.size > 1) return empezarPellizco();
  if (E.punteros.size === 1) { E.pinch = null; fijarZoom(); E.arrastre = true; E.movido = 99; return; }   // el dedo que queda sigue girando
  const t = performance.now();
  if (t - E.ultimoMov > 80 || CALMA.matches) E.vx = E.vy = 0;
  if (e.type === 'pointerup' && E.movido < 10) {               // doble toque (y doble clic)
    const u = E.tap;
    if (u && t - u.t < 350 && Math.hypot(e.clientX - u.x, e.clientY - u.y) < 60) { voltear(); E.tap = null; }
    else E.tap = { t, x: e.clientX, y: e.clientY };
  } else E.tap = null;
  E.arrastre = false;
  escena.classList.remove('arrastrando');
  seguir();
}
escena.addEventListener('pointerup', soltar);
escena.addEventListener('pointercancel', soltar);
escena.addEventListener('wheel', e => {
  e.preventDefault(); ponerZoom(P0.zoom * Math.exp(-e.deltaY * 0.0012));
  clearTimeout(fijarZoom.t); fijarZoom.t = setTimeout(fijarZoom, 150);
}, { passive: false });
for (const g of ['gesturestart', 'touchmove']) escena.addEventListener(g, e => e.preventDefault(), { passive: false });   // iPhone: ni zoom ni rebote de página

// Bucle: a tope mientras se mueve; quieta, el brillo va a 30 por segundo. Con «reducir movimiento» se para del todo.
let cuadro = 0, tPrev = 0, tPintado = 0;
function seguir() { if (!cuadro && !document.hidden) cuadro = requestAnimationFrame(bucle); }
function bucle(t) {
  cuadro = 0;
  const k = clamp((t - tPrev) / 16.667, 0, 4); tPrev = t;
  let mueve = E.arrastre || !!E.pinch || E.hPuesto < 0 || P0.zoom !== E.zPintado;
  if (!E.arrastre && !E.pinch) {
    E.ry += E.vy * k; E.rx = clamp(E.rx + E.vx * k, -75, 75);
    const fr = Math.pow(P0.inercia, k); E.vx *= fr; E.vy *= fr;
    // el frente (o el dorso, si está dada la vuelta) más cercano al giro actual
    const base = E.lado * 180 + 360 * Math.round((E.ry - E.lado * 180) / 360);
    const s = CALMA.matches ? 1 : 1 - Math.pow(1 - P0.vuelta, k);
    const dy = base - E.ry, dx = -E.rx;
    if (Math.abs(dy) + Math.abs(dx) + Math.abs(E.vx) + Math.abs(E.vy) > 0.03) { E.ry += dy * s; E.rx += dx * s; mueve = true; }
    else { E.ry = base; E.rx = E.vx = E.vy = 0; }
  }
  if (mueve || t - tPintado > 30) {
    tPintado = t;
    pintarGiro();
    pintarBrillo(CALMA.matches ? 0 : t / 1000);
  }
  if (mueve || !CALMA.matches) seguir();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(cuadro); cuadro = 0; } else { tPrev = performance.now(); seguir(); } });
CALMA.addEventListener('change', seguir);

const VE = { f: true, b: false };   // qué cara se ve (la otra no se pinta)
function pintarGiro() {
  const h = E.hBase * E.zFijo, z = P0.zoom / E.zFijo;
  if (Math.abs(h - E.hPuesto) > 0.05) { raiz.setProperty('--h', f1(h) + 'px'); E.hPuesto = h; colocarCanto(h); }
  E.zPintado = P0.zoom;
  const ay = E.ry * Math.PI / 180, ax = E.rx * Math.PI / 180, sy = Math.sin(ay), sx = Math.sin(ax), cara = Math.cos(ay) * Math.cos(ax);
  carta.style.transform = `scale3d(${z},${z},${z}) rotateX(${E.rx}deg) rotateY(${E.ry}deg)`;
  sombra.style.opacity = P0.sombra;
  sombra.style.transform = `translateY(${f1(h * z * 0.56)}px) scale(${f1(z * (0.75 + 0.25 * Math.abs(Math.cos(ay))))}, ${f1(z)})`;
  VE.f = cara > -0.45; VE.b = cara < 0.45;
  $('#frente').style.visibility = VE.f ? '' : 'hidden'; $('#dorso').style.visibility = VE.b ? '' : 'hidden';
  // brillo blanco que recorre la cara según el giro, y borde metálico que se desliza con él
  const rec = P0.brilloRecorrido * 0.8, op = P0.brillo * (0.55 + 0.45 * Math.min(1, Math.abs(sy) + Math.abs(sx)));
  for (const [p, g] of [['f', -1], ['b', 1]]) {
    const b = B[p]; if (!VE[p] || !b) continue;
    poner(b.br, 'cx', f1(0.5 + g * sy * rec)); poner(b.br, 'cy', f1(0.35 + sx * rec)); poner(b.brR, 'opacity', f1(op * (p === 'f' && b.atras ? FONDO.brilloCara[P1.forma].luz : 1)));
    if (p === 'f') poner(b.foto, 'transform', `translate(${f1(sy * FOTO.mueve)} ${f1(-sx * FOTO.mueve)})`);
    if (p === 'f' && b.atras) pintarFondo(b, sy, sx);
    poner(b.met, 'gradientTransform', `translate(${f1(g * sy * 0.5 + sx * 0.3)} ${f1(sx * 0.5)}) rotate(${f1(g * sy * 35)} 0.5 0.5)`);
  }
}

// Fondo dibujado: las capas se separan un poco al girar y una franja de luz recorre el oro (de frente está apagada).
function pintarFondo(b, sy, sx) {
  const W = Math.round(1000 * P1.proporcion), H = 1000, D = Math.hypot(W, H);
  const mueve = (el, m) => { m = clamp(m, -FONDO.tope, FONDO.tope); poner(el, 'transform', `translate(${f1(sy * m)} ${f1(-sx * m)})`); };
  mueve(b.atras, -FONDO.atras); mueve(b.delante, FONDO.delante);
  const op = f1(FONDO.brilloOro * suave(clamp(Math.hypot(sy, sx) * 2.2, 0, 1)));
  if (op > 0) ponerDegradado(b.oroLuz, W, H, FONDO.oroAngulo, 0.5 - (sy - sx * 0.6) * FONDO.oroRecorrido, FONDO.oroCada * D);
  poner(b.oroA, 'opacity', op); poner(b.oroD, 'opacity', op);
}

/* === P1 · FORMA === */
// Las cuatro siluetas y sus líneas de marco, tal cual en carta_2.html.
const TIPOS_CARTA = {   // medidas sacadas de cada referencia (unidades: carta de 1000 de alto)
  r1: { nombre: 'R1 · Oro', rareza: 'R1 · Oro raro',
        v: { proporcion: 0.715, hombro: 102, repisa: 3, muescaAncho: 82, muescaHondo: 52, muescaAngulo: 90, muescaCurva: 1, cupula: 0.39,
             coronaAncho: 0, coronaAlto: 0, coronaPico: 0, coronaOnda: 0, ladoDentro: 0, ladoSalto: 259,
             punta: 145, esquinaAncho: 77, esquinaAlto: 75, puntaCurva: 0.65, abajoDentro: 0, suaveMuesca: 0, suaveCorona: 0, suaveAbajo: 0, numerosBajar: 0, borde: 3, canto: 6, metal: 0.8,
             l1Grosor: 0, l1Arriba: 0, l1Abajo: 0, l1Cruce: 0.5, l1Largo: 0.3, l1Desde: 0, l1Hasta: 1,
             l2Grosor: 0, l2Arriba: 0, l2Abajo: 0, l2Cruce: 0.5, l2Largo: 0.3, l2Desde: 0, l2Hasta: 1,
             l3Grosor: 0, l3Arriba: 0, l3Abajo: 0, l3Cruce: 0.5, l3Largo: 0.3, l3Desde: 0, l3Hasta: 1,
             l4Grosor: 0, l4Arriba: 0, l4Abajo: 0, l4Cruce: 0.5, l4Largo: 0.3, l4Desde: 0, l4Hasta: 1 } },
  r2: { nombre: 'R2 · TOTW', rareza: 'R2 · TOTW',
        v: { proporcion: 0.706, hombro: 150, repisa: 0, muescaAncho: 142, muescaHondo: 41, muescaAngulo: 38, muescaCurva: 0.44, cupula: 0,
             coronaAncho: 84, coronaAlto: 34, coronaPico: 10, coronaOnda: 26, ladoDentro: 0, ladoSalto: 300,
             punta: 115, esquinaAncho: 199, esquinaAlto: 75, puntaCurva: 0.32, abajoDentro: 0, suaveMuesca: 75, suaveCorona: 12, suaveAbajo: 24, numerosBajar: 40, borde: 3, canto: 6, metal: 0.8,
             l1Grosor: 7, l1Arriba: 0, l1Abajo: 14, l1Cruce: 0.5, l1Largo: 0.06, l1Desde: 0.47, l1Hasta: 1,
             l2Grosor: 7, l2Arriba: -16, l2Abajo: -16, l2Cruce: 0.5, l2Largo: 0.3, l2Desde: 0, l2Hasta: 1,
             l3Grosor: 5, l3Arriba: 0, l3Abajo: 0, l3Cruce: 0.5, l3Largo: 0.3, l3Desde: 0.5, l3Hasta: 1,
             l4Grosor: 0, l4Arriba: 0, l4Abajo: 0, l4Cruce: 0.5, l4Largo: 0.3, l4Desde: 0, l4Hasta: 1 } },
  r3: { nombre: 'R3 · Icono', rareza: 'R3 · Icono',
        v: { proporcion: 0.706, hombro: 150, repisa: 0, muescaAncho: 142, muescaHondo: 41, muescaAngulo: 38, muescaCurva: 0.44, cupula: 0,
             coronaAncho: 84, coronaAlto: 34, coronaPico: 10, coronaOnda: 26, ladoDentro: 0, ladoSalto: 300,
             punta: 115, esquinaAncho: 199, esquinaAlto: 75, puntaCurva: 0.32, abajoDentro: 0, suaveMuesca: 75, suaveCorona: 12, suaveAbajo: 24, numerosBajar: 40, borde: 3, canto: 6, metal: 0.8,
             l1Grosor: 7, l1Arriba: 0, l1Abajo: 14, l1Cruce: 0.5, l1Largo: 0.06, l1Desde: 0.47, l1Hasta: 1,
             l2Grosor: 7, l2Arriba: -16, l2Abajo: -16, l2Cruce: 0.5, l2Largo: 0.3, l2Desde: 0, l2Hasta: 1,
             l3Grosor: 5, l3Arriba: 0, l3Abajo: 0, l3Cruce: 0.5, l3Largo: 0.3, l3Desde: 0.5, l3Hasta: 1,
             l4Grosor: 0, l4Arriba: 0, l4Abajo: 0, l4Cruce: 0.5, l4Largo: 0.3, l4Desde: 0, l4Hasta: 1 } },
  r4: { nombre: 'R4 · TOTY', rareza: 'R4 · TOTY',
        v: { proporcion: 0.706, hombro: 150, repisa: 0, muescaAncho: 142, muescaHondo: 41, muescaAngulo: 38, muescaCurva: 0.44, cupula: 0,
             coronaAncho: 84, coronaAlto: 34, coronaPico: 10, coronaOnda: 26, ladoDentro: 0, ladoSalto: 300,
             punta: 115, esquinaAncho: 199, esquinaAlto: 75, puntaCurva: 0.32, abajoDentro: 0, suaveMuesca: 75, suaveCorona: 12, suaveAbajo: 24, numerosBajar: 40, borde: 3, canto: 6, metal: 0.8,
             l1Grosor: 2, l1Arriba: 12, l1Abajo: 12, l1Cruce: 0.5, l1Largo: 0.3, l1Desde: 0, l1Hasta: 1,
             l2Grosor: 1.5, l2Arriba: 24, l2Abajo: 24, l2Cruce: 0.5, l2Largo: 0.3, l2Desde: 0.12, l2Hasta: 0.94,
             l3Grosor: 1.5, l3Arriba: 36, l3Abajo: 36, l3Cruce: 0.5, l3Largo: 0.3, l3Desde: 0.25, l3Hasta: 0.8,
             l4Grosor: 1.5, l4Arriba: -14, l4Abajo: -14, l4Cruce: 0.5, l4Largo: 0.3, l4Desde: 0, l4Hasta: 1 } },
};
const P1 = { forma: 'r1', ...TIPOS_CARTA.r1.v, bordeColor: '#9b7429' };
// Suavizado: pasa el contorno a puntos muy juntos y hace la media de cada punto con sus vecinos.
// El tamaño de la ventana (radio, en unidades de la carta) depende de la zona: así cada pico se vuelve curva.
function puntosSegs(ini, segs, paso) {
  const pts = [ini]; let a = ini;
  const bez = (ps, t) => { let q = ps; while (q.length > 1) q = q.slice(1).map((p, i) => [q[i][0] + (p[0] - q[i][0]) * t, q[i][1] + (p[1] - q[i][1]) * t]); return q[0]; };
  for (const sg of segs) {
    const ps = [a, ...sg.slice(1)], e = ps[ps.length - 1];
    let largo = 0; for (let i = 1; i < ps.length; i++) largo += Math.hypot(ps[i][0] - ps[i - 1][0], ps[i][1] - ps[i - 1][1]);
    const n = Math.max(1, Math.ceil(largo / paso));
    for (let i = 1; i <= n; i++) pts.push(sg[0] === 'L' ? [a[0] + (e[0] - a[0]) * i / n, a[1] + (e[1] - a[1]) * i / n] : bez(ps, i / n));
    a = e;
  }
  return pts;
}
let CONTORNO = null;
function suavizarContorno(pico, segs, W, H, radio) {
  const paso = 2;
  const der = puntosSegs(pico, segs, 0.5);                           // mitad derecha, de arriba a abajo
  const todo = der.concat(der.slice(1, -1).reverse().map(q => [W - q[0], q[1]]));
  // reparto uniforme por longitud
  const u = [todo[0]]; let resto = 0;
  for (let i = 1; i <= todo.length; i++) {
    const a = todo[i - 1], b = todo[i % todo.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = paso - resto;
    while (t <= l) { u.push([a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]); t += paso; }
    resto = l - (t - paso);
  }
  const n = u.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.round(radio(u[i]) / paso + 0.25);
    if (k < 1) { out[i] = u[i]; continue; }
    let sx = 0, sy = 0, sw = 0;
    for (let j = -k; j <= k; j++) { const q = u[(i + j + n) % n], w = 1 - Math.abs(j) / (k + 1); sx += q[0] * w; sy += q[1] * w; sw += w; }
    out[i] = [sx / sw, sy / sw];
  }
  return { d: 'M' + out.map(q => f1(q[0]) + ' ' + f1(q[1])).join(' L') + ' Z', pts: out };
}
// Marco: cada línea es el contorno desplazado hacia fuera (+) o hacia dentro (−).
// La separación pasa de «arriba» a «abajo» alrededor de «cruce»; «desde/hasta» recortan la línea por alturas.
// Quita los bucles pequeños que salen al desplazar una línea hacia dentro en un pico (p. ej. la corona).
function sinBucles(p) {
  const cruza = (a, b, c, d) => { const r = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(r) < 1e-9) return null;
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / r, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / r;
    return t > 0 && t < 1 && u > 0 && u < 1 ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : null; };
  const out = []; let i = 0;
  while (i < p.length) {
    out.push(p[i]); let salto = false;
    if (i + 1 < p.length) for (let j = Math.min(p.length - 2, i + 60); j >= i + 2; j--) {
      const x = cruza(p[i], p[i + 1], p[j], p[j + 1]); if (x) { out.push(x); i = j + 1; salto = true; break; } }
    if (!salto) i++;
  }
  return out;
}
function marcoLineas(W, H, trazo) {
  const pts = CONTORNO; if (!pts) return '';
  const n = pts.length, sal = [];
  const nor = pts.map((p, i) => { const a = pts[(i - 9 + n) % n], b = pts[(i + 9) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [ty / l, -tx / l]; });
  for (let L = 1; L <= 4; L++) {
    const g = P1['l' + L + 'Grosor'] || 0; if (g <= 0) continue;
    const ar = P1['l' + L + 'Arriba'] || 0, ab = P1['l' + L + 'Abajo'] || 0, cr = P1['l' + L + 'Cruce'] ?? 0.5, la = Math.max(0.005, P1['l' + L + 'Largo'] ?? 0.3);
    const de = P1['l' + L + 'Desde'] ?? 0, ha = P1['l' + L + 'Hasta'] ?? 1;
    const dentro = i => { const y = pts[i][1] / H; return y >= de && y <= ha; };
    const pos = i => { const y = pts[i][1] / H, t = clamp((y - cr) / la + 0.5, 0, 1), sm = t * t * (3 - 2 * t), o = ar + (ab - ar) * sm;
      return [pts[i][0] + nor[i][0] * o, pts[i][1] + nor[i][1] * o]; };
    const tramos = [];   // trozos seguidos de la línea (puntos desplazados)
    let ini = 0; while (ini < n && dentro(ini)) ini++;
    if (ini === n) tramos.push({ p: pts.map((_, i) => pos((i + (n >> 2)) % n)), cerrado: true });   // empieza en un lado, no en el pico
    else { let cur = null;
      for (let k = 1; k <= n; k++) { const i = (ini + k) % n;
        if (dentro(i)) { if (!cur) tramos.push(cur = { p: [], cerrado: false }); cur.p.push(pos(i)); } else cur = null; } }
    const d = tramos.map(t => { const q = sinBucles(t.p); return q.length > 1 ? 'M' + q.map(v => f1(v[0]) + ' ' + f1(v[1])).join(' L') + (t.cerrado ? ' Z' : '') : ''; }).join(' ');
    if (d) sal.push(`<path d="${d}" fill="none" stroke="${trazo}" stroke-width="${g}" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  return sal.join('');
}
function mezclaColor(a, b, t) {
  const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
function defsMetal(p) {
  const c = /^#[0-9a-f]{6}$/i.test(P1.bordeColor) ? P1.bordeColor : '#9b7429', m = clamp(P1.metal || 0, 0, 1);
  const cl = mezclaColor(c, '#ffffff', 0.65 * m), co = mezclaColor(c, '#000000', 0.5 * m);
  return `<linearGradient id="${p}Metal" x1="0" y1="0" x2="1" y2="1" spreadMethod="reflect">
    <stop offset="0" stop-color="${co}"/><stop offset="0.3" stop-color="${cl}"/><stop offset="0.45" stop-color="${c}"/>
    <stop offset="0.62" stop-color="${cl}"/><stop offset="1" stop-color="${co}"/></linearGradient>`;
}
// Silueta FC 26: cúpula con muesca cóncava en las esquinas, corona en el centro, escalones laterales y punta de escudo.
// Se dibuja la mitad derecha (de arriba al centro a abajo al centro) y la izquierda sale en espejo.
function pathFC26(W, H) {
  const cx = W / 2;
  const h = clamp(P1.hombro, 0, H * 0.4), ma = clamp(P1.muescaHondo, 0, h);
  const ld = clamp(P1.ladoDentro, 0, cx * 0.3), sal = P1.ladoSalto, conSalto = ld > 0 && sal > h && sal < H - P1.punta;
  const re = clamp(P1.repisa, 0, cx * 0.5), mw = clamp(P1.muescaAncho, 0, cx - ld - re - 1);
  const cw = clamp(P1.coronaAncho, 0, cx - ld - re - mw - 1), ch = clamp(P1.coronaAlto, 0, h - ma);
  const b = H - clamp(P1.punta, 0, H * 0.4), ad = clamp(P1.abajoDentro, 0, cx * 0.3);
  const ew = clamp(P1.esquinaAncho, 0, cx - ad - 1), eh = clamp(P1.esquinaAlto, 0, H - b - ad);
  const k = 0.5523;                                  // cuarto de elipse con bézier
  const R = x => W - x;                              // x medida desde el borde derecho
  const xm = ld + re + mw, ym = h - ma;              // donde la muesca toca la cúpula
  const xc = cx - cw;                                // donde la corona toca la cúpula (desde la derecha)
  const kc = xm + clamp(P1.cupula, 0, 1) * (xc - xm);
  const xb = ad + ew, yb = b + ad + eh;              // fin de la esquina de abajo
  const kp = xb + clamp(P1.puntaCurva, 0, 1) * (cx - xb);
  const pico = [cx, cw > 0 ? clamp(ch - (P1.coronaPico ?? ch), 0, ch) : 0];   // el pico sube «coronaPico» sobre los bordes de la corona
  const segs = [];                                   // [tipo, ...puntos]; el último punto es el final
  if (cw > 0) segs.push(['C', [cx + cw * 0.25, ch + P1.coronaOnda], [cx + cw * 0.6, ch + P1.coronaOnda], [R(xc), ch]]);
  segs.push(['Q', [R(kc), ch], [R(xm), ym]]);
  const ang = clamp(P1.muescaAngulo ?? 90, 0, 90) * Math.PI / 180, lm = (Math.sin(ang) * ma + Math.cos(ang) * mw) * k;   // salida de la muesca desde la cúpula
  segs.push(['C', [R(xm - Math.cos(ang) * lm), ym + Math.sin(ang) * lm], [R(ld + re + mw * (1 - k)), h], [R(ld + re), h]]);
  segs.push(['L', [R(ld), h]]);
  // Muesca curva: 0 = diagonal recta del lateral a la corona; 1 = muesca y cúpula enteras.
  const mc = clamp(P1.muescaCurva ?? 1, 0, 1);
  if (mc < 1) {
    const A = [R(ld), h], B = [R(xc), ch], dx = A[0] - B[0] || 1;
    for (let i = cw > 0 ? 1 : 0; i < segs.length; i++) for (let j = 1; j < segs[i].length; j++) {
      const q = segs[i][j], u = clamp((q[0] - B[0]) / dx, 0, 1), L = [B[0] + u * dx, B[1] + u * (A[1] - B[1])];
      segs[i][j] = [L[0] + (q[0] - L[0]) * mc, L[1] + (q[1] - L[1]) * mc];
    }
  }
  if (conSalto) segs.push(['L', [R(ld), sal]], ['L', [W, sal + ld]]);
  segs.push(['L', [W, b]]);
  if (ad > 0) segs.push(['L', [R(ad), b + ad]]);
  segs.push(['Q', [R(ad), yb], [R(xb), yb]]);
  segs.push(['Q', [R(kp), yb], [cx, H]]);
  const f = q => f1(q[0]) + ' ' + f1(q[1]), m = q => [W - q[0], q[1]];
  const sM = P1.suaveMuesca || 0, sC = cw > 0 ? (P1.suaveCorona || 0) : 0, sB = P1.suaveAbajo || 0;
  {
    const J = segs[cw > 0 ? 1 : 0][2];               // pico donde la muesca toca la cúpula (lado derecho)
    const picosCorona = cw > 0 ? [pico, segs[0][3]] : [];
    // radio entero cerca de cada pico, que se apaga al alejarse (en los dos lados)
    const cerca = (q, P, r) => r > 0 ? r * clamp(2 - Math.min(Math.hypot(q[0] - P[0], q[1] - P[1]), Math.hypot(q[0] - (W - P[0]), q[1] - P[1])) / r, 0, 1) : 0;
    const res = suavizarContorno(pico, segs, W, H, q => {
      if (q[1] >= H * 0.5) return sB;
      return Math.max(cerca(q, J, sM), ...picosCorona.map(P => cerca(q, P, sC)));
    });
    CONTORNO = res.pts;                              // puntos del borde, para las líneas del marco
    if (sM > 0 || sC > 0 || sB > 0) return res.d;
  }
  let d = 'M' + f(pico);
  for (const sg of segs) d += ' ' + sg[0] + sg.slice(1).map(f).join(' ');
  for (let i = segs.length - 1; i >= 0; i--) {      // vuelta por la izquierda, en espejo y al revés
    const sg = segs[i], ini = i ? segs[i - 1][segs[i - 1].length - 1] : pico;
    const ctrl = sg.slice(1, -1).reverse();
    d += ' ' + sg[0] + [...ctrl, ini].map(q => f(m(q))).join(' ');
  }
  return d + ' Z';
}
// Canto: capas de la silueta apiladas en Z entre la cara y el dorso.
function construirCanto(d, W, H, color) {
  const n = clamp(Math.ceil(P1.canto * E.hBase / 620 / 0.8) + 1, 2, 10);
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}" fill="${color}"/></svg>`;
  $('#cantos').innerHTML = `<div class="capa">${svg}</div>`.repeat(n);
}
function colocarCanto(h) {
  const t = P1.canto * h / 620, capas = $('#cantos').children, n = capas.length;
  for (let i = 0; i < n; i++) capas[i].style.transform = `translateZ(${f1(-t / 2 + t * (i + 0.5) / n)}px)`;
  $('#frente').style.transform = `translateZ(${f1(t / 2 + 0.3)}px)`;
  $('#dorso').style.transform = `translateZ(${f1(-t / 2 - 0.3)}px) rotateY(180deg)`;
}

/* === P1 · MARCOS CALCADOS === */
// Calcados de las plantillas vacías (referencias/plantillas). Unidades de la carta: 1000 de alto. R3 usa el de R2.
const SILUETA_ESP = "M353 0C377.5 32.6 402.9 62.2 435.4 17C507.3 11 589.2 79.9 653.9 106.5C671.5 113.8 687.7 116 705.7 119.6L706 564.7L706 759.6C706 794.2 708.7 830.2 704.3 864.6C701.5 886.4 692.6 907.1 673.5 919.3C628 948.4 558.7 942.6 507.3 951.1C453.3 959.9 401.8 975.3 353 1000C304.3 975.3 252.8 959.9 198.8 951.1C147.4 942.6 78.1 948.4 32.6 919.3C13.5 907.1 4.6 886.4 1.8 864.6C-2.6 830.2 0.1 794.2 0.1 759.6L0.1 564.7L0.4 119.6C18.4 116 34.6 113.8 52.2 106.5C116.9 79.9 198.8 11 270.7 17C303.2 62.2 328.6 32.6 353 0Z";
const PIEZAS = { r2: "M715 757.7C713.9 765.9 714.6 775.4 714.6 784C714.6 817.2 718.4 857 707.6 888.3C695.1 924.5 666.5 937.3 631.6 946C614.9 950.2 598.6 953.4 581.6 955.4L535.8 958.1C513.4 960.8 491.7 964.5 469.6 969.2C458.9 971.5 442.2 974 433.6 979.3C435.1 980.7 436.4 981.6 438.7 982.6L462.1 976.5C477.9 972.6 494 969.7 510 967.1L525.2 964.9L536.7 967.6L550.2 966.4C577.9 964.2 604.3 963.1 631.2 955.8C651.5 950.2 672.3 944.8 689.1 931.4C724.5 903.2 722.8 853.2 722.8 812.1L722.6 765.3C720.2 762.5 717.7 759.8 715 757.7ZM-16.4 765.2L-16.5 813.3C-16.5 853.6 -18.3 904.8 17.6 931.9C35 945 55 949.9 75.5 956C101.9 963.8 128.7 964.2 155.9 966.4L169.4 967.6L180.9 964.9L196.1 967.1C212.1 969.7 228.2 972.7 244 976.5L267.4 982.6C269.5 981.6 271.1 980.7 272.7 979.4C263.9 973.7 247.3 971.9 236.6 969.3C214.7 964 192.8 960.8 170.5 958.1L124.1 955.4C90.3 951.3 39.6 943 15.2 917.2C6.4 907.9 1 896.1 -2.6 884C-12 852.4 -8.3 816.3 -8.3 783.4C-8.3 774.9 -7.7 765.7 -8.6 757.8C-11.4 759.7 -14 762.4 -16.4 765.2ZM-35.3 749.5C-32.7 747.5 -30.1 744.9 -27.7 742.1L-27.7 287.4C-31 289.6 -35.1 294.3 -36 298.7L-36 688.8C-36 705.2 -38.1 735.5 -35.3 749.5ZM734 287.1L733.8 742C736.3 744.9 739 747.8 741.8 749.5L742.1 298.1C741.2 294 737 289.6 734 287.1ZM715.4 164.2C712.6 174.4 714.6 214 714.6 227.4L714.6 388.5L714.7 745.2L733.6 765.3C733.6 859.6 747.1 942.4 631.5 966.1L595.8 972.9L569.6 975.7C571.1 977.8 573.5 980 576.8 980.3C585.6 981.1 611.9 976.5 621.2 974.2L629.4 972.1L636.9 974.2C652.1 970.2 667.4 965.8 681.6 958.7C756.5 921.4 740 831.4 742.2 762.3L723 742.2L722.4 170.4L715.4 164.2ZM-16.1 169.8C-18.7 183.3 -16.7 210.4 -16.7 225.5L-16.7 359.9L-16.5 741.4L-35.5 761.4L-36 818.6C-36 878.1 -31 933 29.6 960.9C42.3 966.7 56 971.5 69.6 974.2L76.4 972.1L86 974.4C97.5 976.6 117.8 981 129 980.3C132.1 980.1 134.8 978 136.7 976.2C133.2 974.7 90.6 970.1 79.8 967.4C61.4 962.8 42.5 958 25.8 949C-24.1 922.1 -27.5 869 -27.5 818.5L-27.5 765.3L-8.3 744.8L-8.5 334.7L-8.5 216.3C-8.5 199.8 -6.5 180.2 -8.9 164.2C-11.6 165.5 -13.8 167.4 -16.1 169.8Z",
  // láminas de R4, de abajo a arriba: [tono, trazado]
  r4: [["base", "M527.3 27.7C526.6 28.9 525.2 30.2 526.1 31.8L547.7 42.2C596.1 68.2 652.9 100.5 709.3 100.5C712 100.5 723.9 101 725.3 98.7L725.6 96.7C720.5 93.5 709.9 96.2 703.1 95.6C690.1 94.6 677.2 92.3 664.5 89.1C632.1 80.8 601.2 65.5 572 50C557.7 42.4 543 31.9 527.3 27.7ZM-19.5 97.3L-18.7 99.1C-16.3 101.6 -1.4 100.5 2.3 100.3C57.4 98.2 111.5 67.4 158.9 41.9L180 31.8L179.4 28.1C169.2 28.9 112.3 61.6 97 68.5C79.1 76.5 60.7 83.9 41.7 89.1C26.6 93.2 10.4 95.9 -5.3 95.9L-18.1 95.2L-19.5 97.3ZM352.7 0.2C339.6 18.9 315.6 51.7 289 36.3C281 31.7 276.1 23.8 270.7 16.8C255.2 15.5 239 18.6 224.5 22.9C206.3 28.3 188.2 33.8 170.7 41.9C133.3 59.3 99.2 82.6 60 95.6C42.4 101.5 23.4 105.7 4.9 106.4L-17.7 106.6L-15.4 150.8L-28.1 174.9L-23.5 222L-34.1 240.7L-24.3 332.6L-7.2 494.2C-5.4 509.1 2.1 562.2 0.2 573.7C-1 581 -26 614.6 -31.5 623.6L-27.5 649.9L-36.2 662.4L-17.8 771.7L-8.7 828.1L-15.2 910.7L7.2 925.2C12 939 10.6 955.1 15.5 968.7C29.1 966 43 964.7 56.9 963.8C63.4 970.3 66.8 980 71.9 987.5L121.7 983.5C149.6 980.2 177.8 980.3 206.1 979.3L242.7 978C262.3 979.5 290.4 988.6 308.3 997L353 1029.4L398.1 996.9C418.1 987.7 440.2 981.7 461.8 978.2L500.4 979.3L552.9 981L634 987.6L648.6 964.2C662.4 962.9 677.4 966.7 690.9 968.5L699 925L721.5 910.6L714.8 829.4L722.8 778.8L735.9 699.6L742.5 662.4L733.8 650L737.7 623.9C732.5 614.6 707.6 581.2 706.3 574.6C703.9 562.4 712.2 501.4 714.1 485.4L739.9 239.9L729.9 223.1C728.4 218.2 733.2 182.5 734.4 175.5L721.8 151.4L724.2 107C717.1 105.7 708.6 106.7 701 106.4C681 105.7 660.6 100.7 641.6 94.2C612.5 84.1 586.8 68 559.6 54C534.5 41 509.1 30.8 482.1 23.1C467.4 18.8 450.8 14.9 435.3 16.9L424.1 31.1C403 49.9 380.6 35.4 365.5 16.8C361.2 11.6 357.5 4.4 352.7 0.2ZM333.1 1009.1C340.6 1011.2 346.7 1017 352.9 1021.8C359.3 1017.5 365.9 1010.5 373.2 1009.4L353.3 1025.2C346.8 1021 337.7 1015.2 333.1 1009.1ZM400 988C396.6 992.8 388.5 997.3 382.1 998.9C385.9 993.2 393.2 989.5 400 988ZM306 988.2C312.8 989.1 320 993.3 324.2 998.7C317.5 997.5 310.3 992.9 306 988.2ZM438.2 977.7C433.6 981.2 419.4 984.4 413.3 985.9C418.1 979.7 430.7 975.8 438.2 977.7ZM292.8 985.9C286.4 984.4 273 981.4 267.7 977.8C274.9 975.6 288.5 979.7 292.8 985.9ZM642.8 963.6C640.2 969.9 635.8 978.1 630.9 982.9L547.7 976.1C530.5 975.4 508.3 977.2 492.4 973.6L520.9 972.9L564.1 973.3L627.4 978C631.9 973.1 635.4 961.7 642.8 963.6ZM78.9 978L142 973.3L185.3 972.9L213.8 973.6C196.4 977.1 176.5 975.4 158.4 976.1L75.1 982.9C70.6 977.9 65.6 969.8 63.5 963.6C70.7 961.7 73.3 972.2 78.9 978ZM634.3 963.4L626 975.2L565.3 971C551.9 970.5 476.2 971.9 471.4 970.2C480 968.5 489.6 969.8 498.3 969.5C511.4 969 524.2 967.1 537.5 967.6L622.1 971.2C626.8 966.9 627.2 961 634.3 963.4ZM83.8 971.2C119.3 971.4 159.7 965.3 194.7 968L204.6 969.5C214.4 970.3 225.2 968 234.8 970.3C227.5 972.6 195.1 970.6 184.8 970.6C149.7 970.6 115.2 973 80.4 975.2C77 971.8 73.9 967.2 72.1 963C78.6 961.7 79.7 966.9 83.8 971.2ZM625.3 962.9C624 965 622.8 966.7 620.8 968.5L529.1 965.1C519.5 965.5 485.2 968.3 478.7 966.3C488.3 962.2 514.3 959.4 525.4 959C541.4 958.3 613.6 959.3 625.3 962.9ZM227.3 966.4C220.1 968.3 186.8 965.5 176.8 965.1L85.2 968.4L80.8 962.8C93.1 959.3 164.4 958.3 180.6 959C190.7 959.3 218.9 962.3 227.3 966.4ZM678.5 938.2L676 947.6C670.5 948.6 662.4 948.8 656.8 946.9C662.1 943.3 672.2 938.7 678.5 938.2ZM28.1 937.8C34.5 939.6 44.1 943.1 49 947C43.5 948.7 36 948.4 30.2 947.9C28.9 944.5 28.3 941.1 28.1 937.8ZM684.9 933.7C685.5 939.9 682.8 948.9 681.1 955.3C675.2 956.2 639.6 954 634.9 951.9C648.5 947.6 664.3 952.5 678.2 950.4C679.6 944.9 679.6 936.4 684.9 933.7ZM21.2 933.8C26.7 936.2 26.4 945.1 28.2 950.8C40.4 951.3 60.1 948.4 71 951.9C66.9 954 31.7 956 25.4 955.6C23.2 949.2 21.2 940.5 21.2 933.8ZM692.7 929.1C693.4 937.4 690.3 955.6 686.9 963.3C668.8 961.5 650.7 959.1 632.5 957.9C623.8 957.3 612.5 959.3 605 955.5C630.9 952.9 656.9 958.7 682.6 958.7C685.3 952.5 686 935.4 688.9 931.3C690 929.7 691.3 929.7 692.7 929.1ZM13.3 929.1C14.8 929.6 16 929.4 17.2 931.1L23.4 958.7C42.3 959.1 85.3 951.3 101 955.9C90.3 959.3 78 957.1 66.9 958.3L33.1 961.3C28.3 961.7 23.5 963 18.8 962.9C16 954.1 12.9 938.2 13.3 929.1ZM733.4 657.9C734.8 659.2 736 660.7 737.2 662.8L713.6 804.5C712.6 801.1 711.7 797.1 712 793.3L732.3 658.6L733.4 657.9ZM-27.1 657.6C-22.3 670.5 -20.2 699.3 -17.8 714.5L-5.9 792.3C-5.5 796.5 -6.1 801 -7.4 804.7L-31.1 663.3C-29.8 661.1 -28.7 659.4 -27.1 657.6ZM725.5 645.8L728.3 650.2L723.3 683.2C720.6 699.9 715.5 752.5 710.8 764.3C709.5 761.2 709.7 758.1 710.7 754.3C709.7 751 709.4 747.7 709.7 744.2L716 711.8C717.3 701.2 722.4 651.6 725.5 645.8ZM-18.9 645.8C-17 652.1 -16.8 659.9 -15.9 666.8C-13.9 682.2 -11.9 698.7 -9.5 714L-3.6 743.8C-3.4 746.6 -3.8 762.6 -4.3 764.3C-5.2 762.7 -6.2 761.2 -6.6 759.1L-22 649.9L-18.9 645.8ZM-4.4 599.4L-2.8 613.9C-8.1 623.2 -15.1 635.1 -22.7 642.3C-24.2 637.7 -24.6 632.3 -25.1 627.3C-20.3 619.6 -11.1 604.3 -4.4 599.4ZM710.9 599.2C718.4 606.6 726 618.2 731.3 627.5L729.2 642.1C722.4 637.5 713.8 621.9 709 614.2C709.1 609.2 709.4 603.3 710.9 599.2ZM-11.7 403.9C-10.3 406.7 -10 407.7 -10.7 410.6C-11.9 407.8 -12 406.1 -11.7 403.9ZM706.7 234C710.5 237.1 714.2 242.8 716.7 247.4L709.9 408.4C709.2 427.4 710.3 452.6 707 470.7C704.4 453.8 705.6 425.1 706.3 407.4L706.3 326.8L706.3 262.4C706.3 253.3 705 242.8 706.7 234ZM-0.7 233.8C2.7 245.6 -0.6 276.9 0 291.2L0.2 386.4L-0.4 473.8C-4.3 456.8 -3.1 429.6 -3.8 411.1L-10.8 247.6C-8.1 242.7 -4.5 237.7 -0.7 233.8ZM706.7 215.4C712.8 220.9 722 236.4 726.6 244.3L717.1 365.1C716.3 375.4 715.9 401.3 713.8 409.6C710.9 399.8 713.7 385 714.1 374.5L719.6 248.1C719.2 236.8 702.7 235.8 706.7 215.4ZM-0.4 215.3C2.5 231.9 -6.2 233.7 -13.5 246.4L-8.7 360.6L-7.6 397C-7 402.2 -6.5 406.9 -7.2 412.2C-8.2 408.5 -7.8 405.7 -7.8 401.9L-9.7 393.6L-11.4 362.8L-20.5 244C-16.2 236.8 -6.2 219.7 -0.4 215.3ZM706.7 195.1C713.6 202 729.3 230.9 735.5 241.3C734.4 259 719.4 404.8 716.7 410.6C715.1 399.5 718.5 382.6 719.4 370.9L728.9 242.8L706.8 209.9C705.2 206.1 706 199 706.7 195.1ZM-0.7 194.9C0.3 198.3 1.2 204.5 0 208.3L-23.1 242.9L-14.6 355.6C-13.3 367 -10.1 392.5 -12 403.1C-16.3 388 -15 371.1 -17.4 355.6L-29.6 241.5C-22.5 229.5 -9.1 204.2 -0.7 194.9ZM721.8 176L723.2 178C723.7 179.7 721.3 203.5 720.6 205.7L719.3 204.5L720.5 176.3L721.8 176ZM-15.4 176L-14.3 176.3L-13 204.5L-14.2 205.7C-15.1 202.2 -17.8 180.9 -16.9 178L-15.4 176ZM722.2 162.3L730 177.2C728.2 187.1 729 206.5 725 214.1L723 211.8L725.5 179.3C725.8 172 719 170.8 722.2 162.3ZM-15.1 162.6C-14.9 169.7 -16.3 171 -19.4 177.3L-16.7 211.3L-19 214.3C-20.4 210.7 -24.5 180 -23.7 176.3L-16.8 163L-15.1 162.6ZM719 114.3L720.5 115.5L719.4 134.7C718.9 149.2 718.6 186.7 715.7 198.6L712.7 194.7L716.7 115.3L719 114.3ZM-12.7 114.3C-11.7 115.1 -11 114.5 -10.4 116.2L-6.3 193.6C-6.7 195.9 -8 197 -9.3 198.5C-13.1 184.2 -10.6 167.6 -11.8 152.9C-12.3 147.9 -15.2 118.8 -14.4 116L-12.7 114.3ZM354.8 7.8C356.6 12 373.7 32.1 378.4 34.8L380.5 34.9L383.7 38.3C385.9 39.6 388.2 40.3 390.5 41.7L394 41.7L395.9 43.4L396.6 43.4L412 43.4C414.8 41.6 418.1 41.6 420.9 40C424 38.2 425.8 35.1 428.9 33.6C430.3 30.4 436.6 22.6 439.4 19.8L449.2 19.7L451.8 21.4C456.3 21.4 460.7 20.8 464.3 23.1L471.3 23.1C473.8 24.6 475 24.8 478.2 24.8C480.3 26.1 480.9 26.4 483.7 26.4L485.6 28.1L489.8 28.1C494.6 31.2 494.8 30.2 498.7 31.5L500.7 33.2L504.1 33.3L508.8 36.6L512.3 36.6L517.7 40L521.1 40.1C523.2 40.9 527.1 44 529.2 45.1C535.3 48.2 541.9 50.6 548.1 53.6L552.8 56.9L554.9 57L558.2 60.3L566.9 63.9L569.6 66.9C573.4 69 578.1 70 581.8 72.2L585 75.5C587.7 77 591.2 77.5 593.8 79L597.1 82.3C600.9 84.4 605.5 85.5 609.3 87.7L612 90.6L614 90.8C618 92.7 621.5 95.5 625.5 97.4L630.9 99.2C635.5 101.8 645.3 107.8 649.7 109.4L653.2 109.6L657.9 112.8L661.4 112.8C665.3 115.2 669.8 115.4 673.6 117.9L677.8 117.9L680.5 119.6L684 119.6C684.8 120.1 685.8 120.7 686.7 121.2L699.3 121.2L700 121.2C701.6 122.3 702.6 122.9 704.4 123.5L704.6 850.8L702.9 853.5L702.9 865.4L701.2 868L701.2 875C699.9 877.1 694.5 891.8 694.5 894.1C691.2 897.5 689.5 900.9 687.3 904.7C686.6 906 673 917.9 671.7 918.6C668.7 920.4 662.7 922.2 659.5 923.8L658.2 925.4L654.8 925.5L649.4 928.9C647.1 929.7 646 929.3 643.9 930.6L639.7 930.6C637.1 932.3 634.2 932.3 631.6 934L628.1 934L625.4 935.7L619.1 935.7C616.6 937.3 615.5 937.4 612.2 937.4L609.5 939.1C606.6 939.1 605.7 939.3 603.4 940.8L592.9 940.8L590.2 942.4L576.9 942.4L574.2 944.1L551.8 944.1L549.1 945.8L529.5 945.8L527.6 947.5L526.9 947.5L515 947.5C510.8 950.1 505.3 948.3 501.2 950.9L494.2 950.9L491.5 952.6L484.5 952.6L481.9 954.3L477.7 954.3L475 956L470.8 956L468.1 957.7L460.4 957.7C458 959.2 455.5 959.5 453 961.1L448.1 961.1L445.4 962.8L441.2 962.8C438.8 964.3 438.1 964.5 435 964.5C431.7 966.5 422.7 969.5 418.6 969.5C416.6 970.8 415 971.2 412.4 971.2C410.5 972.4 409 973.4 407.1 974.6C403.8 974.6 401.5 975 398.8 976.4L397.5 977.9C394.5 978.9 391.6 978.7 388.6 979.8C386.1 980.7 383 983.8 380.5 984.7L377 984.8L372.2 987.9C365.9 990.7 359.6 993.6 353.4 996.6C347.6 994.3 340.1 988.4 334.5 986.5L331.1 986.4C328.6 985.5 325.5 982.3 323 981.5C320 980.4 317.1 980.6 314.1 979.6L312.8 978C310.5 976.9 308.3 977.1 305.9 976.3L303.9 974.6C301.7 973.8 301.1 974.2 299.1 972.9C295.4 972.9 293.2 971.4 290.3 969.5L286.1 969.5C282.2 967 277.1 966.9 273.2 964.5L269 964.5L266.3 962.8L262.8 962.8L260.1 961.1L255.9 961.1L255.2 961.1L253.2 959.4C250 959.4 248.9 959.3 246.4 957.7L240.8 957.7L238.1 956L233.9 956L231.2 954.3L227 954.3L226.3 954.3L224.3 952.6L223.6 952.6L214.5 952.6C211.2 950.5 207.6 951.3 204.3 949.2L196.6 949.2L193.9 947.5L180.6 947.5C175.3 944.1 165.6 945.8 159 945.8C153 942 140.8 944.1 133.2 944.1L130.6 942.4L118.7 942.4L116 940.8L104.8 940.8L102.1 939.1L97.9 939.1L95.2 937.4C91.7 937.4 89.7 937.4 87 935.7L81.4 935.7C77.4 933.2 72.4 933.1 68.4 930.6L64.2 930.6C62.1 929.3 61.1 929.7 58.8 928.9L53.4 925.5L50 925.4C47.7 924.5 44.2 921.6 41.9 920.4L36.5 918.6L33.7 915.7C20.8 908.3 17.4 898.4 10.4 887.3L10.4 883.1C8.7 880.6 8.6 877.6 7 875L7 870.8L5.3 868.1L5.3 857.6L5.3 856.9L3.6 854.9L3.6 854.2L3.6 258.5L3.6 124.1L6.3 121.2L19.6 121.2L22.3 119.6L27.2 119.6C28 119.1 29 118.4 29.9 117.9L34.8 117.9C38.4 115.6 41.2 115.8 45 114.5L50.4 111.1L53.8 111L58.5 107.8L62 107.7L74.1 100.9C79.9 97.4 87 95.6 93 92.2L95.7 89.2C99.5 87.1 104.1 86.1 107.9 84L111.1 80.6C113.8 79.1 117.2 78.6 119.9 77.1L122.6 74.1L131.4 70.5L134.7 67.2C138.1 65.3 143.5 63.9 146.8 62L150.1 58.6C153.8 56.5 158.3 55.2 162.2 53.4L167 50.1C172 47.5 177.4 45.7 182.5 43.3L187.2 40L190.7 40C195.8 38.2 200.5 33.2 207.7 33.2C211.1 31.1 214.5 30.3 217.8 28.1L218.5 28.1L222.7 28.1C225.3 26.5 227.7 26.3 230.2 24.8L233.7 24.8L234.4 24.8L236.4 23.1L237.1 23.1L244.1 23.1L244.8 23.1L246.7 21.4L247.4 21.4L254.4 21.4L255.1 21.4L257.1 19.7L257.8 19.7C261.8 19.7 265.8 19.6 269.4 20.4C272.8 25.1 276.2 33.7 282.1 36.6L284.2 36.8L286.9 39.7C289.8 41.4 292.8 41.6 295.6 43.4L296.3 43.4L312.4 43.4C314.6 42 315.5 42.4 317.9 41.6C318.6 41.4 328.2 35.6 329.9 34.7C331.9 33.5 349.3 14.4 350.4 12.5C351.3 10.9 350.9 9.1 353 8L354.8 7.8Z"], ["azul", "M322.3 986C323.9 989 325.3 990.5 328.5 992.3C331.3 997.9 337.4 1001.4 340.2 1007.2L344.3 1009.3C346.4 1013.5 349.5 1016.7 353.3 1019.5C356.8 1016.9 360.1 1013.8 361.8 1009.7L366.4 1007.1L372.9 997.4L376.8 995C378.5 991 382 988.5 384.3 985.8C373.8 988.2 363.7 995.2 353.5 1000C343.1 996.5 332.8 987.3 322.3 986ZM388.1 987.7C392.4 986.9 395 983.9 397.4 980.1C392.8 981.1 389.5 982.6 388.1 987.7ZM309.4 979.9C311.3 983.6 313.9 986.8 318.3 987.9C317.2 982.7 314 981.6 309.4 979.9ZM713.9 666.6C716 670.7 718.5 672.4 717.6 677.7C713.8 675.5 711.6 672.2 709.9 668.9C707.6 672.1 707.8 673.6 709.1 677.4C707 683.3 707 693.1 709.1 699L709.1 699.7C708.2 702.3 709.5 736.6 710.5 740.2C711.7 734.9 713 729.7 714.6 724.4L714.6 716.7C718.2 704.7 717.5 688.3 721.3 675.3L720.7 665C717.4 664.8 716.5 664.9 713.9 666.6ZM-16.3 665.8C-14.8 669.7 -7.8 719.9 -8 724.3C-5.9 727.8 -6 731.5 -4 735.1C-1.3 725.5 -5.5 713 -2.1 703.2L-2.1 702.5C-5.1 693.7 0.4 685.9 -2.5 677.5C-1.2 673.7 -1.1 672.1 -3.4 668.9C-5.1 672.1 -7.2 675.4 -11 677.7C-12 672.5 -9.7 670.9 -7.2 666.7C-10.5 664.3 -12.8 664.7 -16.3 665.8ZM708.4 623.1L708 651.7L712.3 658.2L720.1 662.9C724.6 659.2 725.1 647.6 724.3 641.6C720.3 639.3 718.4 634.6 713.8 632.4C713.7 628.7 711.4 625.4 708.4 623.1ZM-7.5 632.5L-11.8 633.7C-13.4 637 -15.6 639.4 -18.1 642.1C-18.3 649.5 -17.4 656 -15.7 662.7C-11.9 662.7 -10.3 660.6 -7 658.9L-3.3 653.5C-3 651.1 -2.1 650.1 -1.5 647.9L-2 623.1C-5.7 625.6 -7.4 628.4 -7.5 632.5Z"], ["medio", "M605.6 975.3C610.4 976.2 615 976.4 619.6 975.4C615.1 974.3 610.4 974.6 605.6 975.3ZM86.8 975.4C91.1 976.4 95.7 976.1 100.5 975.4C95.7 974.6 91 974.3 86.8 975.4ZM623.1 976.9C628.8 978.7 627.5 977 629.6 972.9C627.6 974.4 625.5 976.1 623.1 976.9ZM582.1 973.6C587.8 974.7 594.6 974.7 600.5 974C595.7 972.3 587.9 972.8 582.1 973.6ZM105.4 973.6C110.9 974.9 118.4 974.8 123.8 973.6C117.9 972.8 111.2 972.3 105.4 973.6ZM76.8 972.9C78.2 976.7 78.2 978.1 82.9 977.4C81.5 976.6 78.5 974.2 76.8 972.9ZM642.2 969.5L631.2 983C625.2 983.1 620.1 982.3 614.4 981.4L599.7 981.4L594.8 979.7L581.5 979.7C573.5 978.1 565.9 978.6 557.7 978L550.7 976.3L529.7 976.3L508.5 975.9L504.8 974.6L482.5 974.6L479.7 973.1C470.9 974.6 461.4 974.2 452.5 973.6L447.2 972.9L438.3 975.2C441.4 976 441.4 976.6 441.2 979.1L445.9 976.7L467.2 977.8C484.4 977.8 501.3 978.2 518.3 979.5L551.2 979.5L557.5 981.2L572.3 981.2L577.9 982.9L592.6 982.9L597.5 984.6L610.8 984.6L617.1 986.2L634.4 986.2C636.5 980.7 640.4 975.6 642.2 969.5ZM644.7 955.3L659.1 955.8L664.7 957.5C667.4 958 680.5 958.6 682.4 958.3L681.7 956L668.4 955.8C661.2 954 651.5 952.8 644.7 955.3ZM24.1 958.3L25.6 959.2L30.6 957.5C35.8 956.9 39.4 957.2 44.6 956C50.1 954.8 56.2 956.4 61.6 955C53.3 953.2 46 953.8 38 955.8L24.7 956L24.1 958.3ZM678.2 941.4C677.8 943.6 677.7 945 678 947.3C678.8 944.9 678.9 943.8 678.2 941.4ZM713.3 663.5L713.7 664.4L715.7 663.1C718.4 663.4 715.9 665.5 721.3 664C717.6 662.5 716.9 660.5 713.3 663.5ZM-14.7 664.3C-12.6 664.6 -9.6 665.2 -8.1 662.9L-8.3 661.7C-12 662.7 -11.6 662.6 -14.7 664.3ZM717.1 374.7L717.1 387.8C717.9 383.7 718 379.1 717.1 374.7ZM713.5 365.6C709.1 372.7 711.1 394.3 711.9 403.1C714 391.3 711.9 377.6 713.5 365.6ZM-12.5 359.7C-13.3 364 -13.2 368.3 -12.5 372.7C-11.5 368.4 -11.3 364 -12.5 359.7ZM718.8 349.1C718 355 717.6 361.7 718.8 367.5C720.3 362.1 719.9 354 718.8 349.1ZM-5.7 409.9C-4.7 404.6 -6.2 347.9 -7.4 343.4C-8.9 349.7 -8.8 364.6 -8 372.5L-5.9 382.5C-5.6 391.6 -6.9 400.8 -5.7 409.9ZM-14.6 335.4C-15 341.4 -14.6 347.7 -14.1 353.6C-13.8 347.8 -12.5 341.2 -14.6 335.4ZM-17.6 181.1C-18.3 186.7 -18.6 191.9 -17.6 197.4C-16.3 192.3 -16.5 186.5 -17.6 181.1ZM723.7 176.5L723.5 193.7C725.5 189.7 725.3 180.7 723.7 176.5ZM526.3 29.8C526.7 30.3 526.7 32 529.2 33.2C537.6 37.5 546.5 41.2 555 45.2C558.3 46.8 561.6 49.8 565.2 51.8C568.7 53.9 573.1 54.9 576.7 56.9C588.4 63.5 599.9 68.9 612.6 74.1L617.3 77.2L624.3 79L625.6 80.6L629 80.8C630.7 81.4 632.4 83.3 634 83.8L637.4 84L639.4 85.7L642.2 85.7L648.5 88.9C652.6 90.3 656.4 90.1 660.1 92.5C663.1 92.5 663.9 93.3 666.4 94.2L671.3 94.2L673.4 95.8L679.7 95.9L681.9 97.4C685 98.5 721 100.3 723.8 99.2L726 96.8L724.1 94.9L719.1 96.1L703 96.1L696 94.4L687.6 94.3C685.5 93.8 684.3 92.8 682 92.7L677.8 92.7C671.9 90.9 664.3 87.6 658.2 87.6C654.9 85.5 651.5 85.4 647.8 84.2C645.4 83.5 643.1 81.6 640.9 80.8L637.4 80.7L636.1 79.2L633.3 79.1C631.3 78.5 629.5 76.7 627.8 75.9L620.9 74.1L615.5 70.7L605.1 67C601.1 65.4 597.4 62.6 593.6 60.5C589.8 58.4 585.5 57 581.5 55.2C574.8 52.2 568.5 47.4 561.7 43.7C558.9 42.2 555.6 41.6 552.8 40.2C549.5 38.5 530.6 26.8 527.5 28.1L526.3 29.8ZM48.1 87.6C42.1 87.6 34.3 91 28.6 92.7L22.2 92.7L18 94.4L9.7 94.4L3.3 96.1L-12.8 96.1L-17.1 94.6L-19.9 97.1L-17.4 99.2L13.4 99.2L16.3 97.6L23.9 97.5L26.1 96C26.8 95.8 38.9 94.2 40.1 94.2C44.5 91.3 48 92.1 51.9 90.8L53.8 89.1L57.3 88.9C59.6 88.1 61.8 86.5 64.1 85.7L67.5 85.5L68.9 84L75.9 82.2L77.2 80.7L84.1 78.9C93 74.8 102.2 70.8 111.5 66.9L116.3 63.7C121.2 61 126.7 59.1 131.8 56.7C137.3 54.2 142.9 49.5 148.2 46.8C151 45.5 154.3 44.8 157 43.3C161.5 40.8 166.1 37.2 171 35.1C173 34.3 175.5 34.1 177.3 33.2C179.4 32.2 179.1 30.5 179.6 28.9C171.1 27.3 158.3 37.6 150.3 41.8C147.6 43.3 144.3 43.9 141.5 45.3C136.1 48.1 130.3 52.4 124.9 55.4L119.5 57.2C116.6 58.6 110.7 62.7 108 63.8C103.5 65.7 98.4 67.1 94.1 69.1L89.3 72.3L82.4 74.3L77.6 77.2C74 78.5 68.5 79.4 65.2 81L63.8 82.4L60.3 82.5L59 84.1C57 85.1 51.9 85.2 48.1 87.6ZM352.7 1.1C340.5 17.6 325.1 40.2 302.7 40.2L296.4 40.2C294.3 39.5 292.6 37.8 290.9 37C283.1 33.3 280.6 31.6 276.1 24.1C274.4 21.2 271.5 19.3 270.1 16.5L256.1 16.5L252.6 18.2L243.5 18.2L241.4 19.9L234.4 19.9L231.6 21.6C227.3 22.9 222.9 22.6 219.1 25C217.4 25 205.3 27.9 204 28.6L202.6 30C199.9 31 197.1 31 194.4 32C192.5 32.6 190.8 34.4 189 35.1L185.6 35.5L180.6 38.4L170.2 42C167.4 43.3 164.9 45.5 162.1 46.9C155.9 50 149.4 52.4 143.2 55.5C138.9 57.6 134.6 61.4 130.2 63.7C116.5 70.6 102.7 77.4 89 84.3L87.7 85.8C77.9 90.3 67.8 92.6 57.5 96.2L55.3 97.8C51.1 99.1 47.6 98.6 43.5 101.1L38.6 101.1L36 102.8C30.8 102.8 31.1 103.4 26.9 104.5L18.5 104.5L15.7 106.2L-17.8 106.4C-18.3 110.4 -16.1 147.7 -15 150.7L-18.2 156.6L-17.3 157.2L-15.9 155.8L-15 156.6L-16.3 160.3L-14.6 162.9L-15.2 174.2L-13.1 176.5C-12.2 179.9 -13.1 203 -14 206.1L-16 202.4C-16.8 207.8 -15.2 211 -19.4 214.6C-21.5 207.4 -20.9 203.2 -21.8 196L-23.5 189C-24 184.7 -23.1 180.9 -24.5 176.8L-18.4 165.5L-20.3 161.5C-23.5 165.8 -25.8 171.3 -28.4 176.1C-28 178.2 -27.1 179.6 -26.7 181.7L-26.7 194.3L-25 197.8L-25 211.1C-24.3 214.7 -22.1 218.3 -23.3 222.3C-23.7 223.7 -32.1 237.5 -33.6 240C-32.6 256.2 -31.2 272.3 -28.4 288.2L-28.4 298L-26.7 304.3L-26.7 314.8L-25 319.7L-25 331.6L-23.3 335.1L-23.3 345.6L-21.6 351.9L-21.6 361L-19.9 368L-19.9 378.5L-18.2 383.4L-18.2 394.6L-16.5 398.8L-16.5 408.6L-14.8 414.9L-14.8 424.7L-13.1 431L-13.1 441.5L-11.4 445.7L-11.4 456.9L-9.7 461.8L-9.7 471.6L-8 477.9L-8 487.7L-6.3 493.3L-6.3 503.1L-4.7 507.3L-4.7 516.4L-3 524.1L-3 531.8C-2.3 539.7 -0.8 547.8 0.4 555.6L0.4 575.9L-31.9 624C-28 629.8 -30.3 642.9 -26.7 649.6L-36.2 662.1C-35.3 664.7 -34.3 667.4 -33.5 670.1L-33.3 677L-31.8 679.8L-31.7 686.8L-30 690.3L-30 698L-28.4 700.8L-28.4 707.1L-26.7 710.6L-26.7 716.9L-25 720.4L-25 726.7L-23.3 730.2L-23.3 737.2L-21.6 740.7L-21.6 747L-19.9 749.8C-18.5 754.8 -20 757.9 -16.3 765.1C-14.2 757.6 -20 733.5 -21.8 724.8L-21.8 717.8L-23.5 715L-23.5 708L-25.2 704.5L-25.2 698.2L-26.9 694.7L-26.9 687L-28.6 684.2L-28.6 677.2L-30.2 674.4L-30.3 667.4L-32.6 662.1L-27.8 655.9L-25 659.2L-25 667.6C-24.5 671.3 -23.4 674.2 -23.3 678.1L-23.2 680.2L-21.6 683L-21.6 690L-19.9 694.2L-19.9 700.5C-18.9 705.6 -17.6 710.9 -16.6 715.9L-16.4 722.9L-14.9 725L-14.8 733.4L-13.1 736.9L-13.1 745.3C-12 748.8 -10.3 755 -9.7 758.6L-9.7 763.5C-6.8 775.2 -4.4 786.7 -4.4 799.1C-2.5 794 -1.9 769.8 -0.8 761.7C2 768.8 0.2 815.9 -0.8 826.4C-1.4 832.1 -3.8 837.5 -4.4 843.1C-5.4 850.5 -4.5 858 -5.9 865.4C-7.3 857.4 -5.9 847.9 -4.9 839.2L-5 800C-9.2 810.8 -6.7 823.4 -8.1 835L-9.7 840.6L-9.7 852.5L-11.4 858.8L-11.4 874.2C-13.1 886.4 -15.2 898.8 -14.7 911.3C-11.2 912.8 6.7 923.3 8.7 926C9.4 926.8 15.7 963.8 15.8 967.1C16.3 967.2 31.7 966.1 32.3 965.9L35.1 964.2L49.8 964.2C52.7 963.8 54.3 962.6 57.4 962.6L62 966.3L62.3 968.3C64.9 974.3 68.2 981.2 72.3 986.2L89.6 986.2L95.2 984.6L108.5 984.6L113.4 982.9L128.1 982.9L133.7 981.2L148.4 981.2L155.4 979.5L188.3 979.5L198.2 978L243.6 977.8L260.7 976.7L264.6 979.1L265.5 978.4C265.6 975.3 263.1 976.1 267.3 975.2L258.5 972.9C250.1 971.9 237.7 975.3 226.5 973.1L223.7 974.6L201.4 974.6L197.8 975.9L176.4 976.3L155.4 976.3L147.7 978C139.7 978.6 132.3 978.1 124.6 979.7L111.3 979.7L106.4 981.4L91 981.4C85.3 982.6 80.3 983.1 74.2 983.1C70.8 977.2 62.5 970.3 62.6 963.4C80.2 958.4 105.2 962 124.4 958.4C109.6 956.3 86.2 956.4 71.7 959.4L50.7 959.4L47.2 961.1L33.2 961.1L29.7 962.8L21.3 962.8L19.9 964.2L18.8 963.6C15.4 958.1 17 950.9 15.4 944.8L13.8 941.3L13.7 935C13.3 933.4 11.5 932.1 12.1 930.1L13.3 928.7C16.4 930.3 18.2 931.3 19.8 934.8C23 932.3 22.3 933.1 25.5 936C25.7 938.4 26.2 940.2 27 941.8C27 939.8 27.8 938.7 28.4 937.2C35.9 940.1 44.3 943.9 51.6 946.6C45.5 948.6 37.6 946.4 31.4 949C29.8 947.3 28.8 945.9 28 943.9C27.5 947.3 27.8 948.2 30.2 950.8C35.4 950.6 49.3 951.1 53.2 950.5C55.9 950 58.1 948.7 61 949L65.3 950.5L72.9 950.8L75.6 952.6L86.3 953.9L117.7 954.1L141.4 956.2L157.8 956.2L193.7 959.2C199.5 960.2 205.4 961.9 211.2 962.5C223.4 964 235.3 965.5 247 969C252.8 970.7 259.8 969.9 264.7 972.9C268.2 972.7 281.8 974.3 283.7 977.2L283.9 979C288.6 980.7 293.4 983.3 294.9 987.9C305 991.1 340.8 1020.5 352.3 1028.6C360.6 1025.1 367.7 1017.9 375.5 1013.1L380.2 1008.5C385.4 1005.6 390.6 1001.6 395.7 998.1C400.9 994.4 405.2 989.4 411.6 987.7L411.6 985.3C412.2 983.8 420.1 979.6 421.9 979.1C424.5 973.9 435 972.5 441.1 972.9C445.8 969.9 452.5 970.7 458.2 969.3C493.1 960.5 528 957.7 564.6 956.2L588.2 954.1L619.6 953.8C628.5 953.1 636.1 950.2 644.9 949C647.4 948.7 649.1 949.8 651.4 950.3L677 950.5L677.3 948.6L676.7 947.7L673.8 949L670.9 947.5C666.8 947 660.7 949 656.4 947.7L654.5 946.4C657.5 945.6 676.7 936.4 678.4 937.2L679.9 939.7C680.5 937.4 682.1 932.1 685.7 932.8L686.8 934.1C688.3 930.3 690 929.3 693.9 929C693.8 933.8 692.3 938.9 691.1 943.6L689.2 961.1L686.9 964.2C679.7 960.4 665.9 962.8 658.9 961.1L655.4 959.4L634.4 959.4C621.7 956.8 594.5 956 581.9 958.5C590.5 959.6 640.3 961.5 642.7 962.5L643.9 964C643.3 965.4 643.3 967.4 642.9 968.5C644.8 966.2 646.6 964.3 649 962.5C651.8 962.7 653.5 963.7 656 964.2L670.7 964.2L673.5 965.9L676.3 965.9C682.6 965.9 685.1 967.9 690.6 967.2C691.5 954 695.7 941.5 696 928.2C701.1 922 714.2 914.1 721.3 910.7C721.4 900.4 719.2 887.5 717.9 877.2L717.9 862.5L716.3 855.5L716.3 844.3L714.6 838L713.9 815.8C713.6 811.8 712.9 807.8 711.2 804.3L711 844.1L712.4 849.7C713.3 855.1 712.9 860.8 712.2 866C711.3 861.4 710.8 836 708.5 834C708 833.5 707.7 834.4 707.2 834.1C706 816.3 704.4 777.2 706.8 760.6C710.2 769.7 708.4 791 710.7 802.3L711.2 783.2L712.9 779.7L712.9 775.5C713.6 771 715.1 766.6 716.3 762.5L716.3 756.9L717.9 752.7C718.7 748.9 718.8 738.1 719.6 735.2L721.3 732.4L721.3 724.7L723 721.2L723 714.2L724.7 710L724.7 702.3L726.3 699.4L726.5 691.1L728.1 688.3L728.1 681.3L729.8 677.8L729.8 669.4L731.5 665.9L731.5 658.9L734 655.9C735.9 657.8 737.3 659.7 738.5 662.1C736.6 665.7 737.9 668.9 736.8 672.6L735.1 675.4L735.1 682.4L733.4 685.2L733.4 692.9L731.7 695.7L731.7 703.4L730 706.2L730 713.2L728.3 716L728.3 723.7L726.6 726.5L726.6 734.2L724.9 737L724.9 744L723.3 746.8C723.2 747.3 721.6 759.1 721.5 760.1L722.2 764.7C726.4 758.1 724.8 753.9 726.5 748.1L728.1 744.6L728.2 738.3L729.8 735.5L729.9 727.8L731.5 725L731.6 718L733.2 715.2L733.2 708.2L734.9 705.4L734.9 699.1L736.6 694.9C737.6 689.7 737 683.2 738.3 678.1C739.6 672.9 741.2 667.6 741.9 662.1C739.2 657.7 736.4 653.8 733.2 650.1C733.5 647.8 734.3 646.6 734.9 644.5L734.9 637.5L736.6 633.3C737.3 629.5 736.2 626.9 738 623.4C736.5 621.6 728.9 611.4 728.1 609.8L727.9 607.8L725 605C722.6 600.8 720.1 596.7 717.7 592.4L714.8 589.7L714.6 587.7C712.5 584 707.7 581.2 706.4 576.9L706.1 551.3L707.6 547L707.6 544.9C707.9 539.1 708.8 533.8 709.5 528.2L709.5 518.4L711.2 512.8L711.2 504.4L712.9 498.1L712.9 489L714.3 484.7L714.6 472.2L716.3 467.3C717.5 459.2 716.6 450.2 717.9 442.1L719.6 435.8L719.6 426L721.3 419.7L721.3 409.2L723 405L723 394.5L724.7 388.9C725.7 382.8 725.3 366.6 726.4 361.6L728.1 357.4L728.2 345.5C730 338.9 729 337.8 729.8 331.5L731.5 325.9L731.5 315.4L733.2 308.4L733.2 298.6L734.9 294.4L734.9 283.2L736.5 278.9L736.6 268.5L738.3 261.5L738.3 251C738.9 246.8 739.9 243.5 739.9 239.1C736 233.9 733.6 228.6 729.8 223.5C729.8 217.1 733 179.5 734.9 175.9L727.7 162.3C725.6 163.3 725.1 163.2 723.5 162.5C725.8 166.5 727.4 171 730 175.1L730 187L728.3 191.2L728.3 203.1C727.5 206.9 726.7 211 726 214.6C724.9 213.8 723.6 213.9 723 212.2L722.5 196.1C721.7 199.5 721.8 203.2 720.7 206.3C719.8 204.7 718.4 203.3 718.4 201.1C718.3 196.5 719.8 186.1 719.8 179.6L719.8 175.6L721.3 173.7L721.3 173L720.1 168.6C720.6 166.7 719.6 164.3 720.2 162.5L722.4 160.2C722.6 158.6 718.8 152.9 724.5 157.4C723.5 155.3 722.8 152.7 721.3 150.3C721.3 146.5 722.5 143.8 723 140.3L723 118.6C723.6 114.6 724.4 110.7 724.5 106.4L690.3 106.2L687.5 104.5L679.1 104.5C675 103.3 674.8 102.8 670 102.8L667.3 101.1C663.3 101.1 660.8 99.4 656.8 99.4C652.8 96.9 628.9 90.2 622.1 87.4L620.8 85.9C616.8 83.9 611.9 82.5 607.6 80.5C603.8 78.8 600.6 75.8 597.1 74.1L591.7 72.2C588.3 70.6 585 67.7 581.5 65.6L573.4 62.2L559.8 53.7C557 52.3 553.9 51.5 551 50.2C547.1 48.4 539.7 43.4 536.1 41.9L529.2 40C527.5 39.3 526 37.6 524.4 36.9C516.1 33.6 507.3 31 498.7 28.4C493.1 26.6 487.3 23.3 481.2 23.3L478.5 21.6C475.5 21.6 474.2 20.6 471.5 19.9L464.6 19.8L461.7 18.2L453.3 18.2C445.1 16.1 444.8 16.2 435.9 16.7C432 21.2 429.4 27.7 424.5 31.7C400.3 51.7 380.6 33.1 362.8 14.3C359.1 10.3 357 4.6 352.7 1.1ZM316.3 983C326 983.3 344.4 995.7 353.2 999.8C356.2 998.5 358.4 996.6 361.3 995C370.4 990 379.7 986.4 389.8 982.9C393 981.8 394.6 980 398 979.7C394.7 985.3 388.5 988.9 383.5 993.2L382.8 992.1C382.8 992 385.9 986.9 386.2 986.5C382.1 989.3 378.2 993.3 377.5 998.9C374.6 1001.8 371.8 1004.2 368.2 1005.5L363.7 1011.6L361.5 1010.4C360.5 1013.3 357.7 1015.8 356.4 1018.2C360.3 1015.2 365.5 1010.1 369.9 1007.8C371.3 1007.1 373.5 1006.9 375.2 1006.2L375.8 1007.3C375.6 1010 355.9 1023.4 352.8 1025.4C350.2 1023.9 331.2 1009.4 330.7 1007.8L331.2 1006.1C338 1009.5 344.6 1014.4 350.5 1018.3C348.7 1015.6 346.1 1013.5 345 1010.4L342.7 1011.4L337.9 1004.9C335.2 1004.4 327.8 1001.1 327.8 997.1L328.6 995.4C327 993.8 323.3 987.1 321.3 986.5L320.3 987L323.2 992.9C317.7 989.6 311.9 985.1 308.3 979.7C311.6 979.8 313.5 981 316.3 983ZM426.8 971.4L425.7 972.9C422.8 974.2 420.4 973.2 417.7 975.8L414.7 980.2C412 981.6 413.1 978.9 413.3 981.9L412.7 982.9C408.2 980.2 404.8 983.9 400.1 985.1C400.7 985.6 401.6 987.7 402 988.2C395.2 992.5 388.3 998.3 380.1 999.9L379.6 998.7C380.5 995.8 395 988.6 397.7 987.9C396.7 978.1 418.7 970.3 426.8 971.4ZM308.1 987.4C314 990.1 324.3 994.3 326.1 999.8C321.1 999.4 317.4 995.3 312.3 994.7C308.5 990.6 300.6 988.4 306.4 985.4C301.6 984 298.4 980.1 293.7 982.9L293.1 981.8C293.4 977.8 295.3 982.4 291.5 980.3L288 975.5C285.4 973.1 282 973.1 279.5 971.6C284.7 970.5 295.5 973.3 300.3 976.8L304.1 980.8C305.6 981.9 308.6 982.5 308.9 984.9L308.1 987.4ZM563.7 946.9C552.7 950.9 527.1 951.7 513.9 953.4L499.9 956.8L486.1 959C468.6 962.5 450.8 965.9 433.7 971.3C431.9 970.4 430.1 970.2 428.2 970.5C431.8 966.7 430.2 969.6 433.1 969.1L436.8 966.3C441 965 445.6 963.9 449.8 962.8L489.6 954.3L496.3 953.7C503.9 951.8 511.9 950.2 519.7 949.2C523.7 948.7 530.8 947.8 534.5 947.5L548.5 947.5C553.8 946.7 558.3 945.8 563.7 946.9ZM277.6 969.9L277.6 970.8C276.5 971.2 276.1 969.9 273.4 971.4C244.2 964.2 215.3 956.8 185.7 953.2L164.6 950.1C157 949.6 149.1 949.8 142.5 946.8C148.2 945.9 153 946.9 158.6 947.5L173.9 947.7C201.4 952.2 229.1 956 256 962.8L269.2 966.4L273.1 968.9C275.7 969.3 275 967.9 277.6 969.9ZM591.9 945.1L584.5 945.6C586.9 944.6 589 944.4 591.9 945.1ZM121.5 945.6L114.1 945C117.2 944.4 119.1 944.7 121.5 945.6ZM32.2 920.9C35.6 921.9 38.3 924.2 41.6 925.5C47.9 927.8 54.2 930.4 60.6 932.3L94.3 940.8C99.4 942 105.1 941.9 109.6 943.9C90.5 947.1 47.6 931.1 32.2 920.9ZM23.3 914.1C26.3 915.6 29.6 918.3 32.2 920.5C28.8 919.2 25.9 917 23.3 914.1ZM685.8 910.7C678.9 926.2 614.2 947.7 596.6 943.9C602.7 941.2 613.6 940.6 620.8 938.8C639 934.3 657.9 928.8 673.9 920.4L685.8 910.7ZM-7.2 868.6C-6.4 872 -6.5 875.9 -7.2 879.8C-8.3 876 -8 872.6 -7.2 868.6ZM-0.8 844.7C-0.2 849.1 1.7 866.7 0.6 870.3C-1.8 857.9 -1.7 857.5 -0.8 844.7ZM706.9 842.8C709.5 851 708.2 861.8 705.6 870.1C704.6 865.9 706.3 848 706.9 842.8ZM708.4 617.4L709.5 617.7L709.5 619.7L715 628.4L728.3 647.2C728.3 653 727.9 653.9 726.6 659.1L726.6 667.5L725 670.3L724.9 678.7L723.2 682.2L723.2 689.2L721.8 691.4L721.5 701.8L719.8 706L719.8 715.1C718.8 719.8 717.3 724.5 716.7 729.2C715.5 738.3 715.7 753.5 713.9 762.2C713.1 766.1 712.5 769.8 710.2 772.8C707.9 762.4 708.7 722.4 709.5 710.3L709.5 709.6C707.2 706 707.2 702.9 709.5 699.4L707.8 697.6C706.3 693.5 707.7 670.1 708.8 665.8C712.7 667.2 712.5 668.4 711.4 672.4L717.6 678.1L717.9 672.2C714.6 669.2 711.8 665.4 708.2 664.7C708 660.8 708.1 660 712.2 659L707.8 652.6C706.4 647.4 707.7 622.9 708.4 617.4ZM-1.5 617.4L-1.3 652L-5.9 659.1C-2.7 660.1 -2.4 660.4 -1.9 663.9C-5.8 665.7 -7.9 669 -11.3 672.2L-11.1 678.1L-5.1 672.1C-6.3 667.6 -6 668.3 -2.9 666.1C-1.1 672.3 -1.3 679.7 -1.3 687C-3.8 691.1 -4 698.7 -1.3 702.7C-7.6 712.3 1.5 759.8 -4.4 772.3C-6.3 769.4 -7.2 765 -7.8 761.3L-9.9 735.2L-11.6 727.4L-11.6 719.7L-13.3 716.9L-13.3 707.8L-14.9 704.3L-15 696.6L-16.7 691.7L-16.7 684L-18.4 681.2L-18.4 672.1L-20.1 669.3L-20.1 660.9C-21.2 656.6 -23.1 651.6 -21.8 646.8C-19.8 639.7 -12.1 634.4 -8.6 627.9C-7.9 626.6 -3 617.6 -2.8 617.4L-1.5 617.4ZM708 590.4C710.5 592 711.9 594.6 714.1 597.5L713.4 601.1C720.2 609.6 725.5 618.6 731.7 627.1C731.7 632.5 730.4 637.9 729.3 642.8C721.8 636.5 713.4 621.3 708 612.8L709.5 603.6L708.8 599.6C709 599.4 711 597.4 711.1 597.3C706.5 596.7 707.7 594.5 708 590.4ZM-2.1 590.1C-1 593.8 -1.2 595.6 -4.9 597.6C-1.6 601 -2.8 609.1 -2.8 614.3C-7.5 621.4 -16.8 637.8 -22.9 642.8C-23.8 638.3 -26.7 631.6 -25.2 626.4L-8 602.1C-7.9 600.2 -8 599.5 -8.1 597.8L-2.1 590.1ZM715.2 431C715.8 434.1 715.9 433.5 713.9 435.6C713.9 433.3 714 433 715.2 431ZM-8.2 430.4C-7.9 433.3 -8.2 433.9 -9.1 435.9C-9.7 432.9 -9.5 432.8 -8.2 430.4ZM712.7 427.4C713.3 429.9 713.4 429 712.4 431.4C711.4 427.8 711.6 430.4 712.7 427.4ZM706.7 194C711 197.6 732.9 234.7 736.4 241.6L733.4 264.2L733.4 271.9C729.6 295.6 727.5 321.3 724.9 345.4C723.9 355.1 723.8 364.8 722 374.3L721.5 384.6C720.8 394.3 718.3 421.1 715.3 429C714 426.1 714 422.1 713.5 418.8C713.5 420.9 713.2 422.7 712.5 424.8C710.8 420.5 711.2 414.3 710.5 409.2C708.9 417.3 710.1 426.3 710.1 434.7L707.2 479C703.6 464.8 706.3 434.4 706.3 418.2L706.3 271.8C706.3 262.2 704.2 239.5 707.2 231.9C711.5 236.1 715 242.5 718.2 247.1C714.8 255 716.5 273.8 716.5 283.3C716.5 288.2 715.5 292.6 714.8 297.3L714.8 320.6C714.7 322.9 713.5 325.7 713.5 327.8L714.6 330.8C711 339.6 712.9 353 713.5 362.4C715.9 354.4 713.9 344.7 713.9 336.2L716.3 325.4C717.2 319.7 717.3 297.7 716.3 292.5C720.8 283.6 717.2 270.5 717.9 260.6C718.3 255.7 719.1 250.9 719.4 245.9L706.1 228.5C706.4 223.8 706.1 218.6 706.9 214.3C714.4 220.9 720.6 234.9 726.8 243.3L726.4 259.1L724.7 269.6L724.7 281.5L723.3 286.5L722.8 306.2C721.4 312.9 722.5 318.3 721.5 324.5C720.4 331.6 719.2 338.3 720.3 345.6C721.6 341.3 720.4 335.7 721.1 330.8L723 323.8C723.8 312.4 724 301.7 724.9 290.3L726.6 280.5C727 272.5 727.2 250.5 729.2 244.1C725.7 234.7 708 215.9 706.1 208.3C705.1 204.5 706.2 197.6 706.7 194ZM-0.4 193.6C0.9 197.9 0.4 203.4 0.4 208.3C-8.2 219 -13.9 232.4 -23.1 242.4C-23.5 248.9 -21.4 265.4 -20.3 272.3L-19.9 290.3L-18.4 297.4L-18 313.8L-16.5 318.8C-15.9 324.2 -16.9 328.9 -15.4 334.1L-15.2 314L-16.7 308.3C-17.4 297.2 -17.3 286.2 -18.2 275.1L-19.9 266C-20.5 258.5 -19.8 251.8 -21.8 244.4C-15.9 236.4 -7.3 219.5 -0.2 214.1C3.1 229.6 -5.3 235.2 -13.3 246.4L-12.9 265.4L-11.4 270.4L-11.4 303C-10.5 306.2 -9.5 308.8 -9.5 312.5C-9.5 320.9 -10.9 330 -8.7 338C-6.4 308.4 -11.6 275.8 -11.6 245.9C-8.1 241.4 -4.9 235.9 -1 232.1L0.4 233.2L0.4 279.3C0.4 305.1 2.7 469.8 -0.7 480C-4.1 460 -0.4 429.7 -5.7 412.5C-6.1 417.2 -5.9 422.6 -7.6 426.6C-5.8 427.7 -5.9 428.4 -5.1 430.1L-5.9 431C-8.1 431.4 -10.8 425.7 -11.4 424.1L-11.6 415.1L-13.3 408.1L-13.4 399L-15 391.3C-16.1 382.3 -15.5 373.1 -16.7 364L-18.4 357L-18.4 347.2L-20.1 341.6C-21.3 330.5 -21.5 319.6 -23.5 308.7L-23.5 299.6L-25.2 292.6C-25.9 284 -25.7 275.3 -26.9 266.7C-28 258.4 -30.3 249.4 -30.3 240.8C-26.8 235.3 -23.5 229.3 -20.1 223.8L-15 217.1L-14.9 215C-13.3 212 -2.7 195.9 -0.4 193.6ZM721.3 111.7C721.2 114 720.2 115.7 719.8 117.9L719.6 150.3L718.2 152.5L718.2 179.4L716.9 181.7C715.8 187.1 717 193.8 715.8 199.3C713.8 197.1 712 193.7 711.8 190.2L712.9 183.8L712.9 167.6L713.8 162.6C713.8 160.8 712.6 158.6 713.1 156.3L714.6 153.4L714.6 136C715.7 129 716.2 121.5 716.3 113.6C718.1 112.7 720 112.2 721.3 111.7ZM-9.7 114.1C-9.7 141.5 -6.3 167 -6.3 194.8C-7 195.7 -7.7 198.1 -8.3 198.7L-9.5 198.9C-12 186.8 -10.6 174 -11.6 161.1C-11.8 159.2 -13.1 157.4 -13.1 155.7L-11.6 152.9L-13.3 150.9L-13.3 123C-14.3 119.2 -15 115.9 -14.9 111.6C-13.6 112.3 -11.4 113.3 -9.7 114.1ZM354.8 7.8C356.6 12 373.7 32.1 378.4 34.8L380.5 34.9L383.7 38.3C385.9 39.6 388.2 40.3 390.5 41.7C393.2 41.7 393.8 42 395.9 43.4L412.1 43.4C414.8 41.6 418.1 41.6 420.9 40C424 38.2 425.8 35.1 429 33.6C430.3 30.4 436.6 22.5 439.4 19.8C444 19.7 448.2 19.1 451.8 21.4L461 21.4L461.7 21.4C465.5 23.8 470.2 22.4 474 24.8L477.5 24.8L478.2 24.8C480.3 26.1 480.9 26.4 483.7 26.4C484.6 27 485.6 27.6 486.4 28.1C489.3 28.1 491.5 28.7 493.9 29.9L495.2 31.4C498.2 32.5 501.2 32.3 504.1 33.3L508.8 36.6L512.3 36.6L517.7 40L521.1 40.2L522.5 41.7C527 43.9 531.5 46.1 536 48.5L541.4 50.3C545.3 52.2 548.9 54.9 552.9 56.9L554.9 57L558.2 60.3L566.9 64L569.7 66.9C570.7 67.5 575.2 69.7 576.4 70.3L581.8 72.2L585.1 75.5C587.7 77.1 591.2 77.5 593.9 79.1L596.6 82L609.3 87.7L612 90.6L614.1 90.8C618 92.7 621.6 95.5 625.5 97.4C628.4 98.7 631.6 99.5 634.3 100.9C637.5 102.6 646.4 108.2 649.2 109.2C653.8 110.8 653.3 109.8 657.9 112.8L661.4 112.8C665.3 115.2 669.9 115.5 673.7 117.9L677.9 117.9L680.5 119.6L684.7 119.6L687.4 121.2L699.3 121.2L704.4 123.6L704.6 850.7L704.6 851.4L702.9 853.4L702.9 854.1L702.9 864.6L701.2 867.3L701.2 875C699.9 877.1 694.5 891.9 694.5 894.1C691.2 897.5 689.6 900.8 687.4 904.7C686.5 906.2 673.2 917.7 671.7 918.5C667.9 920.7 663.5 921.9 659.6 923.8L658.2 925.3L654.8 925.5C654 925.8 644.7 930.2 644.1 930.6L639.9 930.6C637.3 932.3 634.6 932.1 632 934L627.9 933.9C624.7 936.1 622.4 934.5 619 935.7C615.8 936.8 617.4 937.4 612.9 937.2C610.4 939 609.3 939 606.2 938.8C601.8 942.5 595 939.4 590.1 942.4L577.5 942.4L576.8 942.4L574.8 944.1L574.1 944.1L551.2 944.1L549.9 946.3L530.1 945.6C526.2 948.6 519.6 947.6 514.6 947.3C511.3 949.7 508.4 949.3 504.3 949C501.4 951.4 498.4 950.9 494.3 950.9C492.3 952.2 480 954.3 477.3 954.1C474.9 955.9 473.9 956 470.8 955.8C467.7 958 464.6 957.7 460.7 957.7C458 959.4 455.4 959.1 452.7 961.1L448.8 960.9C446.4 962.6 445.2 962.7 442.2 962.5L438.9 964.5C435.1 964.5 433.3 966 429.7 966C426.6 968.2 422.6 969.6 418.6 969.4C414.7 971.9 410.5 971.8 406.9 974.6C402.7 974.6 395.4 977.3 392.2 979.6C387.7 979.7 383.5 982.3 380.3 984.7C375.2 984.8 359 994 353.3 996.6C347.7 994.2 339.9 988.4 334.5 986.5L331 986.2C328.5 985.3 325.4 982.3 322.9 981.4L319.5 981.3L318.1 979.9C315.1 978.5 314.7 979.7 309.3 976.3C304.6 976.3 294.4 972.1 290.4 969.5L286.2 969.5C282.1 967 277.3 967 273.2 964.5L269 964.5L266.4 962.8L262.2 962.8L259.5 961.1L255.3 961.1C252.7 959.5 251.6 959.4 248.4 959.4L245.7 957.7L240.8 957.7L238.2 956L234 956L231.3 954.3L227.1 954.3L224.4 952.6L215.3 952.6L214.6 952.6L212.6 950.9L211.9 950.9C208.4 950.9 206.5 951 203.7 949L196.8 949.2L196.1 949.2L194.2 947.5L193.5 947.5C188.3 947.5 182.4 948.5 178.4 945.7L159.2 946L156.2 943.9L133.9 944.1L133.2 944.1L131.2 942.4L130.5 942.4L118.6 942.4L116 940.8C111.1 940.8 106 941.7 102.2 938.8C99.1 939 97.8 938.9 95.4 937.4L89.8 937.4C87 935.6 85 935.7 81.5 935.7C77.5 933.1 72.6 933.2 68.6 930.6L64.4 930.6C62.3 929.3 61.1 929.7 58.9 928.9L53.6 925.5L50.1 925.5L45.4 922.2C42.6 920.8 39.2 920.2 36.6 918.7L33.8 915.8L31.3 915.1L19 902.9L18.8 900.9L15.5 897.6L15.3 895.6C13.3 891.3 10.4 888.6 10.4 883.3L10.4 882.6L8.7 880.6C8.7 877.9 8.3 877.3 7 875.1L7 870.9L5.3 868.3L5.3 857.7L5.3 857L3.6 855.1L3.6 854.4L3.6 257.9L3.6 124.1L6.3 121.2L19.6 121.2L22.2 119.6L27.8 119.6L30.5 117.9C33.6 117.9 34.3 117.7 36.7 116.2C42.3 116.2 45.6 112.8 50.3 111.1L53.8 111L58.5 107.8L62 107.7L74.1 100.9C79.9 97.5 87 95.6 92.9 92.2L95.7 89.3C99.5 87.1 104.1 86.1 107.8 84L111.1 80.6C113.7 79.1 117.2 78.6 119.9 77.1L122.6 74.2L131.9 70.2L134.6 67.2C138.3 65.1 143.2 64.1 146.8 62L150.1 58.6L155.5 56.8C158.3 55.4 160.8 53.3 163.6 51.8C169.7 48.7 176.3 46.3 182.5 43.3L187.2 40L190.7 40C196.3 38 200.7 33.2 207.7 33.2C211.1 31.1 214.5 30.2 217.8 28.1L222 28.1C224.6 26.5 227.6 26.4 230.2 24.8L234.4 24.8L237 23.1L244.8 23.1L247.4 21.4L254.4 21.4L257.1 19.7C261.3 19.7 265.6 19.5 269.4 20.4C272.8 25.1 276.2 33.7 282.1 36.6L284.1 36.8L286.9 39.7C289.8 41.4 292.8 41.6 295.6 43.4L312.4 43.4C314.6 42 315.5 42.5 317.9 41.6L319.2 40.1L324.6 38.3L327.9 34.9L329.9 34.7C331.9 33.5 349.3 14.4 350.4 12.5C351.3 10.9 350.9 9.1 353 8L354.8 7.8Z"], ["claro", "M313.6 998.4C316.7 1002.4 316.9 1000.9 320.1 1002.9C320.8 1003.4 327.9 1010.4 329.5 1011.6C337.2 1017.6 346.1 1022.7 353.5 1028.4L381 1007.4L380.7 1006.3L379.4 1006.1L378.8 1007.8L377.4 1007.8L376.5 1009.5L368.2 1014.8L353.6 1026.2C351.2 1025.2 332.4 1011.9 329.8 1009.6C329.1 1009.1 327.5 1006.6 327.1 1006.4L324.2 1006.3L325 1004.2C321.9 1004.4 318.5 1001.8 315.5 999.4C315.9 999.2 317.8 997.2 318 997.1C316.1 997.4 315.5 997.2 313.6 998.4ZM378.6 996.1C381.3 997.7 380.3 998.1 382.6 995.2C379.6 994.9 380.7 994.8 378.6 996.1ZM324.2 994.7C326.4 999.9 325.4 996.8 327.1 997.1C325.5 994.4 328.1 996 324.2 994.7ZM392.3 998.1C390.6 997.2 389.7 997.4 388.3 997.1L388.7 998.3C390.9 999.7 391.7 998.4 388.7 1001.1C392.9 999.1 396.6 995.9 398.8 992.1C396.7 993 396 994.5 394.3 995.4L391.8 995.7C391.7 995.8 392.1 997.1 392.3 998.1ZM307 992C309.6 996.2 309.5 998.1 314.3 996.4L314.3 995.4L312.2 995.6L307 992ZM322.9 989.4C322.9 989.6 322.5 992.8 324.1 993.2L325.2 992.6C324.3 990.3 325.1 991 322.9 989.4ZM403.7 987.4C405 986.5 408 985 408.4 984.1L407.9 983.1C406.9 983.6 404.1 984.1 403.4 985.5L403.7 987.4ZM298.3 983.1L297.9 984.1L302 987.6L302.8 986.9L302.9 985.5C302.2 984.3 299.3 983.6 298.3 983.1ZM384.7 982.4C387.5 982.7 389.4 981.5 392.3 980.4C388.4 979.3 387.6 981.2 384.7 982.4ZM314 980.5C327.4 985.3 340.5 992.3 352.8 999.8C361.4 995.5 371.1 988.1 380.2 985.6L377.4 984.6C376.8 984.7 356.6 995.1 353.3 996.6C346.3 993.6 339.5 987.1 331.6 986.5C327.5 983.3 318.8 978.7 314 980.5ZM386 992.4C388.9 991.5 388.4 990.8 390.8 989.6L394 988.8L393.9 987L396.4 987.1L395.7 985.4C395.9 983.9 401.3 980.3 402.3 978.3C397.1 981.8 390.6 987.3 386 992.4ZM468.3 975.8C479.7 980.3 507.2 977.2 520.7 977.8L577.3 981.2C583.6 981.9 630.5 987.4 633.1 986.1C634.8 985.1 634.5 982.9 634.8 981.4L632 983.3C626.2 985 614.4 981.8 608.4 981.4L596 981.4L589.7 979.7L574.3 979.7C560.9 978.6 547.1 976.4 533.7 976.3L498.1 976.3C488.2 975.9 478.1 974.7 468.3 975.8ZM70.6 980.8L72.2 986.1C78 986.4 82.8 985.7 88.3 984.8L100.8 984.6L110 982.9L141.2 980.9L148.3 979.5L202.5 977.6C213.9 977.6 227 979.2 238 976C228.4 974.2 217.6 975.9 207.7 976.3L172.9 976.3C159.1 976.3 145.2 978.6 131.5 979.7L116.8 979.7L111.1 981.2C109.2 981.6 76.7 983.5 75.1 983.3L70.6 980.8ZM398.4 977.5C401.4 977.4 403.2 976.8 406.5 975.7C400.5 973.3 404.1 975 401.1 976.5L398.6 976.3L398.4 977.5ZM411.8 972C414.1 972.7 413.2 972.9 416.2 972.1C414.1 971.3 413.9 971.4 411.8 972ZM285.4 970.1C290.8 972.3 298.4 976.2 304.6 976.7C303.8 982.4 310.7 983.1 310.4 986L309.2 987.4C314.2 987.1 310.6 987.5 312.9 989.4L316.2 989.9C318.2 990.8 320.1 993.4 321.9 994.4L311.1 983.6L304.8 979.1L305 977.9C308.4 978.1 310.6 979.5 313.4 978.9C310.6 977.7 309.3 976.1 305.5 976.3C302.5 973.9 301.8 975.1 298.8 972.7C293.4 973 291.3 968.6 285.4 970.1ZM248.3 959.9C254.1 962.3 260.4 962.7 266.3 964.5C270.7 965.8 275.3 967.9 279.5 969.3C281.2 969.9 283.5 969.1 284.6 968.9C280.2 966.7 274 964.1 268.3 964.6C265.9 962.4 265.6 962.5 262.1 963C259.6 960.7 258.5 960.8 255.1 961.3C252.6 958.8 251.8 959.1 248.3 959.9ZM16.3 960.4C15.7 963.3 16 964.7 16.8 967.2C20.7 966.4 25.4 966.9 29.4 965.9L33.6 964.2L44.1 964.2C52.2 963.3 60.5 961.7 68.7 961.1L85.6 959.8C80.1 958.6 60.3 958.1 54.4 959.4L49.5 961.1L38.3 961.1L34 962.5L22.9 962.9C21.5 963.3 20.8 965.1 18.8 964.5C17 963.9 16.8 962.1 16.3 960.4ZM690 958.1L688.7 963.8C685.5 964.4 672.1 961.9 667.9 961.1L654.6 960.8L651.7 959.4L620.6 959.5C626.2 961.3 632.1 960.4 638 961.1C646 962 654 963.3 661.9 964.2L673.2 964.3L676.7 965.9C680.8 966.9 684.7 965.9 688.7 967.4C690 963.9 690.8 961.8 690 958.1ZM459.2 958.4C461.7 959.1 463 959.2 466.6 958.5C463.6 957.7 461.8 957.6 459.2 958.4ZM239.8 958.6C242.6 959.1 245.2 959.2 247.4 958.8C243.9 957.1 243.6 957.4 239.8 958.6ZM668 956.8C672.5 957.4 677.2 957.4 681.5 956.9C677.6 955.7 671.1 956.3 668 956.8ZM24.3 957C28.1 957.3 34 957.5 38.3 956.6L25 956L24.3 957ZM476.1 955C478.4 955.6 478.7 955.8 480.8 954.8C478.5 954.3 478 954.5 476.1 955ZM482.9 953.3C485.7 954.2 486.2 954.3 489.7 953.2C486.7 952.7 485.4 952.5 482.9 953.3ZM216.3 953.5C219.7 954.1 236.4 958.7 238.4 957.7L238.9 956.7C237.1 956.3 235.6 956.1 233.3 956.2C230.2 953.4 227 954.9 223.9 952.4C221.1 952.4 218.8 952.7 216.3 953.5ZM493 951.7C495.1 952.2 496.9 952.3 499.4 951.5C496.6 951 495.2 951.1 493 951.7ZM206.5 951.7C209.1 952.3 211.3 952.3 213.5 952C210.6 950.7 210.3 950.7 206.5 951.7ZM666.5 949.9C670.2 950.8 674 951.1 677.1 949.6C673.5 949 670 949.2 666.5 949.9ZM503.2 949.9C505.6 950.8 506.3 950.8 508.9 950C506.4 949.1 505.6 949.1 503.2 949.9ZM197.1 950.2L204.5 950.8L205 949.7C202 949.2 199.8 949 197.1 950.2ZM29.2 949.9C32.4 951 35.7 950.7 39.4 950.2C36.6 949.1 32.6 948.9 29.2 949.9ZM605.9 948.8L617.4 948.4C613.4 947.9 609.2 948 605.9 948.8ZM89 948.3L100.4 948.7C96.6 948 92.9 947.9 89 948.3ZM513.3 948.3C515.8 948.9 516.6 948.9 518.9 948C516.3 947.5 515.3 947.7 513.3 948.3ZM187.1 948.4C190.1 949.2 192.2 949.1 194.9 948.5C192.1 947.3 190.4 947.2 187.1 948.4ZM528.6 946.4C531.9 947.5 536.2 946.9 540.3 946.7C536.6 946.2 532.1 945.8 528.6 946.4ZM165.9 946.7L178.4 947.5L179.6 946.2C175.3 945.7 170.1 946 165.9 946.7ZM550.6 944.9C554.5 945.9 561 946.1 565.1 944.7C560.4 943.9 554.6 943.8 550.6 944.9ZM140.9 944.8C145.8 946.1 153.7 946.4 157.6 944.6C152.5 943.9 146.1 943.7 140.9 944.8ZM576 943.2C579.1 944.2 581.5 944 585.1 943.2C581.4 942.4 579.1 942.2 576 943.2ZM121.2 943.1C125 944.3 128.7 944.4 132.2 943.1C128.6 942.1 125.2 942.3 121.2 943.1ZM591.2 941.5C594.3 942.3 596.8 942.1 600.5 941.6C597.2 940.9 594.1 940.7 591.2 941.5ZM105.2 941.5C109.2 942.1 113.4 942.6 117 941.9L116.5 940.8L105.2 941.5ZM604.7 939.8C606.8 940.3 607.6 940.4 610 939.8C607.5 939.2 606.9 939.2 604.7 939.8ZM611.5 938.1C613.4 938.6 614.3 938.9 616.8 938.2C614.2 937.3 613.8 937.5 611.5 938.1ZM89.3 938C93.6 939.6 99.3 941.1 103.5 939.8C101.6 939.2 100.3 938.9 97.8 939.1C94.9 936.7 93 937 89.3 938ZM693.4 935.7C692.9 938.5 692.9 940.1 693.6 942.9C694.1 940 694.1 938.3 693.4 935.7ZM618.3 936.4C621.1 937.3 621.8 937.3 625.2 936.3C622.2 935.7 620.8 935.6 618.3 936.4ZM80.9 936.2C83.5 937 85.7 937.3 88.2 936.9L87.8 935.7L80.9 936.2ZM626.7 934.8C628.4 935.2 629.3 935.5 631.7 935C628.7 933.8 629.9 933.9 626.7 934.8ZM638.6 931.4C640.1 931.8 641.3 932.1 643.9 931.6C641.3 930.5 640.9 930.8 638.6 931.4ZM650.4 928.2C653.2 928.5 654.9 927.2 658.1 926.5C654.4 924.9 653.6 927 650.4 928.2ZM658.9 924.9C663.2 925.2 668.2 921.5 671.8 919L669.9 918.5L668.2 920.4C667 921.2 664.4 921.2 663.1 921.9C661.6 922.8 660.2 924.4 658.9 924.9ZM697.6 882.5C698 887.5 694.1 889.4 694.5 894.6C690.9 897.5 689.4 901.1 687.1 905C683.6 910.8 676.4 913.3 672.2 918.3C684.9 914.1 702.3 889.7 700.7 876.4C699.5 878.6 699.5 880.3 697.6 882.5ZM702.2 875.4C702.7 872.3 702.9 868.8 702.6 866.3L701.3 866.6C699.7 868.3 701.8 874.2 702.2 875.4ZM703.3 852.7C702.6 856.8 702.7 860.6 703.7 864.8L704.4 853.2L703.3 852.7ZM713.3 832.2C712.6 843.4 714.3 854.1 714.8 865C715.3 879.5 715.7 894.3 717.5 908.4C711.7 914.2 672.5 937.8 665.6 938.8L663.1 938.2C675.2 933.1 706.1 916.4 715.7 907.6C714.1 902.4 714.3 897 712 891.7C710.3 895.4 708.2 896.3 705.9 899.8L703.1 905.7L695.7 912.8L688.6 920.6C677.9 929.4 653.2 939.8 639.1 943.3C633.7 944.6 627.9 945.4 622.7 947.4C623.6 949 623.1 947.6 623.8 949.1C619.8 950.4 615.7 950.2 611.3 950.3L605 952C599.7 953.3 591.8 952.9 586.8 951.6C590.7 950 596.9 950.2 601.2 949.9C591.6 949.9 581.7 949.4 571.9 950.5L556 952.6L529.7 954.8C541.1 957.6 555.2 955 566.9 954.1L606.7 954.1C617.7 952.8 638.9 950.7 648.9 947.7C665.1 942.9 680.6 934.4 695.3 927L698 924.1C705.5 919.5 714.5 915.7 721 909.3C719.8 904 719.9 898.8 719.4 893.3C718.2 877.1 716.5 860.9 714.6 844.9C714 840.4 714.7 836.2 713.3 832.2ZM662.3 939.3C659.4 940.5 657.3 942 653.9 941.9C656.7 940.3 659 938.8 662.3 939.3ZM-7.2 828.4C-8 832.8 -7.7 836.9 -8 841.3C-8.7 849.5 -10.6 857.8 -11.2 865.9L-11.4 880.4C-12.5 889.4 -15 901.5 -14.4 910.3L5 922.3L11.1 927.2C12.7 928 14.9 927.9 16.5 928.9C29.1 936.7 42.4 943.1 56.9 947.7C63.8 949.9 71.1 949.6 78.1 950.7C85.1 951.8 92.1 953.3 99.1 954.1L139.5 954.1C150.7 955 165.8 957.7 175.9 954.6L150.2 952.6L134.3 950.5C124.5 949.4 114.6 949.9 104.9 949.9C109.4 950.2 115.5 949.9 119.3 951.6C114.3 952.9 106.3 953.3 101.1 952L95.5 950.3L82.6 949.7L82.3 947.9L83.3 947.2C82.8 946.4 60.3 941 57.5 940.1C45.6 936.3 26.6 927.8 17.6 920.7L7.2 909.7L3.3 905.9L0.1 899.6C-2.2 896.4 -4 895.5 -5.5 891.9C-8.4 896.4 -7.7 902.2 -9.5 907.5C0.3 917.5 30.7 931.4 43 938.4C33.6 938.6 -2.5 916.2 -11.2 909L-9.9 899.2L-9.3 877.3C-8.4 862.2 -4.2 843.2 -7.2 828.4ZM52.2 942.1C48.8 942 46.7 940.5 43.8 939.4C48 938.7 49.1 940.2 52.2 942.1ZM719 720.1L719.8 729.4C716.3 735 716.1 744.5 717.3 750.7L717.5 743.2L719.4 738.4L719.6 730C720.1 728.2 721.4 726.8 721.3 724.5C721.2 722.4 720.1 721.4 719 720.1ZM713.2 671.1C714.4 674.1 715 676.1 717.7 678L717.7 672C716.2 671.6 714 671.3 713.2 671.1ZM-11.2 678C-8.4 676.1 -8.1 673.8 -6.8 670.9C-12.2 672.2 -11.6 672.4 -11.2 678ZM708.6 511.4C707.9 515 707.9 518.6 708.6 522L708.6 511.4ZM-12.5 171.8C-13.2 179.2 -13.6 187.6 -12.4 195.1C-10.7 187.8 -11.1 179.3 -12.5 171.8ZM-16.4 153.5C-15.1 155.8 -14.5 158.5 -13.8 160.6C-12.1 149.1 -13.2 136 -15 124.9C-15.6 121.2 -14.8 117.3 -15.6 113.7C-19.7 123.3 -12.6 147.3 -16.4 153.5ZM722.2 112.8C719.6 122.4 721.2 147.4 718.4 152.9L719.8 155.8C720.5 158.9 718.2 160.9 717.9 163.8L718.6 190.2C721.1 182.5 720.2 170.4 719.6 161.7C723.6 155.7 720.2 148.2 721.3 141.2C722.7 133 725.2 121.1 722.2 112.8ZM-19 96.6L-17.3 99.2L-9.6 99.2C0.3 99.2 4.6 99.5 14.2 97.5L21.9 97.4L24.7 95.9L30.3 95.8L33.2 94.2L38 94L40.2 92.5C44.4 91.2 46.9 92.3 52 89.1C56.1 89.1 61.5 87.3 65.3 85.7L67.2 84L70.7 83.8C73.8 82.7 77.4 80.4 80.4 79.1C86.9 76.5 93.1 74.6 99.6 72C102.4 70.8 104.9 68.4 107.7 67.1C119.8 61.3 132.2 55.4 143.6 50C149 47.4 154.8 42.7 160.1 40C162.7 38.7 178 32.5 179.2 31.4L179.8 29.6C178.7 29.1 178.4 27.8 176.5 28.4L170.3 31.7C165.7 34.5 160 35.9 155.4 38.5C149.9 41.6 144 45.7 138.3 48.7C133.4 51.3 127.8 52.9 122.8 55.6C114.3 60.1 106.1 64.6 97.7 69C94.6 70.6 90.6 71.1 87.3 72.4L82.6 75.7C75.9 78.3 68.6 79.8 61.9 82.6L60.5 84L57.1 84.2L55 85.9L52.2 85.9L49.3 87.6C40.2 90.3 30.6 91.9 21.3 94.4L13.6 94.4L9.4 96.1L-19 96.6ZM527.1 28.6C527.3 29.9 526.5 30.1 527.5 31.5C528.3 32.6 540.5 37 542.5 38.3C549.4 42.6 556.3 46.7 563 50.1L568.5 52C572.8 54.3 577.2 57.8 581.7 60.1C588.1 63.4 595.7 65.9 602.3 68.9L603.6 70.4C607.1 72.1 619.2 77.6 622.9 78.9L625.7 78.9L631 82.3L633.8 82.3L635.8 84L638.6 84L645 87.2C650.6 89.1 656.8 89.4 661.6 92.5C662.4 92.5 672.9 94 673.5 94.2L676.3 95.9L681.9 96L684 97.5C687 98.4 721 100.2 723.2 99.2L724.7 97.4L724.3 96.3L696.4 96.1L692.9 94.4L684.5 94.3L681.7 92.7L676.1 92.7L673.3 91L668.4 90.9C665.6 90 662.8 88.5 660 87.6L656.5 87.6L654.4 85.9L650.9 85.7C647 84.4 643.3 82.1 639.2 80.8L636.4 80.8L630.8 77.7L623.9 75.7L622.6 74.1C619.3 72.8 615.4 72.2 612.1 70.7L607.4 67.4C593.3 61.2 578.1 53.2 564.6 46.8C554.5 42 537.4 29.1 527.1 28.6ZM352.9 1.3C350 4.7 347.6 8.8 345.5 12.5C343.7 15.7 328 31.4 324.8 33.2C320.4 35.7 314.5 37.6 310.4 40.2L296.4 40.2C294.5 39 293.2 39 291 38.3C283.5 35.7 273.2 23.2 270 16.5C262.3 16.5 262 17.1 255.3 18.2L245.5 18.2L243.4 19.8L240.6 19.9C236.2 19.9 233.2 21.6 228.7 21.6C223.7 24.7 216.9 24.7 211.3 26.7L209.3 28.4L205.9 28.4C202.5 29.6 197.6 32.3 194.2 33.4L191.4 33.4C189.4 34.1 187.6 36 185.9 36.7L178.9 38.5L174.2 41.7C155.4 49.3 138.1 59 121.3 69L113.2 72.4L102.8 79.2L100.9 79.3L100 80.9L98.1 81C97.5 81.6 98.1 82.6 97.3 83L94.1 82.8L94 85.5L90.9 84.4C91 84.6 91.2 86.7 91.4 87.2C90.1 86.9 88.7 86.9 87.2 86.3C87.9 87 88.8 87.5 88.9 87.8C88.9 88.5 70.7 98.1 68.6 98.3L66.1 97.7C69.1 95.5 73.8 93.4 77.4 91.3C72.9 90.9 62.2 95.9 57.3 97.6L46.9 99.5L44.8 101.1L40.6 101.2L38.4 102.7L32.9 102.8L29.4 104.5L21 104.7L18.2 106.2L0 106.4L-5 107.7C-9.7 108.1 -13.9 106.3 -17.9 107C-16.3 113.9 -16.1 107.4 -9.7 113.9C-9.7 121.5 -8.5 124.5 -8 130.6C-7.3 140.3 -8.1 145.4 -6.3 155.6L-6.3 172.7L-4.7 190.6C-5.8 192.7 -6.5 199 -9 200L-11.3 199.2C-11.7 203.4 -12.7 206.4 -16.1 208.4C-16.6 212.8 -17 214.1 -21 215.3L-25.4 176.5C-24.6 172.3 -20.9 169 -20.1 164.9C-23.5 166.7 -25.3 171.1 -27.5 174.8C-26.1 179.2 -27.4 183.5 -26.7 188.1C-24.8 199.9 -23.3 211.5 -23.3 223.7L-33.4 239.5C-33.2 243.1 -32.1 258.1 -31.5 260.9L-30 265.9C-28.8 282.4 -27.1 298.3 -25 314.6C-23.1 329.8 -23.4 346.5 -19.9 361.3L-18.2 387.7C-13 415.2 -12.5 443.9 -8 471.5C-6.5 481.1 -6.6 490.8 -4.7 500.2C-4 503.6 -4.6 506.8 -3.4 509.8C-2.7 505 -3.5 472.9 -4.5 468.2L-7.6 458.3L-7.9 447.4C-8.9 442.8 -10.5 437.8 -11.2 432.7L-13.6 403.2C-16.8 387.6 -16.6 371.2 -18.9 355.2L-23.5 317.2L-24.1 304.2L-31.1 242.8C-31 240.1 -3.4 195 -0.3 192.3C1.1 197.8 1.5 206.7 -1.3 212.1L0.6 214.4L-0.1 230.8L0.4 389.5C0.4 402.9 1 511.9 -0.7 515.1L-1.9 514.5L-2.1 515.8C-1.6 517.8 -1.4 519.1 -0.4 520.8C-1.2 533.1 3.5 579.8 -2 586.6L-1.8 580.9C-8.1 584.7 -23.3 614.5 -30.6 622.5L-30 631.8C-28.9 637.5 -26.5 645.1 -26.9 650.6C-30.5 654.6 -32.8 658.9 -35.2 663C-33.7 666.9 -34.4 670.3 -33.4 674.2L-31.7 677.7L-31.7 684L-30.3 686.9L-30 694.5C-27.1 706.3 -22 749.1 -17.1 755.4L-18.6 740.8L-20.1 736.5L-20.1 731.6L-21.8 728.1L-21.8 721.1L-23.5 716.2L-23.5 710.6L-25.2 707.1L-25.2 700.1L-26.9 697.3L-26.9 690.4L-28.6 686.1L-28.6 679.8L-30.3 675.6L-30.4 669.4C-31.1 666.8 -32.2 664 -33.6 661.8L-27.7 654.5L-25 658L-25 665L-23.3 668.5L-23.3 676.2L-21.6 679.7L-21.6 681.8C-21.6 685.5 -20.6 687.5 -19.9 690.9L-19.9 697.2L-18 701.3C-17.1 705.5 -18.7 708.3 -16.3 712.3C-16.5 716.4 -16.8 719.1 -14.6 722.4C-15 728.1 -13.9 738.4 -11.6 743.1C-10.4 736.4 -13.1 730.1 -13.1 723.2L-14.8 720.7L-14 710L-15.4 707.1C-17.4 700.7 -15.7 692.8 -17.4 686.4C-18.9 680.3 -19.2 668.3 -20.3 664.5L-21.8 661.6C-22.8 657.5 -21.6 653.9 -23.4 649.8L-20.7 643.2C-26.3 641.5 -26.3 630 -24.8 624.5C-18.9 619.1 -14.7 611.2 -10.5 604.4L-10.8 600.8C-8.2 596.4 -5.7 591.5 -2.1 588L-0.1 591.3L-1.7 604.6L-1.3 612.8L-2.5 615L-0.8 616.9L-1.3 653.3L-4 657.8L-1.3 660.2L-1.3 687.5L-3 690.3C-2.7 694.9 -3.7 698.8 -1.3 702.6L-3 704.6L-1.9 714L-2.1 753.9C-2 751.8 -1.4 750.5 -0.8 749C2.2 757.9 0.4 769.8 0.4 779.3C0.4 818.3 -6.3 879.7 21 909.1C29.5 918.2 40.3 922.9 51.3 927.2C58.6 930.1 73.1 936.5 79.8 934.8C74.6 933.3 70 930.6 64 930.6C60.9 928.1 56.8 928 53.2 925.3C45.4 925.1 23.4 910.6 18.8 902.7L18.7 900.6L15.7 897.9C13.7 894.3 12.6 890 10.4 886.5C10.4 882.3 9.1 878.8 7 875.5L7 870.6L5.3 868L5.3 856.8L3.6 854.1L3.6 123.9C7.5 119.7 14.1 121.2 19.8 121.2L22.4 119.6L27.3 119.6L30 117.9L34.2 117.9L34.9 117.9C37.9 116 41.5 114.5 45.2 114.5C49.6 111.7 54.2 110.5 58.7 107.7L62.2 107.7C68.1 103.9 80.7 97.3 87.2 94.4L92.5 92.5L95.8 89.1C99.2 87.2 104.6 85.9 108 83.9L111.3 80.6L120 77L122.7 74C125.4 72.5 128.9 72 131.5 70.5L134.8 67.1L136.8 67L141.5 63.7L146.9 61.9L150.2 58.6L155.6 56.6L163.7 51.8C171.3 47.5 179.8 44.8 187.4 40L190.9 40C193.3 39.1 196.5 36 199 35.1C201.9 34 204.9 34.2 207.8 33.2L212.6 29.9C214.9 29.1 215.8 29.5 218 28.1L222.2 28.1L222.9 28.1C225.2 26.7 227.3 26.2 229.6 24.8L233.8 24.8L234.5 24.8L236.5 23.1L237.2 23.1L244.2 23.1L246.9 21.4L254.6 21.4L257.3 19.7C261.5 19.7 265.7 19.5 269.5 20.5C274.1 27.5 276.6 32.5 284.3 36.9L287 39.8C289.9 41.5 293.6 41.5 296.5 43.4L311.9 43.4C314 42 315.6 42.4 318 41.5C320 40.8 327.4 36 330 34.6L345.5 19L345.7 17C346.6 15.1 352.8 8.7 354.3 7.6C357.1 12 373.5 32.4 378.5 34.9L380.6 35L383.9 38.3C387.7 40.5 392.4 41.1 396.1 43.4L412.2 43.4C414.3 42 414.9 41.7 417.7 41.7C422.1 38.9 432.1 31 434.8 26.2C436.2 23.8 437.1 22.1 439.3 19.9C443.8 19.6 448 19 451.7 21.4L461.5 21.4L464.1 23.1L471.1 23.1L473.8 24.8L478 24.8C481.4 26.9 485.5 28.1 489.7 28.1C493.6 30.7 499.1 33.2 504 33.2C508.4 36 508.2 35.3 512.7 36.9L517.5 40L521 40C522.9 40.7 527 43.9 529.1 44.9C534.2 47.4 539.6 49.2 544.6 51.8L549.3 55L554.7 56.9L558 60.3C560.6 61.8 564.1 62.3 566.8 63.8L569.5 66.8L582.2 72.5L584.9 75.4C587.6 76.9 591.1 77.4 593.7 78.9L597 82.3C600.7 84.4 605.4 85.4 609.1 87.5L611.9 90.5C621.2 95.8 632.8 100.5 642.8 106C647.1 108.4 652.1 109 656.4 111.1L657.8 112.7L661.2 112.8L663.2 114.5C667 115.8 669.6 115.4 673.4 117.9L674.1 117.9L678.3 117.9L680.3 119.6L681 119.6C683.9 119.6 684.9 119.8 687.2 121.2L699.8 121.2L704.6 124.1L704.6 634.8L704.8 770.8C704.8 790.8 702.4 825.3 705.1 843.7C708.2 835.4 706.3 818.4 706.3 808.6L706.1 754.2L708 745.2L708.2 733.6C708.5 724.6 705.6 707 709.1 699.7L707.6 697.2L707.5 660.5L709.9 657.7L707.4 653.3C706.6 650.8 706.3 620.6 706.7 617.5L708 614.7L706.3 591.1L708.6 588L717.4 601.6L717.1 602.6L715.5 601.9L715.2 603C717.5 605.9 731.1 624.2 731.7 626.7C732.7 630.5 731.6 635.3 730.5 638.8C729.5 642 729.8 642.5 726.7 643.4C730.3 649.4 727.6 656.7 726.6 663.3L726.6 670.3L725 674.5L724.9 682.2L723.2 685C723.1 685.5 722.3 702.5 721.9 705.1C721.4 708.4 719.5 710.4 720.1 714.2L722 718.2C723 715.4 721.9 712.8 722.7 709.8L724.5 705.7L724.5 699.6C725.8 694.9 726.7 690.3 727.9 685.6L728.1 677.9L729.8 673L729.8 666.7L731.4 663.2L731.5 657C732.2 655.4 734.1 655.2 735.1 654.7C736.5 657.2 738 659.5 739.9 661.8L737 667.5L736.6 675.7L735.1 677.9L735.1 684.2L733.6 687.1L733.2 696C731 703.3 730.1 711.2 728.3 718.5L728.1 726.1C726.4 733.1 722.8 749.4 723.7 755.9C728.2 743.8 729.4 729.5 731.5 716.3L733.2 711.4C734.2 704.8 735.2 698.3 736.6 691.8L736.6 686.2L738.3 682C739.6 675.5 738.6 668.2 741.7 662.4C739.6 659.5 738 656.7 735.1 654.5C734.6 652.4 734.2 651.5 733.2 649.8C733.2 640 737 631 736.3 621.2C735.3 620.2 730.3 614.2 729.8 613.2L729.7 611.2L726.8 608.3C723.1 601.9 713.6 585.7 708.5 581.5L708.3 586.4C707.4 585.4 706.6 586 706.3 583.8C703.9 567.4 707 549.6 707.2 533L706.1 445.3L706.3 272.3L705.9 215.4L707.6 212.2C705 207.6 705.8 197.9 706.6 192.5C708.7 194.3 735.9 237.7 736.9 241.1C738.5 246.6 733.9 268.9 733.4 276L727.9 333.9L724.9 355.8C724.1 366.4 722.8 376.8 721.5 387.3L721.3 397C719 411.2 717.4 425.8 716.3 440.2L714.3 447.1L713.7 457.2L710.3 472.6C709.7 480.3 708.2 503 709.9 508.7C712.7 502.5 712 489.4 712.9 482.1L714.3 477.1L714.8 464.7L716.2 461.1L716.3 452.7C717 446 717.8 438.7 719.4 432.3L719.8 418.5L721.3 414.2L721.5 403.8C722.1 396.6 724.1 389.4 724.7 382.2C726 366.2 727.2 350.8 729.8 334.9L729.8 326.5C730.9 313.9 732.4 300.6 734.9 288.4L734.9 280C735.4 273.8 738.2 245 739.7 241.4C737.4 236.8 731.7 228.7 730.2 224.9C727.3 217.7 733.7 184.9 733 173.7L726.6 164.4L725.3 164.7C726.7 168.6 729.3 173 731.7 176.9C727.8 189.1 731.2 204.2 726.2 215.8C722.7 213.7 721.5 208.8 718.4 205.3C717.9 201.8 717.8 198.1 717.1 194.9L715.8 200.4C714.5 198.3 712.2 195.8 711.3 193.1C709.1 186.9 715.9 125.9 716.1 113.8C721.6 108.3 719.8 111.4 722.2 111.3L722.9 110.3C723.3 108.7 723.2 108.3 723.2 106.8C721.1 106.8 719 107.5 716.6 107.8C713.2 108.2 698.1 106.2 692 106.2L687.9 106.2L684.3 104.6L676.6 104.5L673.1 102.8C669.2 101.9 665.1 102.3 661.2 101.1C658.5 100.3 655.6 98.6 652.8 97.8L648.7 97.5L642.3 94.5L633.4 92.6L631.4 91L628.9 91.5C632.4 93.4 637.2 95.7 640 97.6L637.7 98.5L617.2 88.4C617 87.6 617.9 87.1 618.8 86.3C617.2 86.9 616 86.8 614.5 87C615.3 86 614.8 85.5 615.6 84.5L611.9 85.3L612.4 83.2L609.2 83.4L609.1 81.6C608.1 80.6 598.9 76.6 596.9 75.5L587.2 69.2C568.5 59.5 549.1 50.5 530.7 40.2C526.6 37.9 510.7 32.1 505.5 30.3L502.1 30L500.8 28.5L497.3 28.4L495.3 26.8C492.2 25.7 488.6 26 485.5 25L483.6 23.3L480.1 23.2C476.6 22.2 473.1 20.9 469.6 19.9L463.3 19.9L460.5 18.2C459.4 17.9 438.2 16.5 436 16.6C434.9 19.7 432.5 21.1 430.8 24C425.3 33.5 418.1 35.1 409.9 40.2L395.9 40.2C393.1 38.4 389.8 38.4 387 36.8C376.5 30.9 369 21.5 361.1 12.7C357.9 9 356.3 4.3 352.9 1.3Z"], ["luz", "M624.9 985C627.8 986.3 629.7 986.5 633.1 985.6C629.4 984.3 628.7 983.2 624.9 985ZM73.2 985.7C77.1 986.6 77.8 986.6 81 984.8C77.4 983.3 76.4 984.3 73.2 985.7ZM18 964.9L20 966.1C21.8 966.6 41.5 963.4 44.5 962.8L56.3 962.5L57.1 961.3C47.2 959.9 27.9 962.8 18 964.9ZM648.6 961.3C651.6 962.9 684.6 966.4 688.1 965.1C680.2 962.9 656.4 959.7 648.6 961.3ZM18.6 903.7C21.5 907.9 25.9 912.7 30.2 914.7C27.1 910.9 22.7 906.5 18.6 903.7ZM2.5 838.8L2.3 856.7L3.8 861L4 867.9C6.3 878.9 9.7 894.6 18.2 902.5L18.5 900.6L15.5 898.1C12.6 893.3 7.9 883.5 8.3 877.5C6 874 7.4 872.2 4.9 869.2C5.2 864.3 6 858.8 3.3 854.9L2.5 838.8ZM2.1 775.5C-0 786.4 0.8 799.2 1.3 810.6L2.1 817.9C1.8 824.7 0.3 830.8 2.4 837.6C4 831.7 3.9 780.5 2.1 775.5ZM2.1 751.8L1.1 767.7C2.1 770 2.2 772 2.4 774.4C3.5 767.8 4.2 757.6 2.1 751.8ZM2.5 741C1.4 744.2 2.1 746.3 2.3 749.5C2.7 746.6 3.1 744 2.5 741ZM727.3 731.1C726.8 733.5 726.8 735 727.3 737.5C728 735 727.9 733.4 727.3 731.1ZM2.3 722.4C2 727.7 1.3 732.9 2.3 738.1C3.7 733.6 3 727.2 2.3 722.4ZM729.2 720.3C728.4 723.3 728.4 725.2 728.9 728.3C729.8 725.5 729.7 723.1 729.2 720.3ZM2.3 699.5C1.6 702.2 1.6 703.1 2.6 705.9C3.1 703.3 3 702 2.3 699.5ZM714.1 671.8C714.7 674.3 715.3 676.1 717.4 678.2C717.8 674.2 719.2 672.2 714.1 671.8ZM-11.3 677.9C-10.6 677.2 -6.9 674.8 -8.1 672.3L-9.9 671.6L-11.1 672L-11.3 677.9ZM2.5 671.4C0.8 678 0.7 691 2.5 697.8C3.6 689.2 3.1 679.8 2.5 671.4ZM-33 664.2C-33.7 669 -25.9 716.4 -24 722.3C-23 716.2 -30.8 669.5 -33 664.2ZM738.9 663.8C738.2 668.7 736.4 672.4 736.8 677.9C735 680.9 733.2 694.2 733.4 698.4C731.3 701.7 731.7 704 731.9 707.9C729.6 711.4 729.9 715 730.2 719.4C733.3 711.2 737 682.6 738.3 672.6L740.2 665.7L738.9 663.8ZM-12.7 606C-18.5 610.8 -23.7 618.9 -27.3 625.5L-25.6 625.6C-23.5 624.6 -13.3 608 -12.7 606ZM718.6 605.8C721.1 612.7 727.1 617.7 731.1 624.2L732.2 627.3L733.5 627.1C732.6 621.4 723.2 609.3 718.6 605.8ZM2.3 594.6C0.9 601.4 0.6 664.1 2.4 668.8C4.5 660.1 2.3 650.5 2.3 641.8C2.3 628.8 4.7 606.9 2.3 594.6ZM709.9 584.7C713.5 593.2 725.2 610.7 731.5 616.1C726.7 607 720.5 597.9 714.3 589L711.3 586.5L710.9 584.6L709.9 584.7ZM-23.1 610.9C-24.1 614.9 -27.1 618.3 -29.9 621.6L-29.1 629.3C-28.1 626.9 -28.2 625.4 -28.6 622.7C-22 612.8 -7 594.9 -3.6 583.8C-11.3 590.6 -15.4 604 -23.1 610.9ZM731.7 230.3C733.1 232.8 735.2 235.4 736.4 236.9C734.4 234.3 734.3 232.2 731.7 230.3ZM-31.1 239.1C-27.9 235.6 -26.1 231.1 -23.7 227C-26 229.9 -29.5 234.8 -31.1 239.1ZM718.4 207.4C719.4 210.1 728.6 227 730.3 228.6L731.3 228.5C728.3 224 728.5 218.5 723.3 215.2C722 211.9 721.2 209.5 718.4 207.4ZM-12.1 207.2C-15.3 209.6 -15.9 211.3 -16.8 215.3C-19.2 216.6 -20.7 218.2 -22.8 218.7C-22.7 221 -22.4 224.7 -22.5 225.8C-19 219.6 -14.7 213.6 -12.1 207.2ZM-11 206C-8.4 202.5 -8.9 203.9 -10.1 200.8C-11.3 203 -11.4 202.5 -11 206ZM713.1 199.7L717.7 206.7L717.5 201.2C713.9 200.9 715.6 199.9 714 199.2L713.1 199.7ZM705.5 155.3C704 167.1 704 181 705.4 192.5C707.9 188 708.9 192.1 710.9 194.7C710.1 190.6 709 187.6 705.9 184.6L705.5 155.3ZM-15.9 115.3C-17.1 121.9 -16.4 129.2 -15.8 135.7C-14.7 130.4 -14.4 121.3 -15.9 115.3ZM722 115.1C721.2 127.5 718.6 141.1 720.6 153.4L721.1 132.3L722.6 130.4C723.5 126.3 723 118.6 722 115.1ZM-18.2 96.7C-12.4 100.9 0 98.6 7.4 97.8L28.2 95.6C34.7 93.7 42 92.7 48.5 90.5C74 81.7 99.5 71.8 123 60.1C130 56.7 139.5 50 146.4 46.8L148.3 46.8L149.5 45.2C153.6 43.3 176.1 33 178.7 30.5L179.3 28.8C175.4 30.6 169.6 32 165.2 34.1L155.2 40.7C152.9 42.1 149.1 42.7 146.9 44L145.3 45.9L143.5 45.7C140.4 47.4 136.1 50.7 132.8 52.7C130.6 54 127 54.4 124.7 55.9C105.3 68.3 56.9 87.6 32.2 92.6C20.2 95.1 7.4 96.9 -5.1 96.9C-9.5 96.9 -14 95.8 -18.2 96.7ZM526.9 28.9L527.3 30.8L529.8 31L530.8 32.7C533.2 34.3 538.4 36.9 541.1 38.1C545.5 40.1 552.7 42.8 556.4 45L563.2 49.9C601.8 68.8 631.8 83.6 678.1 95.6L698.2 97.8C705.9 98.7 718 100.9 724.7 96.8C715 94.4 703.1 98.2 692.6 96.1C679.9 93.5 667 91.2 654.8 87.5C633.2 81 611 71.5 591.9 61C589.4 59.6 585.7 59.1 583 57.6L581.8 56C579.9 55 575.1 54 573.4 52.9C569.1 50.2 564 46.7 559.7 44.2C558.1 43.3 552.7 41.8 551.3 40.9C548.1 38.9 544.4 36 540.6 34.3C538.1 33.2 531.8 31.6 530.2 30.7L528 28.4L526.9 28.9ZM353.2 1.5L347.2 10.6L342.4 15.6C332.5 28.1 320.3 39.9 303.7 41.3L295.1 40.2L287 36.7C279 32 274.7 22.8 268.6 16.5C255.9 17.7 225.4 20.9 216.2 26.7C209.4 26.7 202 30.8 195.9 33.4C193.9 34.3 191.3 34.6 189.1 35.4C174 41.4 158.8 49.8 145.1 56.4L137.8 61.6L136.5 61.4C132.7 63.5 130.3 66.1 126.3 66.3L126.1 68.1L123.4 68.1C122.3 68.6 120.8 71.1 119.5 71.9L117.6 72C115.2 73.1 112.4 75.6 110.7 77C104.2 82.4 64.4 102.6 55.2 106.2C48.9 108.7 28.7 114.3 25.2 116.4C22.6 116.3 21.4 116.6 19 117.8C12.3 116.6 8.1 120.2 0.6 116.8C5.4 115.2 10.4 116.2 15.2 115.3C22.5 113.9 30.3 112.1 36.6 108.2C30.2 108.1 24.2 109.6 18.2 108.7C25.4 107.9 33.8 105.6 39.9 103.4C36.6 103.1 35.7 103.1 33.1 104.7C26.1 104.3 20 106.2 12.9 106.2L9.4 106.2L4.5 107.9C-0.3 108.5 -5.3 107.6 -9.8 108.6C-8 114.6 -8 122.4 -6.8 128.3L-5.9 121.1C-4.3 120.8 -2.9 120.2 -1 118.9C2.6 125.9 0.6 174.3 0.3 185.2C-4.5 188.3 -3.9 192.8 -5.8 197.2C-4.1 194.5 -2.5 191.7 -0.1 189.7C2.6 201.1 1.4 255.2 0.8 270L1.3 299.4C1.3 321 1.4 342.7 1.9 364.2L1.1 368L1.1 404.8C2 412.2 1.1 419.7 1.1 427L1.9 436.3C1.2 452.7 1.3 469.7 1.9 486L1.1 490.5L1.9 508C2.3 518.2 1.5 528.8 1.1 539L1.7 565.5C1.4 574.4 0.5 584.9 2.1 592.8C4.6 577.2 3 559.7 3 543.6C3 510.7 3.6 477.9 2.8 445.3C2.4 432.3 2.9 418.9 3.4 405.8C4 389.1 2.7 371.8 3.4 354.7L3.4 124.1L6.3 121.2L19.6 121.2C24.4 119.6 21.4 119.6 28 119.6C32.5 116.7 39.2 116.1 44.5 114.5L49.9 111.3C56.1 109.1 62.6 107.3 68.6 104.3L165.8 50.4C173.2 46.8 180.3 43.2 187.2 40.1L194.1 38.1L198.9 35.2C204.4 33.2 213.6 31 218.1 28.1C222.2 28.1 227.4 26.8 230.5 24.6C233.4 24.7 234.9 24.5 237.3 23.1C241.1 23.1 243.8 23.4 247 21.4C251 21.4 254.1 21.8 257.3 19.7L269 19.9C273.4 24.7 275.7 33.4 282.2 36.6L284.2 36.8L286.9 39.8C289.9 41.5 293.5 41.6 296.4 43.4L311.8 43.4L312.5 43.4C315.2 41.6 318.2 41 321.3 39.5C323.3 38.6 323.9 36.7 324.7 36.1L328.8 34.3C334.6 30.9 340.7 23.9 344.8 18.5C347.9 14.4 350.4 9.5 354.8 7.6C356.6 12.4 373.2 31.4 378.4 34.6L381.9 35.9L383.4 38.1C386.8 40.4 392.8 41.2 396.2 43.4L412.3 43.4L414.4 41.7C429.4 35 428.9 30.1 439.5 19.7L449.2 19.7C452.7 21.9 456.6 21.4 460.9 21.4C464.1 23.4 467.2 23.1 471.1 23.1L473.8 24.8L478 24.8C480.6 26.4 482.9 26.5 485.5 28.1L489.7 28.1C492.4 29.9 495 31.3 498.4 31.4C500.8 33.1 509 36.3 511.9 36.4C515.4 39 517.4 38.9 521.2 40.3C525.2 41.7 529 44.7 532.7 46.8C539.9 50.7 548 53.2 555.1 57.2L557.8 60.1C560.6 61.5 564.1 62.1 566.6 63.7C569.2 65.3 570.8 67.4 573.4 68.8L582.1 72.4L584.8 75.3C587.5 76.9 591 77.4 593.6 78.9L597 82.2C600.8 84.4 605.4 85.5 609.2 87.6L612 90.6C619 94.6 627.2 97.2 634.4 100.9C638.9 103.3 643.3 105.4 647.9 107.7L649.2 109.2L652.6 109.4L658 112.8L661.5 112.8L662.8 114.4C664.8 115.3 668.9 115.4 671 116.2L673.7 117.9L677.9 117.9L680.6 119.6C684.3 119.6 684.1 120.3 686.9 121.2L700.2 121.2C701.9 121.8 703 122.9 704.8 123.3C705.6 133.1 703.6 145.2 705.6 154.1L705.5 122.4L707.7 118.7C710.9 122.1 711.9 120.2 713.2 125.1C714.8 120.2 714.8 113 715.6 108.1L701.7 107.9L696.8 106.2L684.9 106.2C680.7 105.3 677.7 104.5 673.1 104.7C670.4 102.9 669.3 103 666.1 103.7L687.9 109C681.8 109.4 674.9 107.6 669.6 108.7C676.7 111.9 683.8 114.1 691.4 115.3C696.3 116.1 701.2 115.3 705.6 117.1C697.2 119.7 693.8 116.7 687.5 117.8C685.1 116.7 683.4 116.2 680.6 116.4C675.5 113.1 669.2 113.6 663.5 111.2L629.2 95.9L595.3 77L591.6 73.8C588.3 72.1 585.6 70 582.2 68.3L580.3 68.2L579.5 66.7C561.7 56.9 542.1 47.3 522.5 38.3C518.2 36.3 513.5 33.6 509 32.1C498.1 28.3 487.5 25.4 476.4 21.7L469.7 21.4C461.8 18.9 444.7 16.4 436.2 16.9C429.7 29.4 418.3 39.5 404.2 41.3L394.9 40.2L383.8 35.1C373.2 28.6 358.2 12.6 353.2 1.5Z"]] };
// filo: oro, hueco y oro, medidos desde el borde hacia dentro
const MARCOS = {
  r2: { d: SILUETA_ESP, filo: [6.1, 9.6, 14.7], hueco: '#0c0b08', sueltas: PIEZAS.r2, fuera: 0.04 },
  r3: { d: SILUETA_ESP, filo: [6.1, 9.6, 14.7], hueco: '#12100d', sueltas: PIEZAS.r2, fuera: 0.04 },
  r4: { d: SILUETA_ESP, filo: [6.1, 9.6, 14.7], hueco: '#070d2c', laminas: PIEZAS.r4, fuera: 0.04 },
};
const TONOS = { base: '#75602f', azul: '#1b2a8c', medio: '#a88d52', claro: '#cdb67c' };   // «luz» lleva el metal que se mueve
function siluetaActual(W, H) { const M = MARCOS[P1.forma]; return M ? M.d : pathFC26(W, H); }
function marcoDetras(trazo) {   // lo que asoma por detrás de la carta
  const M = MARCOS[P1.forma]; if (!M) return '';
  return (M.sueltas ? `<path d="${M.sueltas}" fill="${trazo}"/>` : '') +
    (M.laminas || []).map(([t, d]) => `<path d="${d}" fill="${TONOS[t] || trazo}" fill-rule="evenodd"/>`).join('');
}
function filo(d, trazo) {
  const M = MARCOS[P1.forma]; if (!M) return `<path d="${d}" fill="none" stroke="${trazo}" stroke-width="${P1.borde * 2}"/>`;
  return [2, 1, 0].map(i => `<path d="${d}" fill="none" stroke="${i === 1 ? M.hueco : trazo}" stroke-width="${f1(M.filo[i] * 2)}" stroke-linejoin="miter"/>`).join('');
}

/* === P2 · HUD === */
// Media, posición, nombre, líneas, 6 stats y 3 huecos, con datos de ejemplo. Sin foto: ese sitio queda limpio.
const JUGADORES = [];
let DATOS_PROV = { nombre: '', posicion: '', media: 0, stats: [], pais: 'ES', foto: '', dorsal: null, tipo: 'r1' };
const P2 = {
  mediaX: 128, mediaY: 225, mediaTam: 150,
  posY: 300, posTam: 56,
  nombreY: 632, nombreTam: 72, nombreEspacio: 3,
  linea1Y: 664, linea2Y: 806,
  lineaGrosor: 2, lineaLargo: 560, lineaOpacidad: 0.5, lineaDesvanecer: 0.3,
  statsY: 714, statsHueco: 58, statsEtiquetaTam: 30, statsNumeroTam: 52, statsSeparacion: 96,
  escudosY: 876, escudosRadio: 30, escudosSeparacion: 100
};
// Fila de abajo. Trazos del logo oficial del IMD (imd.sevilla.org), sin el subtítulo.
const LIGA_IMD = { ocho: 'M58.8 197.1L55.7 190.7C53.3 188.8 52 186.2 51 184.2L48.2 184.3L47.6 186.9L44.2 188.5C43 189.8 36.3 197.9 35.5 199.5L29.7 204.2C28.3 195.1 47.9 188.2 47 178C38.8 181.8 30.2 191.4 24 198.5C16.1 207.5 8.7 217.2 4.8 228.3L3.8 235.6C-5.2 270.7 12.6 316.6 49.8 327.8L60.7 331.8C92 336.4 126.9 333 147.5 306C159.4 290.4 164.2 274.2 164.2 254.5C164.2 182.8 86.1 155.8 51 102.5C48.3 98.5 45.2 94 43.8 89.3C41.2 80.5 42.4 72.2 43.2 63.5C44.5 50.3 53.3 37.1 66.1 31.9C111.5 13.6 131.4 62.3 120.2 99.2C117 110.1 106.7 117.1 100.2 126C101.5 129.1 101.4 131.7 101.5 134.5C105.6 132.7 109.9 128.7 114.3 128.3C112.9 131.5 109.1 135.3 108.6 139.1C112.1 138.3 118.8 132.7 120.7 128.8C123.6 127.8 124.7 125.8 126.9 124.4C126.6 129.8 120.1 133 118.6 139.2C127.2 139.2 140.4 122 144.9 114.6C155.7 96.9 163.6 74 157.2 52.8C155.3 46.3 154.3 40.1 150.8 33.8C146.8 26.8 139.9 20.4 133.6 15.6C89.5 -18.1 25.2 5.4 9.5 57.5C6.8 66.5 7.4 76.3 8.2 85.2C13.2 138.5 66.4 166.9 101.4 201.9C183.6 284.1 63.2 350.3 39.7 268.2C36 255.3 34.9 239.7 40.4 226.6C44.9 216 53 206.8 58.8 197.1ZM48.5 193C47.4 197.5 44.4 202.1 40.1 203.1C40.9 199.3 44.6 193.7 48.5 193ZM51.2 188.8C51.8 191.5 52 191.2 49.2 193.2C48.7 190.2 48.5 190.7 51.2 188.8ZM111.8 120.8C111.2 123.9 111.9 123.2 108.8 123.8C108.7 120.3 108.3 120.7 111.8 120.8Z', letras: 'M211.8 1.4L211.8 118.8C217.3 120.5 252.4 121.3 258.3 119.8L262.2 117.3C267.9 118.1 273.4 116 278.4 113.2C285.9 109.1 293.9 106 299.2 98.3C316.5 73.3 315.6 25.5 285.7 8.8C273.6 1.9 260.4 0.2 246.2 0.2C236 0.2 220.9 -2.3 211.8 1.4ZM236.5 99C234.8 91.7 234.8 27.6 236.6 20.9C243.6 18.3 255.9 18.7 262.5 22L269.9 24.4C294.9 40.9 289.6 100.2 250.7 100.2C245.8 100.2 240.9 100.8 236.5 99ZM55.8 1.4L55.8 118.7C61.4 120.7 72.5 121.2 77.6 117.9C78.1 104.8 75.1 35.3 77.8 30.2C84.5 41.5 96.2 89.7 102.7 107.2C104.2 111.2 104.2 115.2 106.5 119L128.3 119.2C132.7 113.1 133.6 104.8 135.8 97.7C138.1 90 156.1 35 158.4 32.4L160.8 36.3L159.8 56.9L160.4 118.9C167 120.6 176.4 120.5 182.9 119.1C184.4 113.5 184.5 7.5 183 1C174.1 -1.2 157.4 -1.5 148.8 1.2C144.2 15.3 123.5 83 118.3 90.2C112.6 83.9 95.5 16.4 90.1 2.1C82.6 -1.5 63.4 -1.7 55.8 1.4ZM-0.2 1.4L-0.1 118.8C6.3 120.8 17.1 120.7 23.6 118.9C25.7 107.9 25.9 10.4 23.4 0.9C16.9 -0.4 5.8 -1.1 -0.2 1.4Z' };
const ESCUDO_MINI = (BASE+'img/9b41be763c.webp');   // el de R4 en todas
/* === BANDERAS === */
// Dibujadas en 90 x 60 y con los escudos simplificados: en la carta se ven muy pequeñas. Sin id ni recortes, porque la misma sale varias veces en la página.
const { PAISES, BANDERAS, COMUNES, codigoPais, buscaPais } = (() => {
const r1 = n => Math.round(n * 10) / 10;
const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const K = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const O = (x, y, rx, ry, c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
const A = (x, y, r, c, g) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="${g}"/>`;   // aro
const F = (d, c) => `<path d="${d}" fill="${c}"/>`;
const L = (d, c, g) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${g}"/>`;
const T = c => R(0, 0, 90, 60, c);
const HP = (...a) => { let y = 0, s = ''; for (let i = 0; i < a.length; i += 2) { s += R(0, r1(y), 90, r1(60 - y), a[i]); y += a[i + 1]; } return s; };   // franjas tumbadas: color, alto…
const H = (...c) => HP(...c.flatMap(k => [k, 60 / c.length]));                                          // franjas tumbadas iguales
const V = (...c) => c.map((k, i) => R(r1(i * 90 / c.length), 0, r1(90 - i * 90 / c.length), 60, k)).join('');   // franjas de pie iguales
const polar = (x, y, r, g) => { const a = (g - 90) * Math.PI / 180; return [r1(x + Math.cos(a) * r), r1(y + Math.sin(a) * r)]; };
// Estrella (o sol) de n puntas; k = cuánto se hunde entre puntas; g = giro en grados
const S = (x, y, r, c, n = 5, k = .382, g = 0) => F('M' + Array.from({ length: n * 2 }, (_, i) => polar(x, y, i % 2 ? r * k : r, i * 180 / n + g).join(' ')).join('L') + 'Z', c);
const SS = (c, r, ...p) => p.map(([x, y]) => S(x, y, r, c)).join('');                                   // varias estrellas
const CORRO = (x, y, radio, n, r, c) => SS(c, r, ...Array.from({ length: n }, (_, i) => polar(x, y, radio, i * 360 / n)));
const M = (x, y, r, c, fondo, dx = 3, dy = 0, k = .8) => K(x, y, r, c) + K(x + dx, y + dy, r1(r * k), fondo);   // media luna
const TR = (c, w = 45) => F(`M0 0L${w} 30L0 60Z`, c);                                                  // triángulo del mástil
const N = (f, c, g = 16, c2, g2 = 8) => T(f) + R(28 - g / 2, 0, g, 60, c) + R(0, 30 - g / 2, 90, g, c) + (c2 ? R(28 - g2 / 2, 0, g2, 60, c2) + R(0, 30 - g2 / 2, 90, g2, c2) : '');   // cruz nórdica
const X = (c, g) => { const v = r1(g * 2 / 3); return F(`M0 0H${g}L90 ${60 - v}V60H${90 - g}L0 ${v}ZM90 0V${v}L${g} 60H0V${60 - v}L${90 - g} 0Z`, c); };   // aspa de esquina a esquina
const E = (x, y, w, h, c, borde, g = 1.5) => `<path d="M${x - w / 2} ${y - h / 2}H${x + w / 2}V${r1(y + h * .1)}Q${x + w / 2} ${r1(y + h * .38)} ${x} ${y + h / 2}Q${x - w / 2} ${r1(y + h * .38)} ${x - w / 2} ${r1(y + h * .1)}Z" fill="${c}"${borde ? ` stroke="${borde}" stroke-width="${g}"` : ''}/>`;   // escudo
const en = (x, y, k, s, g = 0) => `<g transform="translate(${x} ${y}) scale(${k})${g ? ` rotate(${g})` : ''}">${s}</g>`;
const UK = T('#012169') + X('#fff', 9) + F('M0 0L30 20H24L0 4ZM90 0H84L54 20H60ZM90 60L60 40H66L90 56ZM0 60H6L36 40H30Z', '#c8102e') + R(35, 0, 20, 60, '#fff') + R(0, 20, 90, 20, '#fff') + R(39, 0, 12, 60, '#c8102e') + R(0, 24, 90, 12, '#c8102e');
const UKm = en(0, 0, .5, UK);                                                                          // la británica en la esquina
const LAUREL = (x, y, r, c, g = 2) => L(`M${r1(x - r * .6)} ${r1(y - r * .8)}A${r} ${r} 0 1 0 ${r1(x + r * .6)} ${r1(y - r * .8)}`, c, g);
const PAJARO = c => F('M0-9Q4-9 4-5L7-4L4-2Q5 0 4 3Q10-1 14-9Q16 2 8 8L4 9L7 14H-5L-3 9Q-9 8-12 1Q-13-5-11-9Q-7-1-3 1Q-5-9 0-9Z', c);
const AGUILA2 = c => F('M0-6L3-12L8-10L5-8L4-4L14-13L19-11L18-3L14-4L16 2L11 1L12 6L6 5L7 10L3 9L0 15L-3 9L-7 10L-6 5L-12 6L-11 1L-16 2L-14-4L-18-3L-19-11L-14-13L-4-4L-5-8L-8-10L-3-12Z', c);   // de dos cabezas
const HOJA = c => F('M0-12L2.3-7.6L4.6-8.8L3.6-3.2L6.4-6L7.2-4.2L10.4-4.8L9.2-1.2L11 0L5.8 4.4L6.4 6.6L.7 5.9L.8 12H-.8L-.7 5.9L-6.4 6.6L-5.8 4.4L-11 0L-9.2-1.2L-10.4-4.8L-7.2-4.2L-6.4-6L-3.6-3.2L-4.6-8.8L-2.3-7.6Z', c);
const SOL = (x, y, r, c, n = 16, b = 1.7) => S(x, y, r * b, c, n, .55) + K(x, y, r, c);
// Escudo de Andalucía: Hércules entre dos leones y las dos columnas, con su arco
const ANDALUCIA = L('M36 22A9 9 0 0 1 54 22', '#c8962e', 3) + R(33.5, 22, 4.5, 18, '#e3b64a') + R(52, 22, 4.5, 18, '#e3b64a') + R(32.5, 20.5, 6.5, 2.8, '#9a6c17') + R(51, 20.5, 6.5, 2.8, '#9a6c17') + R(31.5, 39, 27, 4, '#9a6c17')
  + F('M39 39V33Q39 30 42.5 30.5L43.5 39ZM51 39V33Q51 30 47.5 30.5L46.5 39Z', '#c57a1c') + K(41, 30, 2.5, '#a85f12') + K(49, 30, 2.5, '#a85f12') + K(45, 21.5, 2.5, '#8a4b22') + F('M41.5 24.5H48.5L47.4 32L47.8 39H42.2L42.6 32Z', '#b4683a');
// Trigramas de Corea: 1 = raya entera, 0 = raya partida
const TRIGRAMA = (x, y, g, rayas) => en(x, y, 1, rayas.map((e, i) => { const d = i * 4.5 - 6; return e ? R(-7, d, 14, 3, '#111') : R(-7, d, 6, 3, '#111') + R(1, d, 6, 3, '#111'); }).join(''), g);
const rayado = (n, a, b) => H(...Array.from({ length: n }, (_, i) => i % 2 ? b : a));

// Código: [nombre, dibujo, otras formas de llamarlo separadas por |]. Los 9 primeros códigos ya están en cartas guardadas: no cambiarlos.
const TABLA = {
  ES: ['España', R(0, 0, 90, 60, '#c60b1e') + R(0, 15, 90, 30, '#ffc400')],
  AN: ['Andalucía', H('#006633', '#fff', '#006633') + ANDALUCIA],
  IT: ['Italia', V('#009246', '#fff', '#ce2b37')],
  FR: ['Francia', V('#0055a4', '#fff', '#ef4135')],
  DE: ['Alemania', H('#111', '#d00', '#ffce00')],
  RO: ['Rumanía', V('#002b7f', '#fcd116', '#ce1126')],
  AR: ['Argentina', H('#74acdf', '#fff', '#74acdf') + SOL(45, 30, 6, '#f6b40e', 16, 1.65) + A(45, 30, 6, '#85340a', .9)],
  CO: ['Colombia', HP('#fcd116', 30, '#003893', 15, '#ce1126', 15)],
  PE: ['Perú', V('#d91023', '#fff', '#d91023')],
  // Las más probables
  MA: ['Marruecos', T('#c1272d') + L('M45 13L54.9 43.6L28.9 24.7H61.1L35.1 43.6Z', '#006233', 3.6)],
  PT: ['Portugal', T('#da291c') + R(0, 0, 36, 60, '#046a38') + A(36, 30, 12, '#ffe900', 3) + L('M25 25L47 35M25 35L47 25', '#ffe900', 1.6) + E(36, 30, 14, 17, '#fff', '#da291c', 2.6) + [[36, 24.5], [36, 29], [36, 33.5], [32.3, 29], [39.7, 29]].map(([x, y]) => K(x, y, 1.5, '#002d73')).join('')],
  BR: ['Brasil', T('#009739') + F('M45 6L83 30L45 54L7 30Z', '#fedd00') + K(45, 30, 13.5, '#012169') + L('M32.2 26.5Q46 23.5 57.6 34.6', '#fff', 3) + [[38, 34], [43, 38], [48, 35], [50, 40], [40, 30]].map(([x, y]) => K(x, y, .9, '#fff')).join('')],
  EC: ['Ecuador', HP('#ffdd00', 30, '#034ea2', 15, '#ed1c24', 15) + E(45, 32, 16, 22, '#8fc7e8', '#b8860b', 2) + F('M38 35L44 25L51 35Z', '#fff') + F('M37.5 34H52.5Q52 39 45 42Q38 39 37.5 34Z', '#4d8f3a') + F('M28 15Q38 13 45 19Q52 13 62 15Q55 21 45 23Q35 21 28 15Z', '#3b2a1a')],
  VE: ['Venezuela', H('#ffcc00', '#00247d', '#cf142b') + SS('#fff', 2.9, ...[-70, -50, -30, -10, 10, 30, 50, 70].map(g => polar(45, 42, 17, g)))],
  BO: ['Bolivia', H('#d52b1e', '#f9e300', '#007934') + F('M33 22Q36 30 45 21Q54 30 57 22Q58 34 49 37H41Q32 34 33 22Z', '#3b2a1a') + O(45, 30.5, 8, 9, '#c0392b') + O(45, 30.5, 6, 7, '#8fc7e8') + F('M40 34L45 26L50 34Q45 39 40 34Z', '#6b4a2b')],
  PY: ['Paraguay', H('#d52b1e', '#fff', '#0038a8') + LAUREL(45, 30, 7.5, '#2e8b3d', 2) + S(45, 30, 4.6, '#f2b200')],
  UY: ['Uruguay', rayado(9, '#fff', '#0038a8') + R(0, 0, 33.4, 33.4, '#fff') + SOL(16.7, 16.7, 6.8, '#fcd116') + A(16.7, 16.7, 6.8, '#7b3f00', .9)],
  CL: ['Chile', H('#fff', '#d52b1e') + R(0, 0, 30, 30, '#0039a6') + S(15, 15, 8.5, '#fff')],
  MX: ['México', V('#006847', '#fff', '#ce1126') + LAUREL(45, 31, 10, '#2e8b3d', 2) + en(45, 28, .66, PAJARO('#7a4a1d')), 'Méjico'],
  CU: ['Cuba', rayado(5, '#002a8f', '#fff') + TR('#cf142b', 50) + S(17, 30, 10, '#fff')],
  DO: ['República Dominicana', T('#fff') + R(0, 0, 38, 23, '#002d62') + R(52, 37, 38, 23, '#002d62') + R(52, 0, 38, 23, '#ce1126') + R(0, 37, 38, 23, '#ce1126') + LAUREL(45, 30, 6.5, '#2e8b3d', 1.8) + E(45, 30, 7, 8, '#002d62', '#ce1126', 1.2), 'Dominicana|Santo Domingo'],
  GB: ['Reino Unido', UK, 'Gran Bretaña'],
  UA: ['Ucrania', H('#0057b7', '#ffd700')],
  SN: ['Senegal', V('#00853f', '#fdef42', '#e31b23') + S(45, 30, 11, '#00853f')],
  NG: ['Nigeria', V('#008751', '#fff', '#008751')],
  // Europa
  'GB-ENG': ['Inglaterra', T('#fff') + R(38, 0, 14, 60, '#ce1124') + R(0, 23, 90, 14, '#ce1124')],
  'GB-SCT': ['Escocia', T('#005eb8') + X('#fff', 10)],
  'GB-WLS': ['Gales', H('#fff', '#00b140') + F('M20 24L28 17L27 12L36 15L37 21L42 22L45 8L52 16L60 9L61 19L70 18L64 28L71 33Q79 36 78 27L74 27L80 20L84 27H81Q83 42 70 40L66 38L71 48H63L58 39L46 37L44 48H36L39 36L34 30L26 38L20 36L28 28L27 24Z', '#c8102e')],
  'GB-NIR': ['Irlanda del Norte', T('#fff') + R(38, 0, 14, 60, '#ce1124') + R(0, 23, 90, 14, '#ce1124') + S(45, 30, 13, '#fff', 6, .577) + F('M41 28H43V25H47V28H49V36H41Z', '#ce1124')],
  IE: ['Irlanda', V('#169b62', '#fff', '#ff883e')],
  NL: ['Países Bajos', H('#ae1c28', '#fff', '#21468b'), 'Holanda'],
  BE: ['Bélgica', V('#111', '#fdda24', '#ef3340')],
  LU: ['Luxemburgo', H('#ed2939', '#fff', '#00a1de')],
  CH: ['Suiza', T('#da291c') + R(39, 12, 12, 36, '#fff') + R(27, 24, 36, 12, '#fff')],
  AT: ['Austria', H('#ed2939', '#fff', '#ed2939')],
  LI: ['Liechtenstein', H('#002b7f', '#ce1126') + F('M14 23L13 13L18 16L22 10L26 16L31 13L30 23Z', '#ffd83d')],
  MC: ['Mónaco', H('#ce1126', '#fff')],
  AD: ['Andorra', V('#10069f', '#fedd00', '#d50032') + E(45, 30, 17, 22, '#d50032', '#a5671f', 1.6) + R(45, 19.8, 7.7, 10, '#fedd00') + R(37.3, 30, 7.7, 6, '#fedd00')],
  SM: ['San Marino', H('#fff', '#5eb6e4') + LAUREL(45, 31, 12, '#2e8b3d', 2) + E(45, 31, 13, 15, '#5eb6e4', '#e0a92e', 2) + F('M38 22L40 15L45 18L50 15L52 22Z', '#e0a92e')],
  VA: ['Vaticano', V('#ffe000', '#fff') + L('M58 42L76 24', '#e0a92e', 3.2) + L('M76 42L58 24', '#a0a0a0', 3.2) + F('M61 26Q62 14 67 12Q72 14 73 26Z', '#e0a92e'), 'Ciudad del Vaticano'],
  MT: ['Malta', V('#fff', '#cf142b') + F('M10 8H14V12H18V16H14V20H10V16H6V12H10Z', '#9aa0a6')],
  PL: ['Polonia', H('#fff', '#dc143c')],
  CZ: ['República Checa', H('#fff', '#d7141a') + TR('#11457e'), 'Chequia'],
  SK: ['Eslovaquia', H('#fff', '#0b4ea2', '#ee1c25') + E(30, 30, 24, 32, '#ee1c25', '#fff', 2.4) + R(28.2, 17, 3.6, 18, '#fff') + R(24, 20, 12, 3, '#fff') + R(22, 26, 16, 3, '#fff') + F('M20 37Q25 32 30 35Q35 32 40 37Q37 42 30 45Q23 42 20 37Z', '#0b4ea2')],
  HU: ['Hungría', H('#ce2939', '#fff', '#477050')],
  BG: ['Bulgaria', H('#fff', '#00966e', '#d62612')],
  MD: ['Moldavia', V('#0046ae', '#ffd200', '#cc092f') + en(45, 29, 1, PAJARO('#8a5a22')) + E(45, 31, 9, 11, '#cc092f', '#0046ae', 1), 'Moldova'],
  RU: ['Rusia', H('#fff', '#0039a6', '#d52b1e')],
  BY: ['Bielorrusia', HP('#ce1720', 40, '#007c30', 20) + R(0, 0, 11, 60, '#fff') + [5, 15, 25, 35, 45, 55].map(y => F(`M5.5 ${y - 5}L10 ${y}L5.5 ${y + 5}L1 ${y}Z`, '#ce1720')).join('')],
  LT: ['Lituania', H('#fdb913', '#006a44', '#c1272d')],
  LV: ['Letonia', HP('#9e3039', 24, '#fff', 12, '#9e3039', 24)],
  EE: ['Estonia', H('#0072ce', '#111', '#fff')],
  FI: ['Finlandia', N('#fff', '#002f6c')],
  SE: ['Suecia', N('#006aa7', '#fecc00', 12)],
  NO: ['Noruega', N('#ba0c2f', '#fff', 15, '#00205b', 7.5)],
  DK: ['Dinamarca', N('#c8102e', '#fff', 9)],
  IS: ['Islandia', N('#02529c', '#fff', 14, '#dc1e35', 7)],
  HR: ['Croacia', H('#f00', '#fff', '#171796') + E(45, 31, 24, 27, '#fff', '#c00', 1.4) + [0, 1, 2, 3].map(f => [0, 1, 2, 3, 4].map(c => (f + c) % 2 ? '' : R(r1(33 + c * 4.8), r1(17.5 + f * 5), 4.8, 5, '#f00')).join('')).join('') + F('M33 17L35 10L40 13L45 9L50 13L55 10L57 17Z', '#0093dd')],
  RS: ['Serbia', H('#c6363c', '#0c4076', '#fff') + F('M25 13L27 7L32 10L37 7L39 13Z', '#edb92e') + en(32, 30, 1, AGUILA2('#fff')) + E(32, 31, 9, 11, '#c6363c')],
  SI: ['Eslovenia', H('#fff', '#005da4', '#ed1c24') + E(24, 20, 15, 19, '#005da4', '#ed1c24', 1.4) + F('M17.5 24L21 18L22.5 20L24 15L25.5 20L27 18L30.5 24Q29 27 24 28.5Q19 27 17.5 24Z', '#fff')],
  BA: ['Bosnia y Herzegovina', T('#002395') + F('M30 0H78V60Z', '#fecb00') + SS('#fff', 4, [23, 2], [31, 12], [39, 22], [47, 32], [55, 42], [63, 52])],
  ME: ['Montenegro', T('#d3ae3b') + R(4, 4, 82, 52, '#c40308') + en(45, 30, 1.25, AGUILA2('#d3ae3b')) + E(45, 31, 9, 11, '#1d5e91')],
  MK: ['Macedonia del Norte', T('#d20000') + F('M0 0H14L45 30ZM90 0H76L45 30ZM0 60H14L45 30ZM90 60H76L45 30ZM39 0H51L45 30ZM39 60H51L45 30ZM0 24V36L45 30ZM90 24V36L45 30Z', '#ffe600') + K(45, 30, 10.5, '#d20000') + K(45, 30, 8.5, '#ffe600')],
  AL: ['Albania', T('#e41e20') + en(45, 30, 1.6, AGUILA2('#111'))],
  XK: ['Kosovo', T('#244aa5') + F('M45 18L53 27L58 31L52 38L46 48L40 41L33 37L37 28Z', '#d0a650') + SS('#fff', 3.2, [27, 16], [34, 12.5], [41, 10.5], [49, 10.5], [56, 12.5], [63, 16])],
  GR: ['Grecia', rayado(9, '#0d5eaf', '#fff') + R(0, 0, 33.4, 33.4, '#0d5eaf') + R(13.4, 0, 6.6, 33.4, '#fff') + R(0, 13.4, 33.4, 6.6, '#fff')],
  CY: ['Chipre', T('#fff') + F('M28 27L38 26Q44 18 50 20Q58 20 66 12Q62 22 59 27Q54 34 45 35Q34 36 28 27Z', '#d57800') + L('M31 41Q38 48 45 48Q52 48 59 41', '#4e5b31', 3)],
  TR: ['Turquía', T('#e30a17') + M(34, 30, 15, '#fff', '#e30a17', 3.8) + S(54, 30, 7.5, '#fff', 5, .382, -18)],
  GE: ['Georgia', T('#fff') + R(39, 0, 12, 60, '#f00') + R(0, 24, 90, 12, '#f00') + [[19.5, 12], [70.5, 12], [19.5, 48], [70.5, 48]].map(([x, y]) => R(x - 1.8, y - 6, 3.6, 12, '#f00') + R(x - 6, y - 1.8, 12, 3.6, '#f00')).join('')],
  AM: ['Armenia', H('#d90012', '#0033a0', '#f2a800')],
  AZ: ['Azerbaiyán', H('#00b5e2', '#ef3340', '#509e2f') + M(42, 30, 8.5, '#fff', '#ef3340', 2.6) + S(52.5, 30, 5, '#fff', 8, .55)],
  // América
  US: ['Estados Unidos', rayado(13, '#b22234', '#fff') + R(0, 0, 39, 32.4, '#3c3b6e') + [5, 12.4, 19.8, 27.2].map(y => [5, 12.2, 19.4, 26.6, 33.8].map(x => S(x, y, 2.8, '#fff')).join('')).join(''), 'EEUU|EE UU|USA|Estados Unidos de América'],
  CA: ['Canadá', T('#fff') + R(0, 0, 22.5, 60, '#d80621') + R(67.5, 0, 22.5, 60, '#d80621') + en(45, 30, 1.75, HOJA('#d80621'))],
  PR: ['Puerto Rico', rayado(5, '#ed0000', '#fff') + TR('#0050f0', 50) + S(17, 30, 10, '#fff')],
  HN: ['Honduras', H('#18c3df', '#fff', '#18c3df') + SS('#18c3df', 4, [45, 30], [34, 25], [56, 25], [34, 35], [56, 35])],
  NI: ['Nicaragua', H('#0067c6', '#fff', '#0067c6') + F('M45 21.5L53 35.5H37Z', '#f2c94c') + F('M45 25L50 34H40Z', '#58b5e1') + F('M40 34L45 30L50 34Z', '#2e8b3d')],
  SV: ['El Salvador', H('#0f47af', '#fff', '#0f47af') + LAUREL(45, 30, 8, '#2e8b3d', 2) + F('M45 23.5L51 34.5H39Z', '#f2c94c') + F('M45 27L48.5 33.5H41.5Z', '#0f47af'), 'Salvador'],
  GT: ['Guatemala', V('#4997d0', '#fff', '#4997d0') + LAUREL(45, 31, 9, '#4a8f3c', 2.2) + R(39, 26, 12, 10, '#f3e3b3') + F('M44 18Q50 19 48 25L50 38L46 29Z', '#1f8a4c') + K(46, 24, 1.8, '#c0392b')],
  CR: ['Costa Rica', HP('#002b7f', 10, '#fff', 10, '#ce1126', 20, '#fff', 10, '#002b7f', 10)],
  PA: ['Panamá', T('#fff') + R(45, 0, 45, 30, '#da121a') + R(0, 30, 45, 30, '#072357') + S(22.5, 15, 8.5, '#072357') + S(67.5, 45, 8.5, '#da121a')],
  BZ: ['Belice', HP('#ce1126', 6, '#003f87', 48, '#ce1126', 6) + K(45, 30, 18, '#fff') + A(45, 30, 15.5, '#3f8f3a', 2.4) + F('M45 18Q54 19 52 26H47V34H43V26H38Q36 19 45 18Z', '#2e7d32') + F('M37 34H53L45 42Z', '#ce1126')],
  JM: ['Jamaica', T('#111') + F('M0 0H90L45 30ZM0 60H90L45 30Z', '#009b3a') + X('#fed100', 10)],
  HT: ['Haití', H('#00209f', '#d21034') + R(31, 19, 28, 22, '#fff') + R(31, 36, 28, 5, '#4a8f3c') + F('M45 21Q53 22 51 28H46.2V37H43.8V28H39Q37 22 45 21Z', '#2e7d32')],
  TT: ['Trinidad y Tobago', T('#da1a35') + F('M0 0H27L90 60H63Z', '#fff') + F('M4.5 0H22.5L85.5 60H67.5Z', '#111')],
  BS: ['Bahamas', H('#00778b', '#ffc72c', '#00778b') + TR('#111')],
  BB: ['Barbados', V('#00267f', '#ffc726', '#00267f') + L('M45 16V45M36 21Q37 35 45 35Q53 35 54 21', '#111', 3) + F('M45 12L49 20H41ZM33 18L40 19L36 25ZM57 18L50 19L54 25Z', '#111')],
  GY: ['Guyana', T('#009e49') + TR('#fff', 90) + F('M0 3L82 30L0 57Z', '#fcd116') + TR('#111', 47) + F('M0 4L39 30L0 56Z', '#ce1126')],
  SR: ['Surinam', HP('#377e3f', 12, '#fff', 6, '#b40a2d', 24, '#fff', 6, '#377e3f', 12) + S(45, 30, 10.5, '#ecc81d')],
  AG: ['Antigua y Barbuda', T('#ce1126') + F('M0 0H90L45 60Z', '#111') + SOL(45, 24, 8, '#fcd116') + F('M18 24H72L60 40H30Z', '#0072c6') + F('M30 40H60L45 60Z', '#fff')],
  DM: ['Dominica', T('#006b3f') + R(0, 22.5, 90, 5, '#fcd116') + R(0, 27.5, 90, 5, '#111') + R(0, 32.5, 90, 5, '#fff') + R(37.5, 0, 5, 60, '#fcd116') + R(42.5, 0, 5, 60, '#111') + R(47.5, 0, 5, 60, '#fff') + K(45, 30, 14, '#d41c30') + CORRO(45, 30, 11, 10, 2, '#7be07b') + en(45, 30, .6, PAJARO('#2e7d32'))],
  GD: ['Grenada', T('#ce1126') + F('M8 8H82L45 30ZM8 52H82L45 30Z', '#fcd116') + F('M8 8V52L45 30ZM82 8V52L45 30Z', '#007a5e') + K(45, 30, 8, '#ce1126') + S(45, 30, 7, '#fcd116') + SS('#fcd116', 3.2, [20, 4.2], [45, 4.2], [70, 4.2], [20, 56], [45, 56], [70, 56])],
  KN: ['San Cristóbal y Nieves', T('#009e49') + F('M90 0V60H0Z', '#ce1126') + F('M0 60V42L63 0H90V18L27 60Z', '#fcd116') + F('M0 60V47L70 0H90V13L20 60Z', '#111') + S(30, 40, 7, '#fff', 5, .382, -20) + S(61, 20, 7, '#fff', 5, .382, -20)],
  LC: ['Santa Lucía', T('#66ccff') + F('M45 7L62 51H28Z', '#fff') + F('M45 13L59 51H31Z', '#111') + F('M45 30L62 51H28Z', '#fcd116')],
  VC: ['San Vicente y las Granadinas', T('#fcd116') + R(0, 0, 22.5, 60, '#0072c6') + R(67.5, 0, 22.5, 60, '#009e60') + F('M37 17L43 27L37 37L31 27ZM53 17L59 27L53 37L47 27ZM45 31L51 41L45 51L39 41Z', '#009e60')],
  // África
  DZ: ['Argelia', V('#006233', '#fff') + A(43, 30, 11.5, '#d21034', 0) + F('M52.5 21.2A13 13 0 1 0 52.5 38.8A10.4 10.4 0 1 1 52.5 21.2Z', '#d21034') + S(52, 30, 6.8, '#d21034', 5, .382, -18)],
  TN: ['Túnez', T('#e70013') + K(45, 30, 16, '#fff') + M(45, 30, 11.5, '#e70013', '#fff', 3.4) + S(50, 30, 6.4, '#e70013', 5, .382, -18)],
  LY: ['Libia', HP('#e70013', 15, '#111', 30, '#239e46', 15) + M(42, 30, 8.5, '#fff', '#111', 2.6) + S(52, 30, 4.8, '#fff', 5, .382, -18)],
  EG: ['Egipto', H('#ce1126', '#fff', '#111') + en(45, 29, .78, PAJARO('#c09300'))],
  EH: ['Sáhara Occidental', H('#111', '#fff', '#007a3d') + TR('#c4111b', 30) + M(52, 30, 8, '#c4111b', '#fff', 2.6) + S(59, 30, 5, '#c4111b', 5, .382, -18), 'Sahara'],
  MR: ['Mauritania', HP('#d01c1f', 10, '#00a95c', 40, '#d01c1f', 10) + F('M24 23Q45 56 66 23Q62 47 45 47Q28 47 24 23Z', '#ffd700') + S(45, 24, 7, '#ffd700')],
  GM: ['Gambia', HP('#ce1126', 20, '#fff', 3.5, '#0c1c8c', 13, '#fff', 3.5, '#3a7728', 20)],
  GN: ['Guinea', V('#ce1126', '#fcd116', '#009460'), 'Guinea Conakry'],
  GW: ['Guinea-Bisáu', R(30, 0, 60, 30, '#fcd116') + R(30, 30, 60, 30, '#009e49') + R(0, 0, 30, 60, '#ce1126') + S(15, 30, 9.5, '#111')],
  GQ: ['Guinea Ecuatorial', H('#3e9a00', '#fff', '#e32118') + TR('#0073ce', 22) + E(45, 30, 13, 15, '#e9eef2', '#8a8d90', 1.2) + F('M45 24Q51 25 49.5 29H46V35H44V29H40.5Q39 25 45 24Z', '#2e7d32')],
  ML: ['Mali', V('#14b53a', '#fcd116', '#ce1126')],
  CI: ['Costa de Marfil', V('#f77f00', '#fff', '#009e60')],
  GH: ['Ghana', H('#ce1126', '#fcd116', '#006b3f') + S(45, 30, 10, '#111')],
  CM: ['Camerún', V('#007a5e', '#ce1126', '#fcd116') + S(45, 30, 9.5, '#fcd116')],
  GA: ['Gabón', H('#009e60', '#fcd116', '#3a75c4')],
  CG: ['República del Congo', T('#fbde4a') + F('M0 0H60L0 60Z', '#009543') + F('M90 0V60H30Z', '#dc241f'), 'Congo|Congo Brazzaville'],
  CD: ['República Democrática del Congo', T('#007fff') + F('M0 60V42L66 0H90V18L24 60Z', '#f7d618') + F('M0 60V47L73 0H90V13L17 60Z', '#ce1021') + S(16, 15, 11, '#f7d618'), 'Congo Kinshasa|RD Congo|RDC'],
  BF: ['Burkina Faso', H('#ef2b2d', '#009e49') + S(45, 30, 10.5, '#fcd116')],
  BJ: ['Benín', R(36, 0, 54, 30, '#fcd116') + R(36, 30, 54, 30, '#e8112d') + R(0, 0, 36, 60, '#008751')],
  TG: ['Togo', rayado(5, '#006a4e', '#ffce00') + R(0, 0, 36, 36, '#d21034') + S(18, 19, 12, '#fff')],
  NE: ['Níger', H('#e05206', '#fff', '#0db02b') + K(45, 30, 8, '#e05206')],
  SL: ['Sierra Leona', H('#1eb53a', '#fff', '#0072c6')],
  LR: ['Liberia', rayado(11, '#bf0a30', '#fff') + R(0, 0, 27.3, 27.3, '#002868') + S(13.6, 14.4, 10, '#fff')],
  CV: ['Cabo Verde', HP('#003893', 30, '#fff', 5, '#cf2027', 5, '#fff', 5, '#003893', 15) + CORRO(34, 37.5, 14, 10, 3, '#f7d116')],
  TD: ['Chad', V('#002664', '#fecb00', '#c60c30')],
  CF: ['República Centroafricana', H('#003082', '#fff', '#289728', '#ffce00') + R(38, 0, 14, 60, '#d21034') + S(15, 7.5, 6.5, '#ffce00'), 'Centroáfrica'],
  SD: ['Sudán', H('#d21034', '#fff', '#111') + TR('#007229', 30)],
  SS: ['Sudán del Sur', HP('#111', 17, '#fff', 3, '#da121a', 20, '#fff', 3, '#078930', 17) + TR('#0f47af', 45) + S(15, 30, 10, '#fcdd09', 5, .382, 18)],
  ET: ['Etiopía', H('#078930', '#fcdd09', '#da121a') + K(45, 30, 15, '#0f47af') + S(45, 30, 11.5, '#fcdd09') + S(45, 30, 6, '#0f47af')],
  ER: ['Eritrea', H('#12ad2b', '#4189dd') + TR('#ea0437', 90) + A(26, 30, 10, '#ffc726', 2.4) + R(25, 21, 2, 19, '#ffc726')],
  DJ: ['Yibuti', H('#6ab2e7', '#12ad2b') + TR('#fff', 52) + S(18, 30, 9, '#d7141a')],
  SO: ['Somalia', T('#4189dd') + S(45, 31, 15, '#fff')],
  KE: ['Kenia', HP('#111', 17, '#fff', 3, '#b00', 20, '#fff', 3, '#060', 17) + L('M31 8L59 52M59 8L31 52', '#fff', 2.4) + O(45, 30, 9.5, 18, '#b00') + F('M35.5 30Q35.5 20 38.5 17Q42 30 38.5 43Q35.5 40 35.5 30ZM54.5 30Q54.5 20 51.5 17Q48 30 51.5 43Q54.5 40 54.5 30Z', '#111') + O(45, 30, 2.2, 5, '#fff') + R(44, 14, 2, 8, '#fff') + R(44, 38, 2, 8, '#fff')],
  UG: ['Uganda', H('#111', '#fcdc04', '#d90000', '#111', '#fcdc04', '#d90000') + K(45, 30, 11, '#fff') + en(45, 30, .65, PAJARO('#555')) + K(45.5, 23.5, 1.8, '#d90000')],
  TZ: ['Tanzania', T('#1eb53a') + F('M90 0V60H0Z', '#00a3dd') + F('M0 60V38L57 0H90V22L33 60Z', '#fcd116') + F('M0 60V44L66 0H90V16L24 60Z', '#111')],
  RW: ['Ruanda', HP('#00a1de', 30, '#fad201', 15, '#20603d', 15) + SOL(72, 15, 5.5, '#e5be01')],
  BI: ['Burundi', F('M0 0H90L45 30ZM0 60H90L45 30Z', '#ce1126') + F('M0 0V60L45 30ZM90 0V60L45 30Z', '#1eb53a') + X('#fff', 10) + K(45, 30, 15, '#fff') + [[45, 22], [38, 34], [52, 34]].map(([x, y]) => S(x, y, 5, '#ce1126', 6, .577)).join('')],
  AO: ['Angola', H('#cc092f', '#111') + L('M43 17A14 14 0 1 1 36 40', '#ffcb00', 4) + S(42, 26, 6, '#ffcb00') + L('M34 34L54 46', '#ffcb00', 4)],
  ZM: ['Zambia', T('#198a00') + R(60, 24, 10, 36, '#de2010') + R(70, 24, 10, 36, '#111') + R(80, 24, 10, 36, '#ef7d00') + en(75, 13, .85, F('M0-5Q3-3 2 0Q10-6 17-5Q10 5 3 6H-3Q-10 5-17-5Q-10-6-2 0Q-3-3 0-5Z', '#ef7d00'))],
  ZW: ['Zimbabue', H('#006400', '#ffd200', '#d40000', '#111', '#d40000', '#ffd200', '#006400') + F('M0 0L46 30L0 60Z', '#111') + TR('#fff', 42) + S(14, 30, 11, '#d40000') + en(14, 30, .5, PAJARO('#ffd200')), 'Zimbabwe'],
  BW: ['Botsuana', HP('#75aadb', 22.5, '#fff', 2.5, '#111', 10, '#fff', 2.5, '#75aadb', 22.5), 'Botswana'],
  NA: ['Namibia', F('M0 0H90L0 60Z', '#003580') + F('M90 0V60H0Z', '#009543') + F('M0 60V38L57 0H90V22L33 60Z', '#fff') + F('M0 60V44L66 0H90V16L24 60Z', '#d21034') + SOL(18, 16, 6, '#ffce00', 12)],
  ZA: ['Sudáfrica', H('#e03c31', '#001489') + F('M0 0H18L48 20H90V40H48L18 60H0Z', '#fff') + F('M0 0H11L45 24H90V36H45L11 60H0Z', '#007749') + F('M0 8L33 30L0 52Z', '#ffb81c') + F('M0 14L24 30L0 46Z', '#111')],
  LS: ['Lesoto', HP('#00209f', 18, '#fff', 24, '#009543', 18) + F('M45 18L47 23Q53 30 54 37H36Q37 30 43 23Z', '#111')],
  SZ: ['Esuatini', HP('#3e5eb9', 9, '#ffd900', 4, '#b10c0c', 34, '#ffd900', 4, '#3e5eb9', 9) + L('M16 22H74M16 38H74', '#ffd900', 1.6) + O(45, 30, 19, 9.5, '#fff') + F('M45 20.5A19 9.5 0 0 0 45 39.5Z', '#111'), 'Suazilandia'],
  MZ: ['Mozambique', HP('#007168', 18, '#fff', 3, '#111', 18, '#fff', 3, '#fce100', 18) + TR('#d21034', 42) + S(15, 30, 11, '#fce100') + L('M9 35L22 26M10 26L20 35', '#111', 1.8)],
  MW: ['Malaui', H('#111', '#ce1126', '#339e35') + S(45, 19, 15, '#ce1126', 18, .6) + R(0, 20, 90, 20, '#ce1126'), 'Malawi'],
  MG: ['Madagascar', R(30, 0, 60, 30, '#fc3d32') + R(30, 30, 60, 30, '#007e3a') + R(0, 0, 30, 60, '#fff')],
  KM: ['Comoras', H('#ffc61e', '#fff', '#ce1126', '#3a75c4') + TR('#3d8e33', 45) + M(14, 30, 10, '#fff', '#3d8e33', 4) + SS('#fff', 2.2, [19, 22.5], [19, 27.5], [19, 32.5], [19, 37.5])],
  SC: ['Seychelles', F('M0 60V0H30Z', '#003f87') + F('M0 60L30 0H60Z', '#fcd856') + F('M0 60L60 0H90V20Z', '#d62828') + F('M0 60L90 20V40Z', '#fff') + F('M0 60L90 40V60Z', '#007a3d')],
  MU: ['Mauricio', H('#ea2839', '#1a206d', '#ffd500', '#00a551')],
  ST: ['Santo Tomé y Príncipe', HP('#12ad2b', 17, '#ffce00', 26, '#12ad2b', 17) + TR('#d21034', 24) + S(45, 30, 8, '#111') + S(70, 30, 8, '#111')],
  // Asia
  CN: ['China', T('#de2910') + S(15, 15, 9.5, '#ffde00') + SS('#ffde00', 3.4, [30, 6], [36, 12], [36, 21], [30, 27])],
  JP: ['Japón', T('#fff') + K(45, 30, 18, '#bc002d')],
  KR: ['Corea del Sur', T('#fff') + en(45, 30, 1, K(0, 0, 14, '#cd2e3a') + F('M-14 0A7 7 0 0 0 0 0A7 7 0 0 1 14 0A14 14 0 0 1-14 0Z', '#0047a0'), 33) + TRIGRAMA(18, 13, -56, [1, 1, 1]) + TRIGRAMA(72, 47, -56, [0, 0, 0]) + TRIGRAMA(72, 13, 56, [0, 1, 0]) + TRIGRAMA(18, 47, 56, [1, 0, 1]), 'Corea'],
  KP: ['Corea del Norte', HP('#024fa2', 10, '#fff', 2.5, '#ed1c27', 35, '#fff', 2.5, '#024fa2', 10) + K(31, 30, 13, '#fff') + S(31, 30, 12.5, '#ed1c27')],
  IN: ['India', H('#ff9933', '#fff', '#138808') + A(45, 30, 8, '#000080', 1.6) + K(45, 30, 1.8, '#000080') + S(45, 30, 8, '#000080', 12, .12)],
  PK: ['Pakistán', T('#01411c') + R(0, 0, 22.5, 60, '#fff') + M(56, 30, 15, '#fff', '#01411c', 4, -3.6, .86) + S(64, 20.5, 6, '#fff', 5, .382, 45)],
  BD: ['Bangladés', T('#006a4e') + K(41, 30, 18, '#f42a41'), 'Bangladesh'],
  LK: ['Sri Lanka', T('#ffbe29') + R(4, 4, 11, 52, '#00534e') + R(15, 4, 11, 52, '#eb7400') + R(30, 4, 56, 52, '#8d153a') + F('M42 46V36L40 24L47 19L52 21L54 27L70 28L74 20Q80 16 79 23L75 24L75 34L73 46H67L66 37H55L53 46H48L48 36ZM42 25L37 15L39 14L45 24Z', '#ffbe29') + SS('#ffbe29', 3, [34.5, 9], [81.5, 9], [34.5, 51], [81.5, 51])],
  NP: ['Nepal', T('#fff') + `<path d="M23 3L62 30H38L62 56H23Z" fill="#dc143c" stroke="#003893" stroke-width="3.6"/>` + F('M28 17Q35 27 42 17Q41 25 35 25Q29 25 28 17Z', '#fff') + S(35, 19, 3.6, '#fff', 8, .55) + S(35, 42, 7, '#fff', 12, .55)],
  BT: ['Bután', F('M0 0H90L0 60Z', '#ffcd00') + F('M90 0V60H0Z', '#ff671f') + L('M14 50Q20 36 32 42Q44 46 42 34Q40 24 54 28Q66 30 64 20Q64 12 76 11', '#fff', 6) + L('M22 40L18 34M38 45L42 51M41 30L34 26M56 28L58 36M65 18L58 13', '#fff', 2.6)],
  MV: ['Maldivas', T('#d21034') + R(15, 12, 60, 36, '#007e3a') + M(43, 30, 12, '#fff', '#007e3a', 5, 0, .86)],
  AF: ['Afganistán', V('#111', '#d32011', '#007a36') + A(45, 30, 9.5, '#fff', 1.8) + F('M39 34V28Q40 24 45 23Q50 24 51 28V34Z', '#fff')],
  IR: ['Irán', H('#239f40', '#fff', '#da0000') + L('M40 25Q34 31 41 35.5M50 25Q56 31 49 35.5M45 24V37', '#da0000', 2.2)],
  IQ: ['Irak', H('#ce1126', '#fff', '#111') + F('M28 34V31H33V26H35V34ZM38 34V25H40V34ZM42 34V31H48V28H44V26H50V34ZM53 34V25H55V34ZM57 34V30H62V34Z', '#007a3d'), 'Iraq'],
  SY: ['Siria', H('#007a3d', '#fff', '#111') + SS('#ce1126', 6.5, [23, 30.6], [45, 30.6], [67, 30.6])],
  LB: ['Líbano', HP('#ed1c24', 15, '#fff', 30, '#ed1c24', 15) + F('M45 15L51 22H48L55 28H50L58 35H50L56 40H47V44H43V40H34L40 35H32L40 28H35L42 22H39Z', '#00a651')],
  IL: ['Israel', T('#fff') + R(0, 6, 90, 9, '#0038b8') + R(0, 45, 90, 9, '#0038b8') + L('M45 19L54.5 35.5H35.5ZM45 41L35.5 24.5H54.5Z', '#0038b8', 2.2)],
  PS: ['Palestina', H('#111', '#fff', '#009736') + TR('#ee2a35', 30)],
  JO: ['Jordania', H('#111', '#fff', '#007a3d') + TR('#ce1126', 45) + S(15, 30, 6, '#fff', 7, .5)],
  SA: ['Arabia Saudí', T('#006c35') + L('M22 43H66M62 40V46', '#fff', 2.6) + F('M20 33V24H23V30H27V20H30V33ZM33 33V22H36V33ZM39 33V28H44V24H41V21H47V33ZM50 33V19H53V30H57V22H60V33ZM63 33V24H70V27H66V33Z', '#fff'), 'Arabia Saudita'],
  YE: ['Yemen', H('#ce1126', '#fff', '#111')],
  OM: ['Omán', H('#fff', '#db161b', '#008000') + R(0, 0, 26, 60, '#db161b') + L('M7 7L19 19M19 7L7 19', '#fff', 2.6) + F('M11 6H15V18L13 21L11 18Z', '#fff')],
  AE: ['Emiratos Árabes Unidos', H('#00732f', '#fff', '#111') + R(0, 0, 23, 60, '#f00'), 'EAU|Emiratos'],
  QA: ['Catar', T('#8a1538') + F('M0 0H25' + Array.from({ length: 9 }, (_, i) => `L35 ${r1((i + .5) * 60 / 9)}L25 ${r1((i + 1) * 60 / 9)}`).join('') + 'H0Z', '#fff'), 'Qatar'],
  BH: ['Baréin', T('#da291c') + F('M0 0H24' + Array.from({ length: 5 }, (_, i) => `L40 ${i * 12 + 6}L24 ${i * 12 + 12}`).join('') + 'H0Z', '#fff'), 'Bahrein'],
  KW: ['Kuwait', H('#007a3d', '#fff', '#ce1126') + F('M0 0L23 20V40L0 60Z', '#111')],
  KZ: ['Kazajistán', T('#00afca') + SOL(47, 24, 8, '#fec50c', 20) + F('M27 33Q37 36 47 41Q57 36 67 33Q62 44 47 47Q32 44 27 33Z', '#fec50c') + [6, 18, 30, 42, 54].map(y => F(`M6 ${y - 5}L10 ${y}L6 ${y + 5}L2 ${y}Z`, '#fec50c')).join('')],
  KG: ['Kirguistán', T('#e8112d') + SOL(45, 30, 11, '#ffef00', 24) + A(45, 30, 7, '#e8112d', 1.8) + L('M39 26L51 34M51 26L39 34', '#e8112d', 1.6)],
  UZ: ['Uzbekistán', HP('#0099b5', 19, '#ce1126', 2, '#fff', 18, '#ce1126', 2, '#1eb53a', 19) + M(13, 9.5, 6.5, '#fff', '#0099b5', 2.4) + SS('#fff', 2, [34, 4], [40, 4], [46, 4], [28, 9.5], [34, 9.5], [40, 9.5], [46, 9.5], [22, 15], [28, 15], [34, 15], [40, 15], [46, 15])],
  TJ: ['Tayikistán', HP('#c00', 17, '#fff', 26, '#060', 17) + F('M37 39L38 32L41 35L45 29L49 35L52 32L53 39Z', '#f8c300') + SS('#f8c300', 2, ...[-75, -50, -25, 0, 25, 50, 75].map(g => polar(45, 35, 12, g)))],
  TM: ['Turkmenistán', T('#00843d') + R(12, 0, 16, 60, '#d22630') + [8, 19, 30, 41, 52].map(y => F(`M20 ${y - 4.5}L26 ${y}L20 ${y + 4.5}L14 ${y}Z`, '#fff') + F(`M20 ${r1(y - 2.2)}L23 ${y}L20 ${r1(y + 2.2)}L17 ${y}Z`, '#ff8200')).join('') + M(48, 18, 9, '#fff', '#00843d', -3, -2) + SS('#fff', 2.4, [37, 9], [42, 14], [37, 18], [44, 8], [36, 13.5])],
  MN: ['Mongolia', V('#da2032', '#0066b3', '#da2032') + F('M8 32H12V50H8ZM19 32H23V50H19ZM13 33H18V35H13ZM13 47H18V49H13ZM15.5 12L18 18H13Z', '#ffd900') + K(15.5, 41, 4, '#ffd900') + K(15.5, 22, 3, '#ffd900') + F('M10 24Q15.5 33 21 24Q20 30 15.5 30Q11 30 10 24Z', '#ffd900')],
  TH: ['Tailandia', HP('#a51931', 10, '#f4f5f8', 10, '#2d2a4a', 20, '#f4f5f8', 10, '#a51931', 10)],
  VN: ['Vietnam', T('#da251d') + S(45, 31, 18, '#ff0')],
  LA: ['Laos', HP('#ce1126', 15, '#002868', 30, '#ce1126', 15) + K(45, 30, 12, '#fff')],
  KH: ['Camboya', HP('#032ea1', 15, '#e00025', 30, '#032ea1', 15) + F('M28 42V38H31V33H34V30L36 25L38 30V33H41V27L45 18L49 27V33H52V30L54 25L56 30V33H59V38H62V42Z', '#fff')],
  MM: ['Birmania', H('#fecb00', '#34b233', '#ea2839') + S(45, 32, 20, '#fff'), 'Myanmar'],
  MY: ['Malasia', rayado(14, '#cc0001', '#fff') + R(0, 0, 45, 34.3, '#010066') + M(18, 17, 11.5, '#fc0', '#010066', 4) + S(30, 17, 9, '#fc0', 14, .5)],
  SG: ['Singapur', H('#ef3340', '#fff') + M(16, 15, 10.5, '#fff', '#ef3340', 4.5, 0, .9) + CORRO(27, 15, 6, 5, 2.4, '#fff')],
  ID: ['Indonesia', H('#ce1126', '#fff')],
  PH: ['Filipinas', H('#0038a8', '#ce1126') + TR('#fff', 52) + SOL(17, 30, 5.5, '#fcd116', 8, 1.8) + SS('#fcd116', 3, [5, 8.5], [5, 51.5], [43, 30])],
  BN: ['Brunéi', T('#f7e017') + F('M0 7L90 41V53L0 19Z', '#fff') + F('M0 19L90 53V60H76L0 31Z', '#111') + L('M33 28Q36 42 45 42Q54 42 57 28M45 18V45M39 22H51', '#cf1126', 3.4)],
  TL: ['Timor Oriental', T('#dc241f') + TR('#ffc726', 45) + TR('#111', 30) + S(11, 30, 8, '#fff', 5, .382, -15)],
  TW: ['Taiwán', T('#fe0000') + R(0, 0, 45, 30, '#000095') + S(22.5, 15, 11, '#fff', 12, .6) + K(22.5, 15, 6.4, '#000095') + K(22.5, 15, 5.4, '#fff')],
  HK: ['Hong Kong', T('#de2910') + [0, 72, 144, 216, 288].map(g => en(45, 30, 1, F('M0-2Q-9-8-3-18Q8-15 4-8Q2-5 0-2Z', '#fff'), g)).join('')],
  // Oceanía
  AU: ['Australia', T('#00008b') + UKm + S(22.5, 45, 8, '#fff', 7, .45) + [[67.5, 50], [57, 27], [67.5, 10], [77, 23]].map(([x, y]) => S(x, y, 4.2, '#fff', 7, .45)).join('') + S(71.5, 33, 2.4, '#fff')],
  NZ: ['Nueva Zelanda', T('#00247d') + UKm + [[67.5, 48], [58, 26], [67.5, 11], [77, 23]].map(([x, y]) => S(x, y, 5.6, '#fff') + S(x, y, 3.8, '#cc142b')).join(''), 'Nueva Zelandia'],
  FJ: ['Fiyi', T('#68bfe5') + UKm + E(67, 31, 19, 24, '#fff', '#ce1126', 1.4) + R(57.8, 19, 18.4, 6, '#ce1126') + R(65.6, 24, 2.8, 17, '#ce1126') + R(58, 30, 18, 2.8, '#ce1126')],
  PG: ['Papúa Nueva Guinea', F('M0 0H90V60Z', '#ce1126') + F('M0 0V60H90Z', '#111') + en(62, 20, 1, F('M-2-9Q5-8 3-2Q12-8 15-3Q8 1 5 5Q10 10 6 14Q2 8-2 8Q-8 12-11 6Q-5 4-3-1Q-6-6-2-9Z', '#fcd116')) + SS('#fff', 4, [24, 50], [24, 28], [15, 37], [33, 35]) + S(28, 41, 2.4, '#fff')],
  SB: ['Islas Salomón', F('M0 0H90L0 60Z', '#0051ba') + F('M90 0V60H0Z', '#215b33') + F('M0 60V56L84 0H90V4L6 60Z', '#fcd116') + SS('#fff', 4.6, [10, 8], [30, 8], [20, 17], [10, 26], [30, 26])],
  VU: ['Vanuatu', H('#d21034', '#009543') + F('M0 0L46 24H90V36H46L0 60Z', '#111') + L('M0 3L45 30L0 57M45 30H90', '#fdce12', 4) + L('M20 34A7 7 0 1 1 22 25Q22 30 17 30', '#fdce12', 2.6)],
  WS: ['Samoa', T('#ce1126') + R(0, 0, 45, 30, '#002b7f') + SS('#fff', 4, [22.5, 5.5], [15, 13], [30, 12], [22.5, 25]) + S(26, 17.5, 2.6, '#fff')],
  TO: ['Tonga', T('#c10000') + R(0, 0, 40, 26, '#fff') + R(17, 4, 6, 18, '#c10000') + R(11, 10, 18, 6, '#c10000')],
  TV: ['Tuvalu', T('#5b97b1') + UKm + SS('#fece00', 4, [52, 53], [60, 49], [60, 40], [68, 44], [68, 33], [76, 36], [76, 25], [84, 18], [84, 9])],
  KI: ['Kiribati', T('#ce1126') + SOL(45, 31, 10, '#fcd116', 18) + F('M0 32Q11 26 22.5 32T45 32T67.5 32T90 32V60H0Z', '#fff') + L('M0 38Q11 32 22.5 38T45 38T67.5 38T90 38M0 47Q11 41 22.5 47T45 47T67.5 47T90 47M0 56Q11 50 22.5 56T45 56T67.5 56T90 56', '#003f87', 4.6) + en(45, 10, .7, F('M0-2Q8-8 17-5Q9-1 3 4H-3Q-9-1-17-5Q-8-8 0-2Z', '#fcd116'))],
  NR: ['Nauru', T('#002b7f') + R(0, 27.5, 90, 5, '#ffc61e') + S(23, 45, 9, '#fff', 12, .5)],
  FM: ['Micronesia', T('#75b2dd') + SS('#fff', 7, [45, 12], [45, 48], [21, 30], [69, 30])],
  MH: ['Islas Marshall', T('#003893') + F('M0 60L90 4V15Z', '#dd7500') + F('M0 60L90 15V28Z', '#fff') + S(21, 19, 14, '#fff', 12, .4)],
  PW: ['Palaos', T('#4aadd6') + K(40, 30, 16, '#ffde00')],
  // Gitana: azul de cielo, verde de campo y la rueda roja de 16 radios
  GITANA: ['Gitana', H('#0050b5', '#00963f') + A(45, 30, 17, '#e3101c', 4) + L(Array.from({ length: 8 }, (_, i) => 'M' + polar(45, 30, 16, i * 22.5).join(' ') + 'L' + polar(45, 30, 16, i * 22.5 + 180).join(' ')).join(''), '#e3101c', 1.5) + K(45, 30, 4, '#e3101c'), 'Gitano|Pueblo gitano|Bandera gitana|Romaní'],
  // Comunidades, por si alguien la prefiere
  'ES-CN': ['Canarias', V('#fff', '#07b', '#fc0')],
  'ES-EX': ['Extremadura', H('#00a84f', '#fff', '#111')],
  'ES-CT': ['Cataluña', rayado(9, '#fcdd09', '#da121a')],
  'ES-GA': ['Galicia', T('#fff') + F('M0 0H13L90 51V60H77L0 9Z', '#0099cc')],
  'ES-PV': ['País Vasco', T('#d52b1e') + X('#009b48', 9) + R(40.5, 0, 9, 60, '#fff') + R(0, 25.5, 90, 9, '#fff'), 'Euskadi'],
  'ES-MD': ['Madrid', T('#c8102e') + SS('#fff', 5.5, [22, 23], [37, 23], [53, 23], [68, 23], [30, 38], [45, 38], [60, 38])]
};
const PAISES = {}, BANDERAS = {}, BUSCAR = {}, EXACTO = {};
const llano = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();   // sin tildes ni signos
for (const [c, [n, dibujo, mas]] of Object.entries(TABLA)) { PAISES[c] = n; BANDERAS[c] = dibujo; BUSCAR[c] = [n, ...(mas ? mas.split('|') : [])].map(llano); for (const b of BUSCAR[c]) EXACTO[b] = c; }
const codigoPais = s => Object.hasOwn(EXACTO, llano(s)) ? EXACTO[llano(s)] : '';      // nombre entero -> código
const buscaPais = s => { const q = llano(s); return q ? Object.keys(PAISES).filter(c => BUSCAR[c].some(b => b.startsWith(q) || b.includes(' ' + q))) : []; };
const COMUNES = ['ES', 'AN', 'MA', 'PT', 'AR', 'CO', 'EC', 'PE', 'VE', 'BR', 'BO', 'PY', 'UY', 'CL', 'MX', 'CU', 'DO', 'IT', 'FR', 'DE', 'GB', 'RO', 'UA', 'SN', 'NG'];   // las que salen sin buscar
return { PAISES, BANDERAS, COMUNES, codigoPais, buscaPais };
})();
// Vale el código (ES, MA…) o el nombre escrito a mano (MARRUECOS). Si no existe, bandera clara con 3 letras.
const banderaDe = p => BANDERAS[p] || BANDERAS[codigoPais(p)] || `<rect width="90" height="60" fill="#e9e6dd"/><text x="45" y="43" font-size="38" text-anchor="middle" fill="#222">${esc(String(p).slice(0, 3))}</text>`;
const INSIGNIAS = { alto: 54, ochoAlto: 62, letrasAlto: 25, escudoAlto: 78, hueco: 34 };
function insignias(cx, y, color) {
  const I = INSIGNIAS, bw = I.alto * 1.5, e = I.ochoAlto / 336, l = I.letrasAlto / 120, ow = 164 * e, lw = 312 * l, sep = 8, liga = ow + sep + lw;
  const ew = I.escudoAlto * 864 / 1150, x0 = cx - (bw + liga + ew + I.hueco * 2) / 2, xl = x0 + bw + I.hueco, xe = xl + liga + I.hueco;
  return `<clipPath id="fBand"><rect width="90" height="60" rx="4"/></clipPath>
    <g transform="translate(${f1(x0)} ${f1(y - I.alto / 2)}) scale(${I.alto / 60})"><g clip-path="url(#fBand)">${banderaDe(DATOS_PROV.pais)}</g><rect x="0.5" y="0.5" width="89" height="59" rx="3.5" fill="none" stroke="#000" stroke-opacity="0.35"/></g>
    <g fill="${color}" fill-rule="evenodd"><path transform="translate(${f1(xl)} ${f1(y - I.ochoAlto / 2)}) scale(${e})" d="${LIGA_IMD.ocho}"/><path transform="translate(${f1(xl + ow + sep)} ${f1(y - I.letrasAlto / 2)}) scale(${l})" d="${LIGA_IMD.letras}"/></g>
    <image href="${ESCUDO_MINI}" x="${f1(xe)}" y="${f1(y - I.escudoAlto / 2)}" width="${f1(ew)}" height="${I.escudoAlto}"/>`;
}
function hud(W, H, C) {
  const p = P2, T = C.texto, L = C.lineas, cx = W / 2, D = DATOS_PROV;
  const fuente = "'Big Shoulders Display','Arial Narrow',sans-serif";
  const linea = y => `<rect x="${f1(cx - p.lineaLargo / 2)}" y="${f1(y - p.lineaGrosor / 2)}" width="${p.lineaLargo}" height="${p.lineaGrosor}" fill="url(#fLinea)" opacity="${p.lineaOpacidad}"/>`;
  let s = `<g font-family="${fuente}" font-weight="800" fill="${T}" text-anchor="middle">`;
  // media y posición
  const bajar = P1.numerosBajar ? P1.numerosBajar + 16 : 0;   // R2–R4 bajan los números; +16 porque Oswald es más alta que la letra de carta_2 y pisaba la línea del marco
  s += `<text x="${p.mediaX}" y="${p.mediaY + bajar}" font-family="Oswald,'Arial Narrow',sans-serif" font-weight="700" font-size="${p.mediaTam}" id="tMedia">${esc(D.media)}</text>`;
  s += `<text x="${p.mediaX}" y="${p.posY + bajar}" font-size="${p.posTam}" letter-spacing="1" id="tPos">${esc(D.posicion)}</text>`;
  // nombre
  s += `<text x="${cx}" y="${p.nombreY}" font-size="${p.nombreTam}" letter-spacing="${p.nombreEspacio}" id="tNom">${esc(D.nombre)}</text>`;
  // líneas
  s += linea(p.linea1Y) + linea(p.linea2Y);
  // stats
  D.stats.forEach(([et, v], i) => {
    const x = f1(cx + (i - 2.5) * p.statsSeparacion);
    s += `<text x="${x}" y="${p.statsY}" font-size="${p.statsEtiquetaTam}" fill-opacity="0.78" letter-spacing="0.5" id="tE${i}">${esc(et)}</text>`;
    s += `<text x="${x}" y="${p.statsY + p.statsHueco}" font-size="${p.statsNumeroTam}" id="tV${i}">${esc(v)}</text>`;
  });
  s += insignias(cx, p.escudosY, T);
  return s + '</g><rect id="foco" rx="16" fill="none"/>';
}
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/* === P5 · COLOR === */
const RAREZAS = {
  'R1 · Oro raro': { borde: '#9b7429', p5: { arriba: '#f8e7a6', medio: '#e3c066', medioPos: 0.5, abajo: '#b98a32', angulo: 12,
    texto: '#2b1f0a', lineas: '#2b1f0a', canto: '#7d5b1f',
    patronTipo: 'abanico', patronColor: '#fff4cc', patronFuerza: 0.4, patronEspacio: 22, patronAngulo: 35, patronGrosor: 1.2, patronDesvanecer: 0.75 } },
  'R2 · TOTW': { borde: '#d0aa55', p5: { arriba: '#241e05', medio: '#000000', medioPos: 0.5, abajo: '#b98a32', angulo: 12,
    texto: '#eee3a0', lineas: '#e8dfa1', canto: '#cbb67c',
    patronTipo: 'abanico', patronColor: '#fff4cc', patronFuerza: 0.4, patronEspacio: 22, patronAngulo: 35, patronGrosor: 1.2, patronDesvanecer: 0.75 } },
  'R3 · Icono': { borde: '#c99a6b', p5: { arriba: '#f7f4ef', medio: '#d9d3ca', medioPos: 0.5, abajo: '#c9c1b5', angulo: 12,
    texto: '#3b2a1a', lineas: '#8a6238', canto: '#a87a50',
    patronTipo: 'abanico', patronColor: '#f6ecc8', patronFuerza: 0.25, patronEspacio: 22, patronAngulo: 35, patronGrosor: 1.2, patronDesvanecer: 0.75 } },
  'R4 · TOTY': { borde: '#d9b968', p5: { arriba: '#2a3a7a', medio: '#141d4f', medioPos: 0.5, abajo: '#0a0f33', angulo: 12,
    texto: '#f3e3a8', lineas: '#e8d79a', canto: '#c9b06a',
    patronTipo: 'abanico', patronColor: '#8fa3e8', patronFuerza: 0.3, patronEspacio: 22, patronAngulo: 35, patronGrosor: 1.2, patronDesvanecer: 0.75 } },
};
const P5 = { rareza: 'R1 · Oro raro', ...RAREZAS['R1 · Oro raro'].p5 };
function ponerRareza(nombre) {
  const r = RAREZAS[nombre];
  Object.assign(P5, r.p5, { rareza: nombre });
  P1.bordeColor = r.borde;
}
function defsColor(p, W, H, C) {
  const a = C.angulo * Math.PI / 180, sx = Math.sin(a) / 2, cy = Math.cos(a) / 2;
  return `<linearGradient id="${p}Fondo" x1="${f1(0.5 - sx)}" y1="${f1(0.5 - cy)}" x2="${f1(0.5 + sx)}" y2="${f1(0.5 + cy)}">
      <stop offset="0" stop-color="${C.arriba}"/><stop offset="${C.medioPos}" stop-color="${C.medio}"/><stop offset="1" stop-color="${C.abajo}"/></linearGradient>`;
}
// Abanico de rayas que se desvanece hacia abajo (mismo dibujo que carta_2, con el desvanecido en la propia raya para que pese menos al pintar).
function patron(p, W, H, C) {
  const ox = W / 2, oy = -H * 0.18, L = H * 2.5, paso = C.patronEspacio * 0.12;
  let d = '';
  for (let ang = -78; ang <= 78.001; ang += paso) {
    const r = (ang + C.patronAngulo * 0.1) * Math.PI / 180;
    d += `M${ox} ${f1(oy)}L${f1(ox + Math.sin(r) * L)} ${f1(oy + Math.cos(r) * L)}`;
  }
  return `<defs><linearGradient id="${p}Pat" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}"><stop offset="0" stop-color="${C.patronColor}"/><stop offset="1" stop-color="${C.patronColor}" stop-opacity="${f1(1 - C.patronDesvanecer)}"/></linearGradient></defs>
    <path d="${d}" fill="none" stroke="url(#${p}Pat)" stroke-width="${C.patronGrosor}" stroke-opacity="${C.patronFuerza}"/>`;
}

/* === P3 · FOTO === */
// Jugador ya recortado y con la luz de cada carta (foto_a_carta.py). Va delante del fondo y detrás del texto.
const FOTO = { x: -20, y: 40, ancho: 746, alto: 920, mueve: 14 };
const RECORTES = {};
const MINIS = {};
const SUELTAS = [];
const fotoCara = () => `<g id="fFoto"><image href="${RECORTES[DATOS_PROV.foto][P1.forma]}" x="${FOTO.x}" y="${FOTO.y}" width="${FOTO.ancho}" height="${FOTO.alto}"/></g>`;

/* === P5 · FONDOS === */
// Dibujo de la cara en R2–R4: capa de atrás, capa de delante y máscaras del oro (cada una se mueve con su capa).
const FONDO = {
  atras: 9, delante: 4,        // desplazamiento máximo al girar (unidades de la carta); van en sentidos contrarios
  tope: 25,                    // nunca más que esto: el dibujo sobresale 40 por cada lado
  brilloOro: 0.55, oroColor: '#fffbe8', oroAncho: 0.6, oroAngulo: 25, oroCada: 0.5, oroRecorrido: 0.9,   // destello que recorre el oro
  sombraTexto: {               // sombra para leer: [color, fuerza tras la media, fuerza tras nombre y stats]
    r2: ['#000000', 0.5, 0.5], r3: ['#fffdf8', 0.5, 0.5], r4: ['#03071f', 0.55, 0.72] },
  brilloCara: {                // cuánto queda del brillo general (P0 y P6) para no lavar el dibujo
    r2: { luz: 0.3, holo: 0.18, tinte: 0.15, barrido: 0.5, chispas: 0.5 },
    r3: { luz: 0.5, holo: 0.12, tinte: 0.2, barrido: 0.35, chispas: 0.8 },
    r4: { luz: 0.4, holo: 0.2, tinte: 0.25, barrido: 0.45, chispas: 0.7 } },
};
const FONDOS = {
};
const CAJA_FONDO = 'x="-40.6" y="-40.6" width="787.2" height="1081.2"';
function fondoCara(p, W, H) {
  const F = FONDOS[P1.forma], [col, sMedia, sAbajo] = FONDO.sombraTexto[P1.forma];
  const img = u => `<image href="${u}" ${CAJA_FONDO} preserveAspectRatio="none"/>`;
  const oro = (id, u) => !u ? '' : `<mask id="${p}${id}" maskUnits="userSpaceOnUse" ${CAJA_FONDO}>${img(u)}</mask>
    <g mask="url(#${p}${id})"><rect id="${p}${id}R" ${CAJA_FONDO} fill="url(#${p}OroLuz)" opacity="0"/></g>`;
  const par = (o, a) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${f1(a)}"/>`;
  return `<defs>
      <linearGradient id="${p}OroLuz" gradientUnits="userSpaceOnUse" spreadMethod="repeat" x1="0" y1="0" x2="1" y2="0">
        ${[[0, 0], [0.5 - FONDO.oroAncho / 2, 0], [0.5 - FONDO.oroAncho / 5, 0.35], [0.5, 1], [0.5 + FONDO.oroAncho / 5, 0.35], [0.5 + FONDO.oroAncho / 2, 0], [1, 0]]
          .map(([o, a]) => `<stop offset="${f1(o)}" stop-color="${FONDO.oroColor}" stop-opacity="${a}"/>`).join('')}</linearGradient>
      <radialGradient id="${p}SomMedia">${[[0, 1], [0.3, 0.84], [0.5, 0.5], [0.75, 0.14], [1, 0]].map(([o, a]) => par(o, a * sMedia)).join('')}</radialGradient>
      <linearGradient id="${p}SomAbajo" x1="0" y1="0" x2="0" y2="1">${[[0, 0], [0.12, 0.14], [0.26, 0.6], [0.36, 0.9], [0.45, 1], [0.7, 0.85], [0.88, 0.3], [1, 0]].map(([o, a]) => par(o, a * sAbajo)).join('')}</linearGradient>
    </defs>
    <g id="${p}Atras">${img(F.atras)}${oro('OroA', F.oroAtras)}</g>
    <g id="${p}Delante">${img(F.delante)}${oro('OroD', F.oroDelante)}</g>
    ${fotoCara()}
    <ellipse cx="${P2.mediaX}" cy="${P2.mediaY + P1.numerosBajar}" rx="230" ry="240" fill="url(#${p}SomMedia)"/>
    <rect y="430" width="${W}" height="${H - 430}" fill="url(#${p}SomAbajo)"/>`;
}

/* === P6 · BRILLO === */
// Holograma arcoíris + barrido de luz + reflejo y chispas según la rareza (de brillo_reverso_1.html).
const P6 = {
  intensidad: 1, quieta: 0.45, giro: 1,
  holoFuerza: 0.55, holoMezcla: 'color-dodge', holoSaturacion: 90, holoLuz: 30, holoBandas: 3, holoAngulo: 55, holoVelocidad: 0.08, holoRecorrido: 0.9, holoFoco: 0.55,
  barridoFuerza: 0.9, barridoMezcla: 'overlay', barridoAncho: 0.12, barridoAngulo: 65, barridoCada: 6, barridoDura: 1.6, barridoGiro: 1,
  rarezas: {
    'R1 · Oro raro': { nivel: 0.45, chispas: 0.25, tinte: '#fff0c2' },
    'R2 · TOTW':     { nivel: 0.75, chispas: 0.5,  tinte: '#ffd770' },
    'R3 · Icono':    { nivel: 0.85, chispas: 0.6,  tinte: '#fffaea' },
    'R4 · TOTY':     { nivel: 1,    chispas: 0.75, tinte: '#a8d4ff' },
  },
};
// Capas de brillo de una cara (prefijo p): defs + grupo. Se dibujan una vez; cada fotograma solo se mueven.
function svgBrilloP6(p, W, H, conRareza) {
  const sat = P6.holoSaturacion, D = Math.hypot(W, H);
  const arco = [0, 40, 70, 130, 190, 250, 300, 360].map((h, i, a) =>
    `<stop offset="${f1(i / (a.length - 1))}" stop-color="${hsl(h, sat, P6.holoLuz)}"/>`).join('');
  const r = conRareza ? P6.rarezas[P5.rareza] : null;
  const chispas = r ? crearChispas(W, H) : '';
  return `<defs>
      <linearGradient id="${p}Holo" gradientUnits="userSpaceOnUse" spreadMethod="reflect" x1="0" y1="0" x2="${f1(D / P6.holoBandas)}" y2="0">${arco}</linearGradient>
      <radialGradient id="${p}FocoG" cx="0.5" cy="0.4" r="0.75">
        <stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="rgb(${Math.round(255 * (1 - P6.holoFoco))},${Math.round(255 * (1 - P6.holoFoco))},${Math.round(255 * (1 - P6.holoFoco))})"/></radialGradient>
      <mask id="${p}Foco" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#${p}FocoG)"/></mask>
      <linearGradient id="${p}Barr" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.38" stop-color="#fff" stop-opacity="0.25"/>
        <stop offset="0.5" stop-color="#fff" stop-opacity="1"/><stop offset="0.62" stop-color="#fff" stop-opacity="0.25"/>
        <stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="${p}Barr2" href="#${p}Barr" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="0"/>
      ${r ? `<linearGradient id="${p}Tinte" gradientUnits="userSpaceOnUse" spreadMethod="reflect" x1="0" y1="0" x2="${f1(D * 0.45)}" y2="0">
        <stop offset="0" stop-color="${r.tinte}" stop-opacity="0"/><stop offset="0.5" stop-color="${r.tinte}" stop-opacity="0.9"/><stop offset="1" stop-color="${r.tinte}" stop-opacity="0"/></linearGradient>` : ''}
    </defs>
    <g id="${p}P6">
      <rect id="${p}HoloR" width="${W}" height="${H}" fill="url(#${p}Holo)" mask="url(#${p}Foco)" style="mix-blend-mode:${P6.holoMezcla}" opacity="0"/>
      ${r ? `<rect id="${p}TinteR" width="${W}" height="${H}" fill="url(#${p}Tinte)" mask="url(#${p}Foco)" style="mix-blend-mode:screen" opacity="0"/>` : ''}
      <rect id="${p}BarrR" width="${W}" height="${H}" fill="url(#${p}Barr)" style="mix-blend-mode:${P6.barridoMezcla}" opacity="0"/>
                      <rect id="${p}BarrR2" width="${W}" height="${H}" fill="url(#${p}Barr2)" style="mix-blend-mode:${P6.barridoMezcla}" opacity="0"/>
      ${chispas ? `<g id="${p}Ch" opacity="0">${chispas}</g><g id="${p}Des" fill="${CHISPAS.color[P1.forma]}">${'<path opacity="0"/>'.repeat(DESTELLOS.cuantos)}</g>` : ''}
    </g>`;
}
const B = {};   // elementos de cada cara que se mueven en cada fotograma
function enlazarBrillo(p) {
  const g = id => document.getElementById(p + id);
  B[p] = { atras: g('Atras'), delante: g('Delante'), oroLuz: g('OroLuz'), oroA: g('OroAR'), oroD: g('OroDR'),
           br: g('Brillo'), brR: g('BrilloRect'), met: g('Metal'),
           holo: g('Holo'), holoR: g('HoloR'), foco: g('FocoG'), barr: g('Barr'), barrR: g('BarrR'), barr2: g('Barr2'), barrR2: g('BarrR2'),
           tinte: g('Tinte'), tinteR: g('TinteR'), ch: g('Ch'), des: g('Des'), foto: g('Foto') };
}
const suave = x => x * x * (3 - 2 * x);
// Coloca un degradado a lo largo de la dirección (ang) con su centro en la fracción s de la carta.
function ponerDegradado(el, W, H, angGrados, s, largo) {
  const a = angGrados * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), D = Math.hypot(W, H);
  const cx = W / 2 + ux * (s - 0.5) * D, cy = H / 2 + uy * (s - 0.5) * D;
  poner(el, 'x1', f1(cx - ux * largo / 2)); poner(el, 'y1', f1(cy - uy * largo / 2));
  poner(el, 'x2', f1(cx + ux * largo / 2)); poner(el, 'y2', f1(cy + uy * largo / 2));
}
// Chispas fijas: cada carta tiene las suyas, siempre en el mismo sitio. Casi transparentes; solo relucen mientras la carta gira.
const CHISPAS = {
  cuantas: 38,
  separacion: 62,            // distancia mínima entre dos
  tam: [2.6, 9],             // casi todas pequeñas, alguna grande
  brillo: [0.07, 0.95],      // en reposo (casi transparente) y al relucir
  apaga: 0.5,                // segundos que tarda en volver al reposo
  giroPleno: 40,             // grados por segundo con los que reluce del todo
  crece: 0.9,                // cuánto se agranda al relucir (0.9 = casi el doble)
  fino: 5,                   // más alto = destello más corto y seco
  color: { r1: '#fffdf0', r2: '#ffe9ad', r3: '#b9803f', r4: '#fff3cf' }
};
// Destellos: estrellas que salen solas muy de vez en cuando, cada vez en un sitio, y se apagan.
const DESTELLOS = { cuantos: 2, vida: [0.7, 1.3], pausa: [12, 22], tam: [7, 11], brillo: 0.95 };
const azarDe = (i, n, k) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(n + 7, 668265263) ^ Math.imul(k + 3, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
function formaChispa(i, n, estrella) {
  const a = k => azarDe(i, n, k), T = (estrella ? DESTELLOS : CHISPAS).tam, tam = T[0] + (T[1] - T[0]) * a(1) ** 2, giro = a(2) * 6.283, pts = [];
  if (estrella) {                 // destello de 4 puntas desiguales
    for (let k = 0; k < 8; k++) { const r = k % 2 ? tam * 0.28 : tam * (1.2 + 1.5 * a(10 + k)), g = giro * 0.08 + k * 0.7854; pts.push([Math.cos(g) * r, Math.sin(g) * r]); }
  } else {                                        // esquirla de 3 a 5 lados
    const lados = 3 + Math.floor(a(4) * 3), fino = 0.45 + 0.55 * a(5);
    for (let k = 0; k < lados; k++) { const g = (k + a(10 + k) * 0.7) / lados * 6.283, r = tam * (0.6 + 0.7 * a(20 + k)), x = Math.cos(g) * r, y = Math.sin(g) * r * fino;
      pts.push([x * Math.cos(giro) - y * Math.sin(giro), x * Math.sin(giro) + y * Math.cos(giro)]); }
  }
  return 'M' + pts.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L') + 'Z';
}
function crearChispas(W, H) {
  const sem = 11 + 'r1r2r3r4'.indexOf(P1.forma) * 17, puestas = []; let sal = '';
  for (let k = 0; k < 4000 && puestas.length < CHISPAS.cuantas; k++) {
    const x = (0.05 + 0.9 * azarDe(k, sem, 6)) * W, y = (0.04 + 0.92 * azarDe(k, sem, 7)) * H;
    if (y > H * 0.56 && y < H * 0.82) continue;                        // fuera del nombre y los stats
    if (x < W * 0.31 && y > H * 0.11 && y < H * 0.35) continue;        // fuera de la media y la posición
    const sep = CHISPAS.separacion * (0.6 + 0.9 * azarDe(k, sem, 8));  // separación desigual, para que no parezca una rejilla
    if (puestas.some(q => Math.hypot(q[0] - x, q[1] - y) < sep)) continue;
    puestas.push([x, y]); sal += `<path data-sitio="translate(${f1(x)} ${f1(y)})" transform="translate(${f1(x)} ${f1(y)})" d="${formaChispa(k, sem)}" fill="${CHISPAS.color[P1.forma]}" opacity="${CHISPAS.brillo[0]}"/>`;
  }
  return sal;
}
const libreDeTexto = (x, y, W, H) => !(y > H * 0.54 && y < H * 0.83) && !(x < W * 0.33 && y > H * 0.09 && y < H * 0.37);
function pintarDestellos(g, t, W, H) {
  const mez = (r, u) => r[0] + (r[1] - r[0]) * u;
  for (let i = 0; i < g.children.length; i++) {
    const e = g.children[i], vida = mez(DESTELLOS.vida, azarDe(i, 3, 91)), ciclo = vida + mez(DESTELLOS.pausa, azarDe(i, 3, 92));
    const tt = t + (0.3 + 0.5 * i) * ciclo, n = Math.floor(tt / ciclo), u = (tt - n * ciclo) / vida;
    if (u >= 1 || !t) { poner(e, 'opacity', 0); continue; }
    if (e._n !== n) { e._n = n; e.setAttribute('d', formaChispa(i + 200, n, true));
      for (let k = 0; k < 30; k++) { e._x = (0.08 + 0.84 * azarDe(i + 50, n, 20 + k)) * W; e._y = (0.08 + 0.84 * azarDe(i + 50, n, 60 + k)) * H; if (libreDeTexto(e._x, e._y, W, H)) break; } }
    const luz = Math.sin(Math.PI * Math.pow(u, 0.7));
    poner(e, 'transform', `translate(${f1(e._x)} ${f1(e._y)}) scale(${f1(0.6 + 0.9 * luz)})`);
    poner(e, 'opacity', f1(DESTELLOS.brillo * luz));
  }
}
let chT = 0, chY = 0, chX = 0;
function pintarChispas(g, t, sy, sx) {
  const [a, b] = CHISPAS.brillo, dt = t - chT;
  // cuánto está girando ahora (0 quieta, 1 giro claro); los saltos de tiempo no cuentan
  const mueve = dt > 0 && dt < 0.3 ? clamp(Math.hypot(E.ry - chY, E.rx - chX) / dt / CHISPAS.giroPleno, 0, 1) : 0;
  chT = t; chY = E.ry; chX = E.rx;
  for (let i = 0; i < g.children.length; i++) {    // cada una mira a un lado distinto y reluce cuando la luz le da de lleno
    const e = g.children[i], fase = azarDe(i, 5, 1) * 6.283, dir = azarDe(i, 5, 3) * 6.283, vel = 9 + 7 * azarDe(i, 5, 2);
    const luz = Math.pow(0.5 + 0.5 * Math.sin(fase + (sy * (0.7 + 0.3 * Math.cos(dir)) + sx * (0.7 + 0.3 * Math.sin(dir))) * vel), CHISPAS.fino);
    const nivel = e._l = t ? Math.max(luz * mueve, (e._l || 0) - Math.max(dt, 0) / CHISPAS.apaga, 0) : 0;
    poner(e, 'opacity', f1(a + (b - a) * nivel));
    poner(e, 'transform', `${e.dataset.sitio} scale(${f1(1 + CHISPAS.crece * nivel)})`);
  }
}
function pintarBrillo(t) {
  const W = Math.round(1000 * P1.proporcion), H = 1000, D = Math.hypot(W, H);
  const ay = E.ry * Math.PI / 180, ax = E.rx * Math.PI / 180;
  const sy0 = Math.sin(ay), sx = Math.sin(ax);
  const ang = clamp(Math.hypot(sy0, sx) * 1.6, 0, 1);              // 0 de frente, 1 bien girada
  const mover = P6.quieta + P6.giro * ang;                          // bucle + giro
  for (const p of ['f', 'b']) {
    const b = B[p]; if (!b || !VE[p]) continue;
    const sy = p === 'f' ? sy0 : -sy0;
    const extra = p === 'b' ? P7.brillo : 1;
    const rz = p === 'f' ? P6.rarezas[P5.rareza] : null;
    const q = p === 'f' && b.atras ? FONDO.brilloCara[P1.forma] : { holo: 1, tinte: 1, barrido: 1, chispas: 1 };
    const mult = P6.intensidad * extra * (rz ? 0.5 + rz.nivel * 0.6 : 1);
    // foco de luz: sigue al giro (y se mece un poco quieta)
    const fx = 0.5 - sy * 0.9 + Math.sin(t * 0.5) * 0.08, fy = 0.4 + sx * 0.9 + Math.cos(t * 0.37) * 0.06;
    if (b.foco) { poner(b.foco, 'cx', f1(fx)); poner(b.foco, 'cy', f1(fy)); }
    // holograma: las bandas se deslizan en bucle y con el giro
    if (b.holoR) {
      const fase = t * P6.holoVelocidad + (sy * 0.8 + sx * 0.5) * P6.holoRecorrido;
      ponerDegradado(b.holo, W, H, P6.holoAngulo, 0.5 + fase / P6.holoBandas * 1, D / P6.holoBandas);
      poner(b.holoR, 'opacity', f1(clamp(P6.holoFuerza * mult * mover, 0, 1) * q.holo));
    }
    // barrido: una pasada cada X segundos (quieta) + una franja que sigue al ángulo (al girar)
    if (b.barrR) {
      const ciclo = (t % P6.barridoCada) / P6.barridoDura;
      const pos = ciclo < 1 ? -0.15 + suave(ciclo) * 1.3 : -1;
      ponerDegradado(b.barr, W, H, P6.barridoAngulo, pos, P6.barridoAncho * D);
      poner(b.barrR, 'opacity', f1(clamp(P6.barridoFuerza * mult * P6.quieta * 1.6 * Math.sin(Math.PI * clamp(ciclo, 0, 1)), 0, 1) * q.barrido));
      ponerDegradado(b.barr2, W, H, P6.barridoAngulo, 0.5 - (sy * 0.9 + sx * 0.5) * P6.barridoGiro, P6.barridoAncho * D * 1.3);
      poner(b.barrR2, 'opacity', f1(clamp(P6.barridoFuerza * mult * P6.giro * ang, 0, 1) * q.barrido));
    }
    // según rareza: reflejo teñido y chispas
    if (b.tinteR && rz) {
      ponerDegradado(b.tinte, W, H, -35, 0.5 + t * 0.03 + sy * 0.7 - sx * 0.4, D * 0.45);
      poner(b.tinteR, 'opacity', f1(clamp(rz.nivel * 0.45 * P6.intensidad * mover, 0, 1) * q.tinte));
    }
    if (b.ch && rz) {
      poner(b.ch, 'opacity', f1(clamp((0.8 + rz.chispas * 0.4) * P6.intensidad, 0, 1)));
      if (p === 'f') pintarChispas(b.ch, t, sy, sx); pintarDestellos(b.des, t, W, H);
    }
  }
}

/* === P7 · REVERSO === */
// Escudo del club y fondo por rareza (de brillo_reverso_1.html). El fondo del escudo (R3 y R4) ya va dentro de la imagen; la sombra es otra imagen aparte.
const ESCUDOS = {
  r1: (BASE+'img/5f253385f7.webp'),
};
const SOMBRA_HUECO = (BASE+'img/72a7e35270.webp'), SOMBRA_LLENA = (BASE+'img/0b52dcba3c.webp');
const SOMBRAS = { r1: SOMBRA_HUECO, r2: SOMBRA_HUECO, r3: SOMBRA_LLENA, r4: SOMBRA_LLENA };
const P7 = {
  degradado: 0.5,
  patronFuerza: 0.08, patronEspacio: 22, patronAngulo: 0, patronGrosor: 1, patronDesvanecer: 0.6,
  marco: 0.94, marcoGrosor: 3, marcoOpacidad: 0.8,
  escudoAncho: 520, escudoY: 470, brillo: 0.4,
};
const REVERSO_RAREZA = {
  r1: { tono: 42, saturacion: 66, luz: 62, bordeColor: '#5a4313', marcoColor: '#7d5b1f', patronColor: '#fff4cc' },
  r2: { tono: 30, saturacion: 10, luz: 8, bordeColor: '#c9a24a', marcoColor: '#c9a24a', patronColor: '#c9a24a' },
  r3: { tono: 35, saturacion: 25, luz: 10, bordeColor: '#d9bd72', marcoColor: '#d6b25e', patronColor: '#d6b25e' },
  r4: { tono: 222, saturacion: 60, luz: 22, bordeColor: '#e2c26c', marcoColor: '#e2c26c', patronColor: '#9fc6ff' },
};
const reversoActual = () => ({ ...P7, ...REVERSO_RAREZA[P1.forma] });
function colorReverso(R) {
  const g = R.degradado * 14;
  return { arriba: hsl(R.tono, R.saturacion, clamp(R.luz + g, 0, 100)), medio: hsl(R.tono, R.saturacion, R.luz), medioPos: 0.5,
           abajo: hsl(R.tono, R.saturacion, clamp(R.luz - g, 0, 100)), angulo: 0 };
}
function interiorReverso(W, H, d, R) {
  const ew = R.escudoAncho, eh = ew * 1150 / 864, x = (W - ew) / 2, y = R.escudoY - eh / 2, m = R.marco;
  // marco interior solo en las formas sin líneas propias (R1): en R2–R4 caía pegado a la línea interior de P1
  const marco = [1, 2, 3, 4].some(n => P1['l' + n + 'Grosor'] > 0) ? '' : `<path d="${d}" fill="none" stroke="${R.marcoColor}" stroke-opacity="${R.marcoOpacidad}" stroke-width="${f1(R.marcoGrosor / m)}" transform="translate(${f1(W / 2 * (1 - m))} ${f1(H / 2 * (1 - m))}) scale(${m})"/>`;
  return patron('b', W, H, R) + marco +
    `<image href="${SOMBRAS[P1.forma]}" x="${f1(x - 50)}" y="${f1(y - 50)}" width="${ew + 100}" height="${f1(eh + 100)}" preserveAspectRatio="none"/>
     <image href="${ESCUDOS[P1.forma]}" x="${f1(x)}" y="${f1(y)}" width="${ew}" height="${f1(eh)}" preserveAspectRatio="none"/>`;
}

/* === MOTOR · DIBUJO === */
function svgCara(p, W, H, d, C, interior, brillo) {
  const L = C.lineas, dv = P2.lineaDesvanecer, trazo = `url(#${p}Metal)`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" style="overflow:visible">
    <defs>
      ${defsMetal(p)}
      <clipPath id="${p}Recorte"><path d="${d}"/></clipPath>
      ${defsColor(p, W, H, C)}
      ${L ? `<linearGradient id="${p}Linea" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="${L}" stop-opacity="0"/><stop offset="${dv}" stop-color="${L}"/>
        <stop offset="${1 - dv}" stop-color="${L}"/><stop offset="1" stop-color="${L}" stop-opacity="0"/></linearGradient>` : ''}
      <radialGradient id="${p}Brillo" cx="0.5" cy="0.35" r="${P0.brilloTamano}">
        <stop offset="0" stop-color="#fff" stop-opacity="0.9"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    ${marcoDetras(trazo)}
    <g clip-path="url(#${p}Recorte)" style="isolation:isolate">
      ${p === 'f' && FONDOS[P1.forma] ? '' : `<rect width="${W}" height="${H}" fill="url(#${p}Fondo)"/>`}
      ${interior}
      ${brillo}
      ${filo(d, trazo)}
      <rect id="${p}BrilloRect" width="${W}" height="${H}" fill="url(#${p}Brillo)" opacity="0"/>
    </g>
    </svg>`;
}
function render() {
  const W = Math.round(1000 * P1.proporcion), H = 1000, d = siluetaActual(W, H), R = reversoActual();
  $('#frente').innerHTML = svgCara('f', W, H, d, P5, (FONDOS[P1.forma] ? fondoCara('f', W, H) : patron('f', W, H, P5) + fotoCara()) + hud(W, H, P5), svgBrilloP6('f', W, H, true));
  const frente = P1.bordeColor; P1.bordeColor = R.bordeColor;   // el metal del reverso lleva su propio color
  $('#dorso').innerHTML = svgCara('b', W, H, d, colorReverso(R), interiorReverso(W, H, d, R), svgBrilloP6('b', W, H, false));
  P1.bordeColor = frente;
  construirCanto(d, W, H, P5.canto);
  enlazarBrillo('f'); enlazarBrillo('b');
}


/* === EQUIPO · lo que se añade al motor de las cartas (sin el creador) === */
// La carta es el SVG del creador: la media, el nombre y los 6 números son textos sueltos, así que cambian al momento.
const texto = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
function ajustar() {      // nombre largo: se encoge para que quepa
  const n = $('#tNom'); if (!n) return;
  n.setAttribute('font-size', P2.nombreTam); const w = n.getBBox().width; if (w > 570) n.setAttribute('font-size', f1(P2.nombreTam * 570 / w));
  ajustarStats();
}
// Stats con nombres largos: cada columna ocupa lo que mide, el grupo queda centrado y, si no cabe, las letras se encogen todas igual.
function ajustarStats() {
  const et = DATOS_PROV.stats.map((_, i) => document.getElementById('tE' + i)), va = DATOS_PROV.stats.map((_, i) => document.getElementById('tV' + i)); if (et.includes(null)) return;
  const CABE = 560, HUECO = 18, n = et.length, mide = () => et.map((e, i) => Math.max(e.getComputedTextLength(), va[i].getComputedTextLength()));
  const pon = (xs, t) => et.forEach((e, i) => { e.setAttribute('font-size', f1(t)); e.setAttribute('x', f1(xs[i])); va[i].setAttribute('x', f1(xs[i])); });
  let t = P2.statsEtiquetaTam; const iguales = et.map((_, i) => 353 + (i - (n - 1) / 2) * P2.statsSeparacion);
  pon(iguales, t); let w = mide(); if (Math.max(...w) <= P2.statsSeparacion - HUECO) return;
  const total = () => w.reduce((a, b) => a + b, 0) + HUECO * (n - 1);
  while (total() > CABE && t > 12) { t -= .5; et.forEach(e => e.setAttribute('font-size', t)); w = mide(); }
  const hueco = Math.min(40, (CABE - total()) / (n - 1) + HUECO); let x = 353 - (total() + (hueco - HUECO) * (n - 1)) / 2;
  pon(w.map(a => { const c = x + a / 2; x += a + hueco; return c; }), t);
}
let PAUSA = false;
{ const antes = seguir; seguir = function () { if (!PAUSA) antes(); }; }
const urlFoto = j => BASE + 'f/' + j.foto + '_' + j.tipo + '.webp';
// j: { n, p, m, s:[[nombre,valor]...], pais, foto, d, tipo }
async function mostrarCarta(j, vigente) {      // vigente(): si mientras carga la foto se abre otra carta, esta ya no se dibuja
  const im = new Image(); im.src = urlFoto(j); try { await im.decode(); } catch { }      // la foto lista antes de dibujar: sin saltos
  if (vigente && !vigente()) return;
  (RECORTES[j.foto] = RECORTES[j.foto] || {})[j.tipo] = urlFoto(j);
  DATOS_PROV = { nombre: j.n, posicion: j.p, media: j.m, stats: j.s.map(([a, b]) => [a, b]), pais: j.pais, foto: j.foto, dorsal: j.d, tipo: j.tipo };
  const k = j.tipo; P1.forma = k; Object.assign(P1, TIPOS_CARTA[k].v); ponerRareza(TIPOS_CARTA[k].rareza);
  E.lado = 0; E.ry = E.rx = E.vx = E.vy = 0; P0.zoom = E.zFijo = 1;
  medir(); render(); ajustar(); seguir();
}
function pulso(el) { if (!el) return; el.classList.remove('pulso'); void el.getBoundingClientRect(); el.classList.add('pulso'); }
function numerosCarta(media, stats, cual) {      // cual: 'm' o la posición del número que ha cambiado, para el pulso
  texto('tMedia', media); stats.forEach((v, i) => texto('tV' + i, v)); ajustarStats();
  if (cual === 'm') pulso(document.getElementById('tMedia')); else if (cual != null) pulso(document.getElementById('tV' + cual));
}
function reposo(t) {      // la carta de frente y con el brillo quieto: para las miniaturas
  PAUSA = true; E.ry = E.rx = E.vx = E.vy = 0; E.lado = 0; E.hPuesto = -1; pintarGiro(); pintarBrillo(t || 1.3);
  return document.getElementById('frente').getBoundingClientRect();
}
let iniciada = false;
function iniciarMotor() {
  if (iniciada) return; iniciada = true;
  escena.style.perspective = P0.perspectiva + 'px';
  new ResizeObserver(medir).observe(escena);
}
window.CartaPyP = { mostrar: mostrarCarta, numeros: numerosCarta, voltear, reposo, iniciar: iniciarMotor, medir: () => medir(),
  pausa(b) { PAUSA = !!b; if (!b) { E.hPuesto = -1; seguir(); } } };

})();
