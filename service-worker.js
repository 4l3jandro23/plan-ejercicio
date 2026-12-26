/* Al cambiar el contenido de la app, sube este número:
   es lo que hace saltar el aviso de "hay una versión nueva". */
const CACHE_VERSION = 'plan-ejercicio-v92';

const APP_SHELL = [
  './',
  './index.html',
  './diseno.css',
  './fonts/instrument-sans.woff2',
  './fonts/instrument-serif.woff2',
  './fonts/fraunces-600.woff2',
  './rescate.js',
  './movimiento.js',
  './manifest.json',
  './fonts/jetbrains-mono-400.woff',
  './fonts/jetbrains-mono-700.woff',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-192-maskable.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './fotos/lescorts-jalon.jpg',
  './fotos/lescorts-laterales.jpg',
  './fotos/lescorts-biceps.jpg',
  './fotos/lescorts-plancha.jpg',
  './fotos/lescorts-prensa.jpg',
  './fotos/lescorts-hombros.jpg',
  './fotos/lescorts-femoral.jpg',
  './fotos/lescorts-pecho.jpg',
  './fotos/lescorts-remo.jpg',
  './fotos/lescorts-triceps.jpg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      /* cache:'reload' = pedirlo de verdad al servidor. Sin esto, el navegador
         podía dar el archivo viejo de su propia caché (GitHub la guarda 10 min)
         y la versión nueva se quedaba con el diseño anterior. */
      .then(cache => cache.addAll(APP_SHELL.map(u => new Request(u, { cache:'reload' }))))
      /* Sin skipWaiting aquí: la versión nueva espera a que toques "Actualizar"
         o a que abras la app desde cero. Antes se activaba sola y la página
         se recargaba en mitad de una sesión. */
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_VERSION).map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  // Solo se cachea lo de la propia app. Las peticiones a GitHub (la
  // sincronización) nunca pasan por la caché: una respuesta vieja pisaría
  // datos nuevos.
  if (new URL(event.request.url).origin !== self.location.origin) return;

  /* Lo guardado manda, y no se refresca archivo a archivo por detrás: así
     nunca se mezclan un index nuevo y un rescate.js viejo. Lo nuevo llega
     entero al subir CACHE_VERSION. */
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      if (response && response.ok) {
        const clone = response.clone();
        event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.put(event.request, clone)));
      }
      return response;
    }).catch(err => {
      /* Sin conexión y con algo raro en la dirección (?utm=…): la app, igual. */
      if (event.request.mode === 'navigate') return caches.match('./index.html');
      throw err;
    }))
  );
});
