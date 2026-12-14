import { defineConfig, type Plugin } from 'vite';

// One stamp per build (UTC, yyyymmddhhmmss). The game sees it as __BUILD_ID__ and
// the service worker names its cache after it, so every deploy gets a fresh cache.
const buildId = new Date().toISOString().replace(/\D/g, '').slice(0, 14);

// Vite's default build.assetsDir. Do not give this folder a long-lived Cache-Control
// in vercel.json: Vercel applies header rules to 404s too, and a missing hashed file
// would then be remembered as "not found" for a year. The worker's cache is what
// makes repeat visits instant.
const ASSETS_DIR = 'assets';

// Files from public/ worth having offline. They are precached one at a time with
// failures ignored, so a file that is missing from a deploy can never break the install.
const OPTIONAL_PRECACHE = [
  '/manifest.webmanifest',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
];

// The worker's logic, shipped as-is. Deliberately old-fashioned JavaScript (no
// async/await) so it parses on every browser that has service workers at all.
// Keep this text free of backticks, backslashes and dollar-brace: it sits inside a
// template literal and must come out exactly as written.
const SW_BODY = `
var CACHE = 'hillrun-' + BUILD_ID;
var SHELL = '/';
var NAV_TIMEOUT_MS = 3000;
// "Static file" is decided by extension, so a future API-style URL is never cached by accident.
var STATIC_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'ico', 'woff', 'woff2', 'ttf', 'webmanifest'];

// Why it is safe for a new worker to take over at once (skipWaiting + clients.claim):
// the HTML is network-first and assets are content-hashed, and the game loads all of
// its JS at start (no lazy chunks), so a page that is already open keeps working. It
// never has to ask the new worker for a file from the old build.

function isHtml(res) {
  return (res.headers.get('content-type') || '').indexOf('text/html') !== -1;
}

function isAsset(path) {
  return path.indexOf(ASSET_PREFIX) === 0;
}

function isStaticFile(path) {
  var dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') && STATIC_EXT.indexOf(path.slice(dot + 1).toLowerCase()) !== -1;
}

// Only genuine same-origin files are kept. An HTML answer for a script or an image
// (a Wi-Fi login page, a "not found" page) would otherwise be served from cache forever.
function isStorable(res) {
  return res.ok && res.type === 'basic' && !isHtml(res);
}

function precache(cache, url) {
  var isShell = url === SHELL;
  // A hashed asset that an older Hill Run cache already holds is byte-identical:
  // copy it across instead of downloading it again. This is what keeps a game-code
  // update from re-fetching Phaser.
  var reuse = isAsset(url) ? caches.match(url, { ignoreVary: true }) : Promise.resolve(undefined);
  return reuse.then(function (held) {
    if (held) return cache.put(url, held);
    // The shell must be the freshly deployed HTML, never an HTTP-cached copy.
    return fetch(new Request(url, { cache: isShell ? 'reload' : 'default' })).then(function (res) {
      var good = isShell ? res.ok && isHtml(res) : isStorable(res);
      if (!good) throw new Error('precache failed: ' + url + ' (' + res.status + ')');
      // A response that followed a redirect cannot answer a navigation, so store a clean copy.
      if (!res.redirected) return cache.put(url, res);
      return res.blob().then(function (body) {
        return cache.put(url, new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }));
      });
    });
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(REQUIRED.map(function (url) {
        return precache(cache, url);
      })).then(function () {
        return Promise.all(OPTIONAL.map(function (url) {
          return precache(cache, url).catch(function () {});
        }));
      });
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        return name.indexOf('hillrun-') === 0 && name !== CACHE ? caches.delete(name) : undefined;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function fromCache(key) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(key, { ignoreVary: true });
  }).catch(function () {
    return undefined;
  });
}

function fetchAndStore(event, req) {
  return fetch(req).then(function (res) {
    if (isStorable(res)) {
      var copy = res.clone();
      event.waitUntil(caches.open(CACHE).then(function (cache) {
        return cache.put(req, copy);
      }).catch(function () {}));
    }
    return res;
  });
}

// Navigation: the network wins if it answers in time, otherwise the precached shell
// opens the game. The shell is never overwritten here: it has to stay in step with
// the assets precached beside it, or an offline launch could point at files we lack.
function shellNetworkFirst(req) {
  return fromCache(SHELL).then(function (shell) {
    if (!shell) return fetch(req);
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        resolve(shell);
      }, NAV_TIMEOUT_MS);
      fetch(req).then(function (res) {
        clearTimeout(timer);
        // A server error is as good as no signal. Anything else (redirects included) passes through.
        resolve(res.status >= 500 ? shell : res);
      }, function () {
        clearTimeout(timer);
        resolve(shell);
      });
    });
  });
}

function cacheFirst(event, req) {
  return fromCache(req).then(function (hit) {
    return hit || fetchAndStore(event, req);
  });
}

function staleWhileRevalidate(event, req) {
  return fromCache(req).then(function (hit) {
    var fresh = fetchAndStore(event, req);
    if (!hit) return fresh;
    event.waitUntil(fresh.catch(function () {}));
    return hit;
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var path = url.pathname;
  // Vercel analytics, anything API-shaped and the worker script itself always go straight to the network.
  if (path.indexOf('/_vercel/') === 0 || path.indexOf('/api/') === 0 || path === '/sw.js') return;
  if (req.headers.has('range')) return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  if (req.mode === 'navigate') {
    // The query string (challenge links, utm_source=pwa) is ignored: every "/" is the same shell.
    if (path === '/' || path === '/index.html') event.respondWith(shellNetworkFirst(req));
    return;
  }
  if (isAsset(path)) {
    event.respondWith(cacheFirst(event, req));
  } else if (isStaticFile(path)) {
    event.respondWith(staleWhileRevalidate(event, req));
  }
});
`;

function serviceWorkerSource(required: string[]): string {
  return [
    '/* Hill Run service worker. Generated by vite.config.ts on every build: edit it there, not here. */',
    `var BUILD_ID = ${JSON.stringify(buildId)};`,
    `var ASSET_PREFIX = ${JSON.stringify(`/${ASSETS_DIR}/`)};`,
    '// Needed to start the game. If any of these fails to download, the install fails and the browser retries it later.',
    `var REQUIRED = ${JSON.stringify(required)};`,
    '// Nice to have. Fetched one by one, failures ignored.',
    `var OPTIONAL = ${JSON.stringify(OPTIONAL_PRECACHE)};`,
    SW_BODY,
  ].join('\n');
}

/**
 * Emits /sw.js with the list of built files baked in. Zero dependencies on purpose
 * (no vite-plugin-pwa, no workbox): the whole worker is the text above.
 */
function hillRunServiceWorker(): Plugin {
  return {
    name: 'hillrun-service-worker',
    apply: 'build',
    // After Vite's own plugins, so the CSS file is already in the bundle.
    enforce: 'post',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter(file => file.startsWith(`${ASSETS_DIR}/`) && !file.endsWith('.map'))
        .map(file => `/${file}`)
        .sort();
      this.emitFile({
        type: 'asset',
        // A bare file name lands in the root of dist/, so the worker is served as
        // /sw.js and its scope is the whole site.
        fileName: 'sw.js',
        source: serviceWorkerSource(['/', ...assets]),
      });
    },
  };
}

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [hillRunServiceWorker()],
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        // Phaser is most of the download and only changes on an engine upgrade. In its
        // own chunk its hashed file name survives a game-code deploy, so returning
        // players keep the copy they already have.
        manualChunks(id) {
          if (id.includes('/node_modules/phaser/')) return 'phaser';
        },
      },
    },
  },
});
