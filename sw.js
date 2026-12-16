/* JERASI 2.4: only cache the main application and its own static assets.
   Never use the main HTML as an offline replacement for a test URL. */
'use strict';
const CACHE = 'jerasi-v2.4-intro-1';
const scope = new URL(self.registration.scope);
const url = name => new URL(name, scope).href;
const INDEX = url('index.html');
const SHELL = [INDEX, url('manifest.webmanifest'), url('jerasi-icon.png')];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(href => new Request(href, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('jerasi-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>JERASI · Offline</title><style>body{font-family:system-ui,sans-serif;max-width:600px;margin:55px auto;padding:20px;color:#483664}a{color:#634795}</style><h1>Sin conexión / Offline</h1><p>Esta página no está guardada. Abre la aplicación principal de JERASI o reconecta internet.</p><p>This page is not saved. Open the main JERASI app or reconnect to the internet.</p><a href="' + scope.href + '">Abrir JERASI / Open JERASI</a></html>',
    {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}}
  );
}

async function mainNavigation(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, {cache: 'no-store'});
    if (response.ok && !response.redirected && (response.headers.get('Content-Type') || '').includes('text/html')) {
      // A fresh successful main page is the only HTML kept for offline use.
      try { await cache.put(INDEX, response.clone()); } catch { /* still serve the online response */ }
    }
    return response;
  } catch {
    return (await cache.match(INDEX)) || offlinePage();
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const target = new URL(req.url);
  if (req.method !== 'GET' || target.origin !== scope.origin) return;
  if (!target.pathname.startsWith(scope.pathname)) return;

  if (req.mode === 'navigate') {
    if (target.pathname === scope.pathname || target.pathname === new URL(INDEX).pathname) {
      event.respondWith(mainNavigation(req));
    } else {
      // Test pages must not silently open a different version offline.
      event.respondWith(fetch(req).catch(offlinePage));
    }
    return;
  }

  if (SHELL.includes(target.href) && target.href !== INDEX) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(target.href);
      return hit || fetch(req);
    })());
  }
});
