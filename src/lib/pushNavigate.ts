/**
 * 알림 클릭 → 앱 이동 (2026-12-09)
 *
 * · 서비스 워커(public/sw.js)가 notificationclick 에서
 *   `{ type: 'sunogong:navigate', url }` 메시지를 보내면 그 주소로 이동한다.
 * · 앱이 이미 열려 있어 `client.navigate()` 가 막히는 경우에도
 *   이 메시지로 한 번 더 이동을 시도한다.
 */
export function listenForPushNavigation(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as { type?: unknown; url?: unknown } | null
    if (!data || data.type !== 'sunogong:navigate' || typeof data.url !== 'string') return
    try {
      const next = new URL(data.url, window.location.origin)
      if (next.origin !== window.location.origin) return
      window.location.assign(next.href)
    } catch {
      /* 주소를 읽지 못하면 그대로 둔다 */
    }
  })
}
