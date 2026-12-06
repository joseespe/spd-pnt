// Funcionamiento sin conexión: se intenta la red (para recibir actualizaciones) y, si falla, se usa la copia guardada.
// Aquí solo se guardan los archivos de la aplicación; los datos de pacientes nunca pasan por este archivo.
const CACHE = 'spd-pnt-v1';
const ARCHIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'iconos/icono.svg', 'iconos/icono-192.png', 'iconos/icono-512.png',
  'js/app.js', 'js/util.js', 'js/db.js', 'js/gs1.js', 'js/pnt.js', 'js/auth.js', 'js/modelo.js', 'js/impresion.js',
  'js/vistas/inicio.js', 'js/vistas/pacientes.js', 'js/vistas/spd.js', 'js/vistas/trazabilidad.js',
  'js/vistas/centros.js', 'js/vistas/instalaciones.js', 'js/vistas/ajustes.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
