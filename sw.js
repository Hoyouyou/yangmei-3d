'use strict';

const scope = new URL(self.registration.scope);
const cachePrefix = `yangmei-field-map:${scope.pathname}:`;
const cacheName = `${cachePrefix}v2`;
const home = new URL('./index.html', scope);
const assets = [
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable.png',
  './assets/audio/chapter-1.mp3',
  './assets/audio/chapter-2.mp3',
  './assets/audio/chapter-3.mp3',
  './assets/audio/chapter-4.mp3',
  './assets/audio/chapter-5.mp3',
  './vendor/three.min.js',
  './js/geodata.js',
  './js/imagery.js',
  './js/scene.js',
  './js/lessons.js',
  './js/app.js'
].map(path => new URL(path, scope).href);
const assetURLs = new Set(assets);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function byteRange(cached, range) {
  const content = await cached.arrayBuffer();
  const length = content.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const invalid = () => new Response(null, {
    status: 416,
    headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${length}` }
  });
  if (!match || (!match[1] && !match[2])) return invalid();

  const suffix = !match[1];
  const start = suffix ? Math.max(0, length - Number(match[2])) : Number(match[1]);
  const end = suffix || !match[2] ? length - 1 : Math.min(length - 1, Number(match[2]));
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= length) return invalid();

  return new Response(content.slice(start, end + 1), {
    status: 206,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Type': cached.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${length}`
    }
  });
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const isHome = event.request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === home.pathname);
  const key = isHome ? home.href : url.href;
  if (!assetURLs.has(key)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(key);
    if (!cached) return fetch(event.request);
    const range = event.request.headers.get('Range');
    return range && url.pathname.endsWith('.mp3') ? byteRange(cached, range) : cached;
  })());
});
