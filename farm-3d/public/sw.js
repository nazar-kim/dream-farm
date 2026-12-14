const CACHE_PREFIX = 'dream-farm-';
const CACHE_NAME = '__DREAM_FARM_CACHE_NAME__';
const PRECACHE_ASSETS = /*__PRECACHE_ASSETS__*/ [
    './',
    './index.html',
    './manifest.webmanifest',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './icons/apple-touch-icon.png',
    './icons/favicon-64.png',
    './draco/draco_decoder.js',
    './draco/draco_decoder.wasm',
    './draco/draco_encoder.js',
    './draco/draco_wasm_wrapper.js'
];

const IS_PROD_BUILD = !CACHE_NAME.startsWith('__');

function resolveScopeUrl(relPath) {
    return new URL(relPath, self.registration.scope).toString();
}

self.addEventListener('install', (event) => {
    self.skipWaiting();
    if (!IS_PROD_BUILD) return;

    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        const urls = PRECACHE_ASSETS.map(resolveScopeUrl);
        await cache.addAll(urls);
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys
                .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
                .map((key) => caches.delete(key))
        );
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (!url.href.startsWith(self.registration.scope)) return;

    // Vite 개발 서버(HMR) 요청은 서비스 워커 캐시에서 제외
    if (!IS_PROD_BUILD || url.pathname.includes('/@') || url.pathname.includes('/node_modules/') || url.pathname.includes('/src/')) {
        return;
    }

    // 페이지 내비게이션: 네트워크 우선 + 오프라인 시 캐시된 index.html 반환
    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_NAME);
            const indexKey = resolveScopeUrl('./index.html');
            try {
                const netRes = await fetch(req);
                if (netRes && netRes.ok && netRes.type === 'basic') {
                    cache.put(indexKey, netRes.clone());
                }
                return netRes;
            } catch {
                return (await cache.match(indexKey)) || (await cache.match(resolveScopeUrl('./')));
            }
        })());
        return;
    }

    // Vite 해시 번들(./assets/*): 캐시 우선
    if (url.pathname.includes('/assets/')) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_NAME);
            const cached = await cache.match(req);
            if (cached) return cached;
            const netRes = await fetch(req);
            if (netRes && netRes.ok && netRes.type === 'basic') {
                cache.put(req, netRes.clone());
            }
            return netRes;
        })());
        return;
    }

    // 정적 리소스(아이콘, Draco, 매니페스트 등): Stale-While-Revalidate
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(req);
        const fetchPromise = fetch(req)
            .then((netRes) => {
                if (netRes && netRes.ok && netRes.type === 'basic') {
                    cache.put(req, netRes.clone());
                }
                return netRes;
            })
            .catch(() => null);

        if (cached) {
            event.waitUntil(fetchPromise);
            return cached;
        }
        return (await fetchPromise) || Response.error();
    })());
});
