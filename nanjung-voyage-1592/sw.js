/* 대항해 1592 : 난중항해일기 — PWA / 스토어용 서비스 워커 (v1: 첫 배포 2026-12-27)
 * 범위: /nanjung-voyage-1592/ (이 폴더 아래만 제어)
 * 전략: 화면(내비게이션)은 네트워크 우선 + 캐시 대체(오프라인에서도 실행),
 *       같은 출처 정적 파일은 캐시 우선 + 백그라운드 갱신.
 * 게임 상태는 localStorage(imjin_hanghaerok_v5)에 있으므로 캐시 갱신이 저장 데이터를 지우지 않는다.
 */
const CACHE = 'nanjung-voyage-1592-pwa-v2';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(CORE.map((url) => cache.add(url).catch(() => null)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('nanjung-voyage-1592-pwa-') && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;       // GA4 등 외부 요청은 손대지 않는다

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
