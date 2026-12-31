/* 매장 운영 매니저 — PWA / 스토어용 서비스 워커 (초안 v1, 2026-12-31)
 * 범위: /store-manager/ (이 폴더 아래만 제어)
 * 전략:
 *   - 화면(내비게이션) 요청: 네트워크 우선 → 실패하면 캐시의 index.html (오프라인에서도 실행)
 *   - 같은 출처 정적 파일: 캐시 우선 + 백그라운드 갱신(stale-while-revalidate)
 *   - 다른 출처(CDN tailwindcss, Google Fonts, GA4 등)는 건드리지 않는다.
 * 저장 데이터는 localStorage(store_ops_manager_v1)에 있으므로 캐시 갱신이 기록을 지우지 않는다.
 * 주의: Tailwind CDN·웹폰트는 외부 출처라 오프라인에서는 HTML/아이콘만 뜨고 스타일 일부가 빠질 수 있다.
 */
const CACHE_PREFIX = 'store-manager-pwa-';
const CACHE = CACHE_PREFIX + 'v1';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './og-image.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(CORE.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;   // GA4·CDN·폰트 등 외부 요청은 그대로 통과

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => {
      const fresh = fetch(request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || fresh;
    })
  );
});
