/**
 * 알림 구독 저장·삭제 (Vercel 서버 함수)
 * POST   : 구독을 저장하거나 갱신 (설정이 바뀔 때마다 앱이 다시 보낸다)
 * DELETE : 알림 끄기 → 서버에서 바로 삭제
 */
import { redis } from './_lib/redis.js'
import { endpointId, parseSubscribe, SUBS_KEY, type PushSub } from './_lib/push.js'

export const config = { regions: ['icn1'] }

const MAX_BODY = 8 * 1024
const MAX_SUBS = 20000 // 저장소가 무한히 커지는 것을 막는 안전장치
const NO_STORE = { 'Cache-Control': 'no-store' }

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text()
  if (text.length > MAX_BODY) throw new Error('too large')
  return JSON.parse(text)
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await readJson(request)
  } catch {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE })
  }
  const parsed = parseSubscribe(body)
  if ('error' in parsed) return Response.json({ error: parsed.error }, { status: 400, headers: NO_STORE })

  try {
    const id = await endpointId(parsed.sub.endpoint)
    const prev = await redis<string | null>('HGET', SUBS_KEY, id)
    let lastSent: string | undefined
    if (prev) {
      try {
        lastSent = (JSON.parse(prev) as PushSub).lastSent // 설정을 바꿔도 오늘 이미 보낸 기록은 유지 (중복 알림 방지)
      } catch {
        /* 깨진 기록은 무시 */
      }
    } else if ((await redis<number>('HLEN', SUBS_KEY)) >= MAX_SUBS) {
      return Response.json({ error: 'full' }, { status: 503, headers: NO_STORE })
    }
    const record: PushSub = { ...parsed.sub, lastSent, updatedAt: Date.now() }
    await redis('HSET', SUBS_KEY, id, JSON.stringify(record))
    return Response.json({ ok: true }, { headers: NO_STORE })
  } catch (e) {
    console.error(e)
    return Response.json({ error: 'store failed' }, { status: 500, headers: NO_STORE })
  }
}

export async function DELETE(request: Request): Promise<Response> {
  let endpoint: unknown
  try {
    const body = (await readJson(request)) as { endpoint?: unknown }
    endpoint = body?.endpoint
  } catch {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE })
  }
  if (typeof endpoint !== 'string' || endpoint.length > 700) return Response.json({ error: 'bad endpoint' }, { status: 400, headers: NO_STORE })
  try {
    await redis('HDEL', SUBS_KEY, await endpointId(endpoint))
    return Response.json({ ok: true }, { headers: NO_STORE })
  } catch (e) {
    console.error(e)
    return Response.json({ error: 'store failed' }, { status: 500, headers: NO_STORE })
  }
}
