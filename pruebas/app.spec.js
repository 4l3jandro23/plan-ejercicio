const fs = require('fs');
const path = require('path');
const { test, expect, RAIZ, MIERCOLES, vigilar, recorrerPestanas, instalada, GitHubFalso } = require('./ayudas');

const PESTANAS = ['hoy', 'rutina', 'semana', 'guia'];
const HOY = '2027-01-13', MES = '2027-01';

const leer = (page, clave) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), clave);
const registro = page => leer(page, 'planEjercicioLog');
const medidas = page => leer(page, 'planEjercicioMedidas');

async function marcarHoy(page){
  await page.locator('#tabnav button').nth(0).click();
  await page.locator('#tab-hoy [onclick="marcar(\'reconocimiento\')"]').first().click();
}
async function apuntarCintura(page, cm){
  await page.evaluate(() => setVerTodo(true));   // las medidas solo salen con «Todo»
  await page.locator('#tabnav button').nth(2).click();
  await page.locator('#med-cintura').evaluate(el => { for(let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
  await page.locator('#med-cintura').fill(String(cm));
  await page.locator('#med-cintura').blur();
}

test.beforeEach(async ({ context }) => { await context.clock.setFixedTime(MIERCOLES); });

for(const [nombre, fecha] of [['un miércoles', MIERCOLES], ['un domingo', '2027-01-17T17:30:00+01:00'], ['un festivo', '2027-01-06T10:00:00+01:00']]){
  test('abre sin errores ' + nombre, async ({ context, page, servidor }) => {
    await context.clock.setFixedTime(fecha);
    const fallos = vigilar(page);
    await page.goto(servidor.url);
    await recorrerPestanas(page, PESTANAS);
    expect(fallos).toEqual([]);
  });
}

test('funciona sin conexión', async ({ context, page, servidor }) => {
  await page.goto(servidor.url);
  await instalada(page);
  await page.close();
  await servidor.apagar();

  const sinRed = await context.newPage();
  const fallos = vigilar(sinRed);
  await sinRed.goto(servidor.url);
  await recorrerPestanas(sinRed, PESTANAS);
  await marcarHoy(sinRed);
  expect(await registro(sinRed)).toEqual({ [HOY]:'reconocimiento' });

  const fotos = fs.readdirSync(path.join(RAIZ, 'fotos'));
  const faltan = await sinRed.evaluate(async lista => {
    const mal = [];
    for(const f of lista) await fetch('./fotos/' + f).then(r => { if(!r.ok) mal.push(f); }, () => mal.push(f));
    return mal;
  }, fotos);
  expect(faltan, 'Fotos que no se ven sin conexión').toEqual([]);
  expect(fallos).toEqual([]);
});

test('no pierde lo apuntado al cerrar y abrir', async ({ context, page, servidor }) => {
  await page.goto(servidor.url);
  await marcarHoy(page);
  await apuntarCintura(page, 100);
  await page.close();

  const otra = await context.newPage();
  await otra.goto(servidor.url);
  expect(await registro(otra)).toEqual({ [HOY]:'reconocimiento' });
  expect((await medidas(otra))[MES].cintura).toBe(100);
  await expect(otra.locator('#med-cintura')).toHaveValue('100');
});

test('recupera una sesión a medias', async ({ context, page, servidor }) => {
  await page.goto(servidor.url);
  await page.locator('[onclick="empezarSesion(\'minima\')"]:visible').first().click();
  await page.locator('#sesBody [onclick="finCalentar()"]').click();
  await page.locator('#sesBody [onclick="serieHecha()"]').click();
  await page.close();

  const otra = await context.newPage();
  await otra.goto(servidor.url);
  await expect(otra.locator('#sesBody')).toBeVisible();
  expect((await leer(otra, 'planEjercicioSesionActiva')).hechasPor).toEqual([1, 0, 0]);
});

test('al acabar, una frase con lo que ha ido a más', async ({ page, servidor }) => {
  await page.goto(servidor.url);
  const frase = (antes, hoy) => page.evaluate(([a, h]) => {
    localStorage.setItem('planEjercicioEntrenos', JSON.stringify({ '2027-01-11': a }));
    return fraseEntreno(h, '2027-01-13');
  }, [antes, hoy]);
  const ej = (id, kg, r) => ({ id, s: 3, kg, r });
  const base = { ej: [ej('prensa', 40, [12, 12, 12]), ej('remo', 10, [10, 10, 10])] };
  expect(await frase(base, { ej: [ej('prensa', 45, [10, 10, 10])] })).toBe('Hoy has subido en prensa: de 40 a 45 kg.');
  expect(await frase(base, { ej: [ej('prensa', 45, [10, 10, 10]), ej('remo', 12.5, [10, 10, 10])] })).toBe('Hoy has subido en prensa y remo.');
  expect(await frase(base, { ej: [ej('prensa', 40, [13, 12, 12])] })).toBe('Hoy te han salido más repeticiones en prensa.');
  expect(await frase(base, base)).toBe('Hoy has mantenido todos tus pesos: así se conserva el músculo.');
  /* Un día flojo no se menciona como tal. */
  expect(await frase(base, { ej: [ej('prensa', 30, [8, 8, 8])] })).toBe('Hoy has hecho un ejercicio, y cuenta.');
  expect(await frase({ cinta: 30, inc: 6, vel: 5 }, { ej: [], cinta: 30, inc: 9, vel: 5.5 })).toBe('Hoy has andado con más cuesta: al 9 %.');
  expect(await frase(null, { ej: [], cinta: 20 })).toBe('Hoy has andado 20 minutos en cuesta.');
});

test('tras un parón, la vuelta va de una, dos y tres sesiones', async ({ context, page, servidor }) => {
  await page.goto(servidor.url);
  const dia = async (fecha, log) => {
    await context.clock.setFixedTime(fecha + 'T18:00:00+01:00');
    await page.evaluate(l => localStorage.setItem('planEjercicioLog', JSON.stringify(l)), log);
    await page.reload();
    return page.evaluate(() => { const p = planVuelta(); return p && [p.semana, p.meta, p.hechas]; });
  };
  const antes = { '2026-11-02':'fuerza' }, una = { ...antes, '2026-11-19':'minima' };
  const dos = { ...una, '2026-11-23':'minima', '2026-11-27':'fuerza' };
  expect(await dia('2026-11-18', antes)).toEqual([1, 1, 0]);
  await expect(page.locator('#hoyMedir')).toContainText('vuelta suave');
  expect(await dia('2026-11-19', antes)).toEqual([1, 1, 0]);      // jueves libre: también vale
  await expect(page.locator('#hoyMedir [onclick="empezarSuave()"]')).toBeVisible();
  expect(await dia('2026-11-20', una)).toEqual([1, 1, 1]);
  await expect(page.locator('#hoyHero')).toContainText('Esta semana ya está');
  expect(await dia('2026-11-23', una)).toEqual([2, 2, 0]);
  expect(await dia('2026-11-28', dos)).toEqual([2, 2, 2]);
  expect(await dia('2026-11-30', dos)).toBeNull();
  expect(await dia('2026-11-06', antes)).toBeNull();              // sin parón no hay nada que retomar
});

test('la primera vuelta puede ser solo cinta, 25 minutos seguidos', async ({ context, page, servidor }) => {
  await context.clock.setFixedTime('2026-11-18T18:00:00+01:00');
  await page.goto(servidor.url);
  await page.evaluate(() => localStorage.setItem('planEjercicioLog', JSON.stringify({ '2026-11-02':'fuerza' })));
  await page.reload();
  await page.locator('#hoyMedir [onclick="empezarCintaSuave()"]').click();
  await expect(page.locator('#sesCuenta')).toContainText('25 minutos');
  await expect(page.locator('#ringTxt')).toHaveText('25:00');
  await expect(page.locator('#cintaFase')).toContainText('hasta el minuto 5');

  /* A medias, se cierra la app y sigue por donde iba. */
  await page.close();
  await context.clock.setFixedTime('2026-11-18T18:10:00+01:00');
  const otra = await context.newPage();
  await otra.goto(servidor.url);
  await expect(otra.locator('#ringTxt')).toHaveText('15:00');
  await context.clock.setFixedTime('2026-11-18T18:25:01+01:00');
  await otra.locator('#sesBody [onclick="terminarCinta()"]').click();
  expect(await registro(otra)).toEqual({ '2026-11-02':'fuerza', '2026-11-18':'cinta' });
  expect((await leer(otra, 'planEjercicioEntrenos'))['2026-11-18'].cinta).toBe(25);
  expect(await otra.evaluate(() => { const p = planVuelta(); return [p.semana, p.meta, p.hechas]; })).toEqual([1, 1, 1]);

  /* La cinta de siempre sigue siendo en dos tandas de 15. */
  await otra.evaluate(() => empezarCinta());
  await expect(otra.locator('#sesCuenta')).toContainText('Tanda 1 de 2');
  await expect(otra.locator('#ringTxt')).toHaveText('15:00');
});

test('el lunes, el check-in habla de la semana que ha terminado', async ({ context, page, servidor }) => {
  await context.clock.setFixedTime('2027-01-11T18:45:00+01:00');
  await page.goto(servidor.url);
  await page.evaluate(() => localStorage.setItem('planEjercicioLog', JSON.stringify({ '2027-01-08':'fuerza' })));
  await page.reload();
  const texto = await page.evaluate(() => { setCheck('energia', 'normal'); return textoSemana(); });
  expect(texto).toContain('4 de enero al 10 de enero');
  expect(texto).toContain('viernes 8');
  expect(texto).toContain('Energía: normal');
  expect(Object.keys(await leer(page, 'planEjercicioCheckins'))).toEqual(['2027-W01']);
  await context.clock.setFixedTime(MIERCOLES);
  await page.reload();
  expect(await page.evaluate(() => textoSemana())).toContain('11 de enero al 17 de enero');
});

test('esconde lo que casi no se usa y con «Todo» vuelve', async ({ page, servidor }) => {
  await page.goto(servidor.url);
  await page.locator('#tabnav button').nth(3).click();
  const escondidos = page.locator('.tabpanel.active .poco-uso');
  expect(await escondidos.count()).toBeGreaterThan(0);
  for(const e of await escondidos.all()) await expect(e).toBeHidden();
  await page.evaluate(() => setVerTodo(true));
  await page.reload();
  await page.locator('#tabnav button').nth(3).click();
  await expect(escondidos.first()).toBeVisible();
});

test('no pierde datos al llegar una versión nueva', async ({ context, page, servidor }) => {
  await page.goto(servidor.url);
  await instalada(page);
  await marcarHoy(page);
  await page.close();

  servidor.version = '-nueva';
  const otra = await context.newPage();
  await expect(async () => {
    await otra.goto(servidor.url);
    await expect.poll(() => otra.evaluate(async () => (await caches.keys()).join()), { timeout: 5000 }).toMatch(/^[^,]+-nueva$/);
  }).toPass({ timeout: 40000 });
  /* Al ponerse la versión nueva la app se recarga sola, y puede pillar a la lectura
     a medias: se abre otra vez y se mira con la nueva ya puesta. */
  await expect(async () => {
    await otra.goto(servidor.url);
    expect(await registro(otra)).toEqual({ [HOY]:'reconocimiento' });
  }).toPass({ timeout: 15000 });
});

test('la copia se descarga y se restaura entera', async ({ browser, page, servidor }) => {
  await page.goto(servidor.url);
  await marcarHoy(page);
  await apuntarCintura(page, 100);
  /* Sin recargar, para que la app no intente usar este token inventado. */
  await page.evaluate(() => localStorage.setItem('planEjercicioGhToken', 'token-inventado'));
  const descarga = page.waitForEvent('download');
  await page.evaluate(() => exportarDatos());
  const archivo = await (await descarga).path();
  expect(fs.readFileSync(archivo, 'utf8')).not.toContain('token-inventado');

  const nuevo = await browser.newContext();
  await nuevo.clock.setFixedTime(MIERCOLES);
  const otra = await nuevo.newPage();
  await otra.goto(servidor.url);
  /* Restaurar suma: lo que ya hay en este dispositivo se queda. */
  await otra.evaluate(() => marcarDia('2027-01-11', 'cinta'));
  await otra.locator('#inpImport').setInputFiles({ name:'copia.json', mimeType:'application/json', buffer: fs.readFileSync(archivo) });
  await expect.poll(() => registro(otra)).toEqual({ '2027-01-11':'cinta', [HOY]:'reconocimiento' });
  expect((await medidas(otra))[MES].cintura).toBe(100);
  await nuevo.close();
});

test('móvil y ordenador juntan sus datos sin perder nada', async ({ browser, servidor }) => {
  const github = new GitHubFalso();
  const abrir = async () => {
    /* Sin service worker: así todas las llamadas a GitHub pasan por el de mentira. */
    const c = await browser.newContext({ serviceWorkers:'block' });
    await c.clock.setFixedTime(MIERCOLES);
    await github.conectar(c);
    const p = await c.newPage();
    await p.goto(servidor.url);
    return p;
  };
  const conectar = async p => {
    await p.evaluate(() => { renderSyncEstado(); document.getElementById('inpToken').value = 'token-inventado'; return conectarSync(); });
    expect(await p.evaluate(() => localStorage.getItem('planEjercicioSyncError'))).toBe('');
  };
  const movil = await abrir(), pc = await abrir();
  await marcarHoy(movil);
  await apuntarCintura(pc, 100);

  await conectar(movil);
  await conectar(pc);
  await movil.evaluate(() => sincronizarAhora());
  for(const p of [movil, pc]){
    expect(await registro(p)).toEqual({ [HOY]:'reconocimiento' });
    expect((await medidas(p))[MES].cintura).toBe(100);
  }

  /* Borrar en uno también cuenta: no reaparece al abrir el otro. */
  await movil.context().clock.setFixedTime('2027-01-13T18:05:00+01:00');
  await movil.evaluate(() => { desmarcar(); return sincronizarAhora(); });
  await pc.evaluate(() => sincronizarAhora());
  await movil.evaluate(() => sincronizarAhora());
  for(const p of [movil, pc]){
    expect(await registro(p)).toEqual({});
    expect((await medidas(p))[MES].cintura).toBe(100);
  }
  await movil.context().close();
  await pc.context().close();
});

test('las animaciones no dejan nada a medias', async ({ page, servidor }) => {
  const fallos = vigilar(page);
  await page.goto(servidor.url);
  await page.locator('#tabnav button').nth(1).click();
  const foto = page.locator('.maq-img.con-foto').nth(1);
  await foto.click();
  await expect(page.locator('#sheetScroll .ficha-img')).toBeVisible();
  await expect(page.locator('.foto-vuela')).toHaveCount(0);
  await page.locator('.sheet-x').click();
  await expect(page.locator('#sheetBack')).toBeHidden();
  await expect(page.locator('.foto-vuela')).toHaveCount(0);
  await expect(foto).toBeVisible();

  /* Y la hoja se cierra arrastrándola hacia abajo, y vuelve a abrirse en su sitio. */
  await foto.click();
  await expect(page.locator('.foto-vuela')).toHaveCount(0);
  const cab = await page.locator('.sheet-top').boundingBox();
  await page.mouse.move(cab.x + 150, cab.y + 20);
  await page.mouse.down();
  await page.mouse.move(cab.x + 150, cab.y + 220, { steps:5 });
  await page.mouse.up();
  await expect(page.locator('#sheetBack')).toBeHidden();
  await foto.click();
  await expect(page.locator('#sheetScroll .ficha-img')).toBeVisible();
  expect(await page.locator('.sheet').evaluate(e => e.style.transform)).toBe('');
  expect(fallos).toEqual([]);
});

test('con «Reducir movimiento» no se anima nada', async ({ page, servidor }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto(servidor.url);
  await page.locator('#tabnav button').nth(1).click();
  await page.locator('.maq-img.con-foto').first().click();
  expect(await page.locator('.foto-vuela, .chispas').count()).toBe(0);
  await expect(page.locator('#sheetScroll .ficha-img')).toBeVisible();
});
