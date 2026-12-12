/* Service worker: πλήρως offline παιχνίδι (όλα τα assets είναι τοπικά).
   Ανέβασε το CACHE version σε κάθε deploy με αλλαγές. */
const CACHE = 'hagia-sophia-story-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './audio/irene-done.mp3',
  './audio/irene-intro.mp3',
  './audio/irene-quiz.mp3',
  './audio/irene-right1.mp3',
  './audio/irene-right2.mp3',
  './audio/irene-wrong1.mp3',
  './audio/irene-wrong2.mp3',
  './audio/justinian.mp3',
  './audio/leon-00-intro.mp3',
  './audio/leon-01-demes.mp3',
  './audio/leon-02-hippodrome.mp3',
  './audio/leon-03-fire.mp3',
  './audio/leon-04-hypatius.mp3',
  './audio/leon-05-palace.mp3',
  './audio/leon-06-aftermath.mp3',
  './audio/leon-07-architects.mp3',
  './audio/leon-08-style.mp3',
  './audio/leon-09-building.mp3',
  './audio/leon-10-inauguration.mp3',
  './audio/leon-11-epilogue.mp3',
  './audio/sfx-build.mp3',
  './audio/sfx-choir.mp3',
  './audio/sfx-crowd.mp3',
  './audio/sfx-fire.mp3',
  './audio/sfx-tile.mp3',
  './audio/theodora.mp3',
  './img/scene-aftermath.jpg',
  './img/scene-architects.jpg',
  './img/scene-building.jpg',
  './img/scene-dome.jpg',
  './img/scene-fire.jpg',
  './img/scene-hippodrome.jpg',
  './img/scene-intro.jpg',
  './img/scene-palace.jpg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  if (req.headers.has('range')) {
    // Safari/iOS ζητά Range για ήχο: απαντάμε 206 από την cache
    e.respondWith(caches.match(req.url).then(hit => {
      if (!hit) return fetch(req);
      return hit.arrayBuffer().then(buf => {
        const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range')) || [];
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), buf.byteLength - 1) : buf.byteLength - 1;
        return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content',
          headers: { 'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': 'bytes ' + start + '-' + end + '/' + buf.byteLength, 'Content-Length': String(end - start + 1) } });
      });
    }));
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }))
  );
});
