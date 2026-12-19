// 앱 화면 파일만 저장해 두고(끊겨도 열리게), 기록은 늘 서버에서 새로 받아요.
// 화면 파일을 고칠 때마다 VERSION 을 올리면 폰의 앱도 새 버전으로 바뀌어요.
const VERSION = 'movplay-v1.45.2';
const SHELL = ['./', './index.html', './sb.js', './config.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;   // Supabase·글꼴 요청은 건드리지 않아요
  // 네트워크 먼저(새 버전 반영), 끊기면 저장해 둔 것
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
  );
});
