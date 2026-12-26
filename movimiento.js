/* ===================== MOVIMIENTO COMPARTIDO (dic. 2026) =====================
   El mismo archivo, idéntico, en plan-ejercicio y plan-alimentacion: si cambias
   uno, copia el otro. Reglas para que no maree:
   - todo responde a un toque, dura menos de medio segundo y se para solo;
   - lo que se mueve es la pieza que tocas, nunca la pantalla entera;
   - con «Reducir movimiento» en el móvil no se anima nada (SIN_MOV y mueve(),
     que están en index.html). Son adornos: si algo falla, la app sigue igual. */

/* Lo último que se ha tocado: de ahí nacen las pantallas que se abren. */
let tocado = null, tocadoCuando = 0;
document.addEventListener('click', e => { tocado = e.target; tocadoCuando = Date.now(); }, true);
function recienTocado(selector){
  if(!tocado || !tocado.closest || Date.now() - tocadoCuando > 700) return null;
  return tocado.closest(selector);
}
function enPantalla(r){ return r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }

/* ----- Barra de abajo: la pastilla viaja de un botón al otro ----- */
function muevePastilla(antes, ahora){
  const a = antes && antes.querySelector('.ic'), b = ahora && ahora.querySelector('.ic');
  if(!a || !b || a === b || SIN_MOV.matches || !b.animate) return;
  const dx = a.getBoundingClientRect().left - b.getBoundingClientRect().left;
  try{
    b.animate([
      { transform:'translateX(' + dx + 'px)' },
      { transform:'translateX(' + dx * .35 + 'px) scaleX(1.18)', offset:.4 },
      { transform:'none' }
    ], { duration:340, easing:'cubic-bezier(.3, .8, .3, 1)', pseudoElement:'::before' });
  }catch(e){}
  mueve(b.querySelector('.ic-v'), [{ transform:'scale(.82)' }, { transform:'scale(1.1)', offset:.6 }, { transform:'none' }], 340, 'ease-out');
}

/* ----- Entrada en cascada -----
   Solo lo que cabe en pantalla, y con tope: la última pieza sale antes de 0,2 s. */
function cascada(piezas, desde, ms){
  if(SIN_MOV.matches) return;
  const vistas = Array.prototype.filter.call(piezas, el => el.animate && enPantalla(el.getBoundingClientRect())).slice(0, 12);
  const pausa = Math.min(22, 180 / Math.max(1, vistas.length));
  vistas.forEach((el, i) => el.animate([{ opacity:.15, transform:desde }, { opacity:1, transform:'none' }],
    { duration:ms || 320, delay:i * pausa, easing:'cubic-bezier(.22, .8, .3, 1)', fill:'backwards' }));
}
/* Las rejillas de fichas entran ficha a ficha; el resto, bloque a bloque. */
function piezasDe(panel){
  const rejas = '.rec-grid, .maq-grid', lista = [];
  Array.prototype.forEach.call(panel.children, el => {
    if(el.matches(rejas) || el.querySelector(rejas)) lista.push.apply(lista, piezasDe(el));
    else lista.push(el);
  });
  return lista;
}
function entraPanel(panel, dx){
  if(panel) cascada(piezasDe(panel), dx ? 'translateX(' + dx + 'px)' : 'translateY(14px)');
}

