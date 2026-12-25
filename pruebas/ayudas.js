const base = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const TIPOS = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.woff':'font/woff', '.woff2':'font/woff2'
};

/* Un servidor por prueba. Quedarse sin conexión es apagarlo de verdad, y
   publicar una versión nueva es cambiarle el número al service worker. */
class Servidor {
  constructor(){ this.version = ''; this.puerto = 0; }
  get url(){ return 'http://localhost:' + this.puerto + '/'; }
  async encender(){
    this.http = http.createServer((req, res) => {
      let ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if(ruta.endsWith('/')) ruta += 'index.html';
      const archivo = path.join(RAIZ, ruta);
      if(!archivo.startsWith(RAIZ + path.sep) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()){
        res.writeHead(404); res.end(); return;
      }
      let cuerpo = fs.readFileSync(archivo);
      if(this.version && ruta === '/service-worker.js'){
        cuerpo = cuerpo.toString().replace(/(CACHE_VERSION = '[^']+)'/, "$1" + this.version + "'");
      }
      res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream', 'Cache-Control':'no-cache' });
      res.end(cuerpo);
    });
    await new Promise((ok, ko) => { this.http.once('error', ko); this.http.listen(this.puerto, 'localhost', ok); });
    this.puerto = this.http.address().port;
  }
  async apagar(){
    if(!this.http) return;
    const s = this.http; this.http = null;
    s.closeAllConnections();
    await new Promise(ok => s.close(ok));
  }
}

const test = base.test.extend({
  servidor: async ({}, use) => {
    const s = new Servidor();
    await s.encender();
    await use(s);
    await s.apagar();
  }
});

/* Fecha fija, para que el resultado no dependa del día en que se ejecuten. */
const MIERCOLES = '2027-01-13T18:00:00+01:00';

/* Apunta todo lo que falle en la página: errores de código y archivos que no cargan. */
function vigilar(page){
  const fallos = [];
  page.on('pageerror', e => fallos.push('Error de código: ' + e.message));
  page.on('console', m => { if(m.type() === 'error') fallos.push('Consola: ' + m.text()); });
  page.on('response', r => { if(r.status() >= 400) fallos.push(r.status() + ' ' + r.url()); });
  return fallos;
}

async function recorrerPestanas(page, pestanas){
  await base.expect(page.locator('#tabnav button')).toHaveCount(pestanas.length);
  for(let i = 0; i < pestanas.length; i++){
    await page.locator('#tabnav button').nth(i).click();
    const panel = page.locator('#tab-' + pestanas[i]);
    await base.expect(panel).toBeVisible();
    base.expect((await panel.innerText()).trim().length, 'La pestaña «' + pestanas[i] + '» sale vacía').toBeGreaterThan(100);
  }
}

/* Espera a que la app haya terminado de guardarse en el dispositivo. */
async function instalada(page){
  await page.waitForFunction(() => navigator.serviceWorker.controller &&
    navigator.serviceWorker.controller.state === 'activated', null, { timeout: 30000 });
}

/* GitHub de mentira para la sincronización: guarda los gists en memoria.
   Nunca se llama al GitHub real ni hace falta ningún token. */
class GitHubFalso {
  constructor(){ this.gists = {}; this.n = 0; }
  async conectar(context){
    await context.route('https://api.github.com/**', async route => {
      const req = route.request(), id = new URL(req.url()).pathname.split('/')[2];
      const responder = (status, json) => route.fulfill({ status, json, headers: {
        'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'*, Authorization, Content-Type',
        'Access-Control-Allow-Methods':'GET, POST, PATCH, OPTIONS' } });
      if(req.method() === 'OPTIONS') return responder(200, {});
      if(req.method() === 'POST'){
        const g = { id:'falso' + (++this.n), files: req.postDataJSON().files };
        this.gists[g.id] = g;
        return responder(201, g);
      }
      if(!id) return responder(200, Object.values(this.gists));
      if(!this.gists[id]) return responder(404, {});
      if(req.method() === 'PATCH') Object.assign(this.gists[id].files, req.postDataJSON().files);
      return responder(200, this.gists[id]);
    });
  }
}

module.exports = { test, expect: base.expect, RAIZ, MIERCOLES, vigilar, recorrerPestanas, instalada, GitHubFalso };
