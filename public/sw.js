/* 출근 전 알림 전용 서비스 워커: 푸시를 받으면 바로 알림을 띄우고, 누르면 앱을 연다 (오프라인 캐시는 하지 않는다) */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    /* 본문이 JSON이 아니면 기본 문구 */
  }
  // 알림을 띄우지 않으면 Safari가 구독을 끊을 수 있어서 항상 띄운다
  e.waitUntil(
    self.registration.showNotification(d.title || '오늘 뭐 입지', {
      body: d.body || '',
      icon: d.icon || '/icon-192.png',
      badge: d.badge || '/badge.png', // 상단바 작은 아이콘: 투명 배경 흰색 모양이어야 흰 네모로 안 보인다
      tag: 'commute',
      data: { url: d.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || '/'
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus()
      return self.clients.openWindow(url)
    }),
  )
})