/* ----- La foto que tocas vuela a su sitio en la ficha, y vuelve al cerrarla ----- */
let vuelo = null;       // la foto que está en el aire
let ultimoVuelo = null; // de dónde salió, para devolverla
function vuela(de, a, r0, r1, radio0, radio1, ms){
  if(vuelo) vuelo.fin();
  const c = de.cloneNode(true);
  c.removeAttribute('id');
  c.classList.add('foto-vuela');
  c.setAttribute('aria-hidden', 'true');
  document.body.appendChild(c);
  /* Se anima el tamaño y no la escala para que la foto se recorte bien en vez de
     deformarse. Es un solo elemento suelto: no obliga a recolocar la página. */
  const caja = (r, radio) => ({ left:r.left + 'px', top:r.top + 'px', width:r.width + 'px', height:r.height + 'px', borderRadius:radio });
  Object.assign(c.style, caja(r1, radio1));
  de.style.visibility = a.style.visibility = 'hidden';
  let hecho = false;
  const fin = () => {
    if(hecho) return; hecho = true;
    de.style.visibility = a.style.visibility = '';
    c.remove(); vuelo = null;
  };
  vuelo = { fin:fin };
  const anim = c.animate([caja(r0, radio0), caja(r1, radio1)], { duration:ms, easing:'cubic-bezier(.3, .75, .25, 1)', fill:'forwards' });
  /* La foto de verdad tiene que estar lista antes de quitar la que vuela. */
  anim.onfinish = () => { (a.decode ? a.decode().catch(() => {}) : Promise.resolve()).then(fin); };
  setTimeout(fin, ms + 400);
}
function fotoALaFicha(origen, destino){
  ultimoVuelo = null;
  if(!origen || !destino || SIN_MOV.matches || !origen.animate) return;
  if(origen.naturalWidth){
    destino.loading = 'eager';
    destino.style.aspectRatio = origen.naturalWidth + ' / ' + origen.naturalHeight;
  }
  const r0 = origen.getBoundingClientRect(), r1 = destino.getBoundingClientRect();
  if(!enPantalla(r0) || !enPantalla(r1)) return;
  ultimoVuelo = { origen:origen, destino:destino };
  vuela(origen, destino, r0, r1, '18px', getComputedStyle(destino).borderRadius, 380);
}
/* Al cerrar: solo si las dos se ven. Si has bajado leyendo, la ficha baja sin más. */
function fotoDeVuelta(){
  const v = ultimoVuelo; ultimoVuelo = null;
  if(vuelo) vuelo.fin();
  if(!v || SIN_MOV.matches || !v.origen.isConnected || !v.destino.isConnected) return;
  const r0 = v.destino.getBoundingClientRect(), r1 = v.origen.getBoundingClientRect();
  const hoja = v.destino.closest('.sheet-scroll, .ficha-scroll');
  if(!enPantalla(r0) || !enPantalla(r1) || (hoja && r0.top < hoja.getBoundingClientRect().top - 40)) return;
  vuela(v.destino, v.origen, r0, r1, getComputedStyle(v.destino).borderRadius, '18px', 300);
}

/* ----- El botón que tocas crece hasta ser la pantalla ----- */
function creceDesde(capa, boton){
  capa.classList.remove('crece');
  if(!boton || SIN_MOV.matches || !capa.animate) return;
  const r = boton.getBoundingClientRect();
  if(!enPantalla(r)) return;
  const e = getComputedStyle(boton), color = e.backgroundColor === 'rgba(0, 0, 0, 0)' ? '' : e.backgroundColor;
  capa.classList.add('crece');
  const W = capa.clientWidth, H = capa.clientHeight;
  capa.animate([
    { clipPath:'inset(' + r.top + 'px ' + (W - r.right) + 'px ' + (H - r.bottom) + 'px ' + r.left + 'px round 28px)' },
    { clipPath:'inset(0px 0px 0px 0px round 0px)' }
  ], { duration:400, easing:'cubic-bezier(.32, .72, 0, 1)' });
  const fondo = getComputedStyle(capa).backgroundColor;
  if(color) capa.animate([{ backgroundColor:color }, { backgroundColor:fondo }], { duration:300, easing:'ease-out' });
  Array.prototype.forEach.call(capa.children, el => el.animate([{ opacity:0 }, { opacity:1 }], { duration:240, delay:140, easing:'ease-out', fill:'backwards' }));
}

