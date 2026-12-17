/**
 * 출근 전 알림 보내기 (Vercel 서버 함수) — GitHub Actions가 15분마다 호출한다
 * 호출: GET /api/push-send  (헤더 Authorization: Bearer <CRON_SECRET>)
 *   ?force=1 : 시각과 상관없이 모든 구독자에게 지금 보낸다 (처음 설정 확인용, 오늘 보낸 기록은 남기지 않는다)
 *   ?dry=1   : 보내지 않고 누가 대상인지 개수만 확인
 *
 * 필요한 환경변수: CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, Upstash Redis(자동)
 */
import { redis } from './_lib/redis.js'
import { commuteWeather, isDue, SUBS_KEY, type PushSub } from './_lib/push.js'
import { runSend } from './_lib/send.js'
import { sendPush } from './_lib/webpush.js'

declare const process: { env: Record<string, string | undefined> }

export const config = { regions: ['icn1'], maxDuration: 60 }

const NO_STORE = { 'Cache-Control': 'no-store' }

/** 문자열 비교 시간이 내용에 따라 달라지지 않게 */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  const given = request.headers.get('authorization') ?? ''
  if (!secret || !sameSecret(given, `Bearer ${secret}`)) return Response.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE })

  const publicKey = process.env.VAPID_PUBLIC_KEY ?? process.env.VITE_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT
  if (!publicKey || !privateKey || !subject) return Response.json({ error: 'vapid not configured' }, { status: 500, headers: NO_STORE })

  const url = new URL(request.url)
  const force = url.searchParams.get('force') === '1'
  const dry = url.searchParams.get('dry') === '1'

  try {
    const flat = (await redis<string[]>('HGETALL', SUBS_KEY)) ?? []
    const subs: [string, PushSub][] = []
    for (let i = 0; i + 1 < flat.length; i += 2) {
      try {
        subs.push([flat[i], JSON.parse(flat[i + 1]) as PushSub])
      } catch {
        await redis('HDEL', SUBS_KEY, flat[i]) // 깨진 기록은 정리
      }
    }

    const now = Date.now()
    if (dry) {
      const due = force ? subs.length : subs.filter(([, s]) => isDue(s, now)).length
      return Response.json({ dry: true, total: subs.length, due }, { headers: NO_STORE })
    }

    const r = await runSend(
      subs,
      {
        now,
        weather: commuteWeather,
        send: (s, payload) => sendPush({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, payload, { publicKey, privateKey, subject }),
      },
      force,
    )
    for (const [id, sub] of r.updates) await redis('HSET', SUBS_KEY, id, JSON.stringify(sub))
    for (const id of r.removes) await redis('HDEL', SUBS_KEY, id)
    return Response.json({ total: r.total, due: r.due, sent: r.sent, noWeather: r.noWeather, failed: r.failed, removed: r.removes.length }, { headers: NO_STORE })
  } catch (e) {
    console.error(e)
    return Response.json({ error: 'send failed' }, { status: 500, headers: NO_STORE })
  }
}
