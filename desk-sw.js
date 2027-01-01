/* 한마음 데스크 — 서비스 워커 (2026-09-18 · 1단계: 껍데기만 캐시 · 2단계: 웹 푸시)
   껍데기(desk.html · 글씨체 · 아이콘)는 캐시해서 전파가 약해도 열리게 하고, 자료(뒷단·desk-org.json)는 늘 새로 받는다. */
var 이름 = 'desk-v110';   // desk.html 을 고쳐 올릴 때마다 숫자를 올린다 — 안 올리면 폰은 옛 화면을 계속 연다(09-18)
var 내것 = 'desk-self';   // 이 기기 주인의 자기 열쇠·뒷단 주소(desk.html 이 열릴 때마다 ./_self 에 둔다) — 판이 바뀌어도 안 지운다
var 껍데기 = ['./desk.html', './desk.webmanifest', './desk-192.png', './boss-192.png', './paperlogy-4.woff2', './paperlogy-7.woff2'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(이름).then(function (c) { return c.addAll(껍데기); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== 이름 && k !== 내것; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;           // 다른 origin(앱스 스크립트)은 안 건드린다
  if (u.pathname.endsWith('desk-org.json')) return;                                   // 설정은 늘 새로
  // 뒷단이 같은 origin 일 때(GN — 워커가 앱도 뒷단도 낸다) ?p=desk 같은 자료 요청이 캐시에 앉아 옛 대화가 보였다(2026-09-21 유니스 「보낸 게 없어져」).
  // 캐시는 껍데기(글씨체·아이콘·매니페스트)만 — 물음표가 붙은 요청과 그 밖의 경로는 늘 네트워크
  if (u.search || !/\.(png|woff2|webmanifest|svg|ico)$/.test(u.pathname)) {
    if (!(u.pathname.endsWith('desk.html') || e.request.mode === 'navigate')) return;
  }
  if (u.pathname.endsWith('desk.html') || e.request.mode === 'navigate') {              // 화면은 네트워크 먼저 — 고쳐 올린 것이 바로 보이게. 전파가 없으면 캐시
    e.respondWith(fetch(e.request).then(function (res) { var 사본 = res.clone(); caches.open(이름).then(function (c) { c.put(e.request, 사본); }); return res; }).catch(function () { return caches.match(e.request); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request).then(function (res) { var 사본 = res.clone(); caches.open(이름).then(function (c) { c.put(e.request, 사본); }); return res; }); }));
});
/* 공유로 받기(2026-12-26 원장님 「공유 목록에 한마음 앱」) — 캡처·링크 화면의 「공유 → 한마음」(manifest share_target · 홈 화면에 설치한 앱만 목록에 뜸).
   POST ./share 만 가로채 그림 한 장은 캐시 'desk-share' 의 ./_share_photo, 글·링크는 ./_share_text 에 두고 대화 탭으로 연다. 보내는 것은 화면에서 확인한 뒤. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'POST' || !/\/share$/.test(new URL(e.request.url).pathname)) return;
  e.respondWith((async function () {
    try {
      var f = await e.request.formData(); var 그림 = f.getAll('photo').find(function (x) { return x && x.size; });
      var 글 = ['title', 'text', 'url'].map(function (k) { var v = f.get(k); return typeof v === 'string' ? v.trim() : ''; }).filter(Boolean).join('\n').slice(0, 5000);
      var c = await caches.open('desk-share');
      if (그림) await c.put('./_share_photo', new Response(그림, { headers: { 'content-type': 그림.type || 'image/jpeg' } }));
      if (글) await c.put('./_share_text', new Response(글));
    } catch (x) {}
    return Response.redirect(new URL('./desk.html?tab=chat&shared=1', self.registration.scope).href, 303);
  })());
});
/* 2단계 — 웹 푸시. 구독은 desk.html 이 뒷단에 보내고, 노트북(데스크.py)이 VAPID 로 보낸다. */
// 뒷단에 한 줄 남기기 — 이 기기 주인의 자기 열쇠로(desk.html 이 캐시 'desk-self' 에 둔 것). 진단용이라 실패해도 조용히 넘어간다
// ⛔ 2027-01-01 — 종전엔 푸시 짐에 관리자 열쇠가 실려 와 원장님·구성원 기기에 남았다. 푸시 짐에는 열쇠를 싣지 않고, 실려 와도 쓰지 않는다
function 기록(무엇, 상세) {
  return caches.open(내것).then(function (c) { return c.match('./_self'); }).then(function (r) { return r ? r.json() : null; }).then(function (내) {
    if (!내 || !내.k || !내.뒷단) return;
    return fetch(내.뒷단, { method: 'POST', body: JSON.stringify({ k: 내.k, 종류: '기록', 무엇: 무엇, 상세: 상세 || '' }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
  }).catch(function () {});
}
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { 제목: '한마음 데스크', 글: e.data ? e.data.text() : '' }; }
  var 자료 = { 탭: d.탭 || '홈' };
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.제목 || '한마음 데스크', { body: d.글 || '새로 온 것이 있어요.', icon: './desk-192.png', badge: './desk-192.png', tag: 'desk', renotify: true, data: 자료 }),
    기록('푸시받음', (d.제목 || '') + ' · sw ' + 이름)
  ]));
});
self.addEventListener('notificationclick', function (e) {
  var d = (e.notification && e.notification.data) || {};
  e.notification.close();
  // 09-18 유니스 「알림 눌렀는데 데스크 화면이 안 나왔어」 두 번 — 어디서 막히는지 단계마다 뒷단에 남긴다.
  // 데스크 창이 있으면 앞으로(앞으로 와서 보이는지까지 확인), 없거나 안 보이면 새로 연다.
  // 2026-09-24 유니스 「알림을 클릭하면 그 화면으로 이동할 수 있도록」 — 탭만이 아니라 그 줄까지 연다.
  var 항목 = d.항목 || '';
  var 주소 = new URL('./desk.html?열림=알림&탭=' + encodeURIComponent(d.탭 || '홈') +
                   (항목 ? '&항목=' + encodeURIComponent(항목) : ''), self.registration.scope).href;   // 앱이 「알림으로 열렸다」를 기록에 남기게 — 손으로 연 것과 구별(09-18 15:0x)
  var 열기 = function (왜) { return self.clients.openWindow(주소).then(function (w) { return 기록('알림눌림', '새로 엶(' + 왜 + ') → ' + (w ? 'ok' : 'null')); }, function (err) { return 기록('알림눌림', '새로 열기 실패(' + 왜 + '): ' + String(err && err.message || err).slice(0, 80)); }); };
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    var 데스크 = cs.filter(function (c) { return (c.url || '').indexOf('desk.html') >= 0; });
    var 보이는 = 데스크.filter(function (c) { return c.visibilityState === 'visible'; });
    // 09-18 14:35 실측 — focus() 뒤 0.4초 기다렸다가 openWindow 를 부르니 「Not allowed to open a window」. 누른 순간의 허용은 짧다.
    // 그래서 보이는 창이 있을 때만 앞으로 가져오고, 아니면(창이 뒤에 숨어 있어도) 기다리지 않고 바로 새로 연다.
    // 창이 이미 떠 있으면 앞으로 가져오는 것만으로는 보던 화면 그대로다 — 어디로 갈지 알려 준다.
    if (보이는.length && 'focus' in 보이는[0]) return 보이는[0].focus().then(function (c) {
      try { (c || 보이는[0]).postMessage({ 종류: '알림열기', 탭: d.탭 || '홈', 항목: 항목 }); } catch (e) {}
      return 기록('알림눌림', '보이는 창 앞으로 → ' + (항목 || d.탭 || '홈'));
    }, function (err) { return 열기('앞으로 실패: ' + String(err && err.message || err).slice(0, 60)); });
    return 열기(데스크.length ? '창은 있으나 숨어 있음 ' + 데스크.length : '창 없음 · 같은 사이트 창 ' + cs.length);
  }).catch(function (err) { return 열기('matchAll 실패: ' + String(err && err.message || err).slice(0, 60)); }));
});
