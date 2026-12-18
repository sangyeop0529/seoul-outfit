/** 알림 보내기 본체: 보낼 사람 고르기 → 날씨 받기(같은 지역은 한 번) → 문구 만들기 → 보내기. 입출력은 밖에서 넣어 테스트할 수 있게 했다 */
import { buildMessage, isDue, localNow, type PushSub } from './push.js'

export interface SendDeps {
  now: number
  weather: (lat: number, lon: number, tz: string, date: string, hour: number) => Promise<{ temp: number; rainChance: number } | null>
  send: (sub: PushSub, payload: { title: string; body: string; icon: string; badge: string; url: string }) => Promise<number>
}

export interface SendResult {
  total: number
  due: number
  sent: number
  noWeather: number
  failed: number
  updates: [string, PushSub][] // 오늘 보냈다고 기록할 구독
  removes: string[] // 사라진 구독(404·410)
}

export async function runSend(subs: [string, PushSub][], deps: SendDeps, force = false): Promise<SendResult> {
  const result: SendResult = { total: subs.length, due: 0, sent: 0, noWeather: 0, failed: 0, updates: [], removes: [] }
  const targets = force ? subs : subs.filter(([, s]) => isDue(s, deps.now))
  result.due = targets.length

  const cache = new Map<string, ReturnType<SendDeps['weather']>>()
  const forecast = (s: PushSub, date: string) => {
    const key = `${s.lat.toFixed(2)},${s.lon.toFixed(2)},${s.tz},${date},${s.am}`
    if (!cache.has(key)) cache.set(key, deps.weather(s.lat, s.lon, s.tz, date, s.am).catch(() => null))
    return cache.get(key)!
  }

  const one = async ([id, s]: [string, PushSub]) => {
    const date = localNow(s.tz, deps.now).date
    const w = await forecast(s, date)
    if (!w) {
      result.noWeather++ // 기록하지 않는다 → 다음 실행에서 다시 시도
      return
    }
    const { title, body, image } = buildMessage(s, w.temp, w.rainChance)
    let status: number
    try {
      status = await deps.send(s, { title, body, icon: image ? `${s.origin}${image}` : `${s.origin}${s.icon}`, badge: `${s.origin}/badge.png`, url: `${s.origin}/` })
    } catch {
      result.failed++
      return
    }
    if (status >= 200 && status < 300) {
      result.sent++
      if (!force) result.updates.push([id, { ...s, lastSent: date }])
    } else if (status === 404 || status === 410) {
      result.removes.push(id)
    } else {
      result.failed++
    }
  }

  for (let i = 0; i < targets.length; i += 10) await Promise.all(targets.slice(i, i + 10).map(one)) // 한 번에 10명씩
  return result
}
