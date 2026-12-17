/**
 * Upstash Redis REST 호출 (Vercel 마켓플레이스의 Upstash Redis를 연결하면 환경변수가 자동으로 들어온다)
 * 패키지 없이 fetch만 쓴다. 명령은 ['HSET', key, field, value] 같은 배열로 보낸다.
 */
declare const process: { env: Record<string, string | undefined> }

function config(): { url: string; token: string } {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN
  if (!url || !token) throw new Error('redis not configured')
  return { url: url.replace(/\/+$/, ''), token }
}

export async function redis<T = unknown>(...command: (string | number)[]): Promise<T> {
  const { url, token } = config()
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  const json = (await res.json().catch(() => ({}))) as { result?: T; error?: string }
  if (!res.ok || json.error) throw new Error(`redis ${command[0]} failed: ${json.error ?? res.status}`)
  return json.result as T
}