/* ----- Las hojas se cierran arrastrándolas hacia abajo desde su cabecera ----- */
document.addEventListener('pointerdown', e => {
  const cab = e.target.closest && e.target.closest('.sheet-top, .ficha-top');
  if(!cab || e.target.closest('button') || innerWidth >= 640) return;
  const hoja = cab.parentElement, y0 = e.clientY, t0 = Date.now();
  let dy = 0;
  const sigue = ev => {
    if(ev.pointerId !== e.pointerId) return;
    dy = Math.max(0, ev.clientY - y0);
    hoja.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
  };
  const suelta = ev => {
    if(ev.pointerId !== e.pointerId) return;
    document.removeEventListener('pointermove', sigue);
    document.removeEventListener('pointerup', suelta);
    document.removeEventListener('pointercancel', suelta);
    const rapido = dy > 30 && dy / (Date.now() - t0) > .6;
    if(ev.type === 'pointerup' && (dy > 110 || rapido)){
      /* Se queda donde está y baja desde ahí; abreCapa lo limpia al volver a abrir. */
      cab.querySelector('.sheet-x, .ficha-x').click();
      return;
    }
    hoja.style.transform = '';
    if(dy) mueve(hoja, [{ transform:'translateY(' + dy + 'px)' }, { transform:'none' }], 260);
  };
  document.addEventListener('pointermove', sigue);
  document.addEventListener('pointerup', suelta);
  document.addEventListener('pointercancel', suelta);
});
function hojaEnSuSitio(capa){
  const h = capa.querySelector('.sheet, .ficha');
  if(h) h.style.transform = '';
}

/* ----- Detalles ----- */
/* Un número que cambia entra desde arriba o desde abajo, como una rueda. */
function rueda(el, sube){
  mueve(el, [{ transform:'translateY(' + (sube ? 16 : -16) + 'px)', opacity:0 }, { transform:'none', opacity:1 }], 200, 'cubic-bezier(.2, .8, .3, 1)');
}
/* Puntitos que salen de una pieza y se apagan. Una vez, nunca en bucle. */
function chispas(el, n, radio){
  if(!el || SIN_MOV.matches || !el.animate) return;
  const r = el.getBoundingClientRect();
  if(!enPantalla(r)) return;
  const caja = document.createElement('div');
  caja.className = 'chispas';
  caja.style.left = r.left + r.width / 2 + 'px';
  caja.style.top = r.top + r.height / 2 + 'px';
  document.body.appendChild(caja);
  for(let i = 0; i < n; i++){
    const p = document.createElement('i'), ang = i / n * 2 * Math.PI + .3, d = radio * (i % 2 ? 1 : .72);
    caja.appendChild(p);
    p.animate([
      { transform:'translate(0, 0) scale(.4)', opacity:0 },
      { opacity:1, offset:.2 },
      { transform:'translate(' + Math.cos(ang) * d + 'px, ' + Math.sin(ang) * d + 'px) scale(1)', opacity:1, offset:.7 },
      { transform:'translate(' + Math.cos(ang) * d * 1.08 + 'px, ' + Math.sin(ang) * d * 1.08 + 'px) scale(0)', opacity:0 }
    ], { duration:560, easing:'cubic-bezier(.15, .7, .3, 1)', fill:'both' });
  }
  setTimeout(() => caja.remove(), 600);
}
/* Claro ↔ oscuro: el color nuevo se abre en círculo desde el botón. */
function temaEnCirculo(cambia){
  if(!document.startViewTransition || SIN_MOV.matches) return cambia();
  const b = recienTocado('button'), r = b && b.getBoundingClientRect();
  if(!r || !enPantalla(r)){ document.startViewTransition(cambia).ready.catch(() => {}); return; }
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const lejos = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const html = document.documentElement;
  html.classList.add('tema-circulo');
  const t = document.startViewTransition(cambia);
  t.ready.then(() => html.animate(
    { clipPath:['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + lejos + 'px at ' + x + 'px ' + y + 'px)'] },
    { duration:420, easing:'ease-in-out', pseudoElement:'::view-transition-new(root)' })).catch(() => {});
  t.finished.catch(() => {}).then(() => html.classList.remove('tema-circulo'));
}
