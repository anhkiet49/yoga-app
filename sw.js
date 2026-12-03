// Lưu app vào máy để chạy offline; khi có mạng luôn lấy bản mới nhất
const CACHE = 'yoga-v1.7.1';
const FILES = ['./', './index.html', './app.js', './fonts.css', './manifest.webmanifest', './lib/xlsx.min.js', './lib/qrcode.js', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // không chặn lệnh đồng bộ Google
  const isLib = u.pathname.includes('/lib/') || u.pathname.includes('/fonts/') || u.pathname.endsWith('.png');
  if (isLib) { // thư viện, ảnh: lấy trong máy cho nhanh
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; })));
    return;
  }
  // trang, mã app: ưu tiên mạng (tối đa 3 giây), mất mạng thì dùng bản trong máy
  e.respondWith(new Promise(resolve => {
    let done = false;
    const fallback = () => caches.match(e.request, { ignoreSearch: true }).then(hit => { if (!done && hit) { done = true; resolve(hit); } });
    const timer = setTimeout(fallback, 3000);
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      clearTimeout(timer);
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
      if (!done) { done = true; resolve(r); }
    }).catch(() => { clearTimeout(timer); caches.match(e.request, { ignoreSearch: true }).then(hit => { if (!done) { done = true; resolve(hit || Response.error()); } }); });
  }));
});
