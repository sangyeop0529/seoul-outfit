/**
 * 출근 전 알림: 구독 정보 형식·검증, 보낼 시각 판단, 알림 문구 만들기
 * 서버는 문구를 모른다. 앱(화면)이 구독할 때 구간표와 문구 틀을 같이 보내고, 서버는 그걸로 문구만 채운다.
 */
export interface PushSub {
  endpoint: string
  p256dh: string
  auth: string
  edition: string // 'kr' | 'kids' | 'jp'
  origin: string // 알림을 눌렀을 때 열 사이트 주소
  icon: string // 알림 아이콘 경로
  tz: string // 'Asia/Seoul' | 'Asia/Tokyo'
  lat: number
  lon: number
  am: number // 출근(등원) 시각
  lead: number // 몇 분 전에 보낼지
  sens: number // 체감 보정 (°C). 이전 방식: 기온과 상관없이 더하는 값
  cold?: number // 추위 보정 (°C, 0 이하). 있으면 cold·heat를 기온에 따라 섞어 쓴다
  heat?: number // 더위 보정 (°C, 0 이상)
  tiers: { min: number; headline: string; img?: string }[] // img: 옷차림 그림 경로(확장자 제외, 예: /outfits/outfit_03). 비 오는 날은 뒤에 _rain을 붙인 그림
  msg: { title: string; rain: string; maybeRain: string } // {t}=기온, {c}=강수확률
  lastSent?: string // 마지막으로 보낸 날짜 (현지)
  updatedAt: number
}

export const SUBS_KEY = 'push:subs'
export const SEND_WINDOW_MIN = 60 // 보낼 시각 이후 최소 이 시간은 보낼 수 있다
export const SEND_GRACE_MIN = 30 // 출근 시각이 지나도 이 시간까지는 보낸다 (GitHub 예약 실행이 늦거나 건너뛰어도 놓치지 않게)

/** 푸시 서비스 주소만 허용 (서버가 이 주소로 요청을 보내므로 아무 주소나 받지 않는다) */
const PUSH_HOSTS = [/(^|\.)fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/]
const TIMEZONES = ['Asia/Seoul', 'Asia/Tokyo']
const EDITIONS = ['kr', 'kids', 'jp']

export async function endpointId(endpoint: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('')
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v.trim() : null)
const num = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null)
const b64uLen = (s: string): number => Math.floor((s.replace(/=+$/, '').length * 3) / 4)

/** 구독 요청 본문 검사. 문제가 있으면 { error }를 돌려준다 */
export function parseSubscribe(body: unknown): { sub: Omit<PushSub, 'updatedAt' | 'lastSent'> } | { error: string } {
  if (!isObj(body) || !isObj(body.subscription)) return { error: 'bad body' }
  const s = body.subscription
  const keys = isObj(s.keys) ? s.keys : {}
  const endpoint = str(s.endpoint, 700)
  const p256dh = str(keys.p256dh, 120)
  const auth = str(keys.auth, 60)
  if (!endpoint || !p256dh || !auth) return { error: 'bad subscription' }
  let host = ''
  try {
    const u = new URL(endpoint)
    if (u.protocol !== 'https:') return { error: 'bad endpoint' }
    host = u.hostname
  } catch {
    return { error: 'bad endpoint' }
  }
  if (!PUSH_HOSTS.some((re) => re.test(host))) return { error: 'endpoint host not allowed' }
  if (b64uLen(p256dh) !== 65 || b64uLen(auth) !== 16) return { error: 'bad keys' }

  const edition = str(body.edition, 10)
  const origin = str(body.origin, 100)
  const icon = str(body.icon, 80)
  const tz = str(body.tz, 40)
  const lat = num(body.lat, 20, 46)
  const lon = num(body.lon, 122, 146)
  const am = num(body.am, 0, 23)
  const lead = num(body.lead, 15, 240)
  const sens = body.sens === undefined ? 0 : num(body.sens, -5, 5)
  const cold = body.cold === undefined ? undefined : num(body.cold, -5, 0) // 없으면 이전 방식(sens)으로 계산
  const heat = body.heat === undefined ? undefined : num(body.heat, 0, 5)
  if (!edition || !EDITIONS.includes(edition)) return { error: 'bad edition' }
  if (!origin || !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) return { error: 'bad origin' }
  if (!icon || !icon.startsWith('/')) return { error: 'bad icon' }
  if (!tz || !TIMEZONES.includes(tz)) return { error: 'bad tz' }
  if (lat === null || lon === null || am === null || !Number.isInteger(am) || lead === null || sens === null || cold === null || heat === null) return { error: 'bad numbers' }

  const rawTiers = Array.isArray(body.tiers) ? body.tiers : []
  if (rawTiers.length < 1 || rawTiers.length > 12) return { error: 'bad tiers' }
  const tiers: PushSub['tiers'] = []
  for (const t of rawTiers) {
    const min = isObj(t) ? num(t.min, -1000, 100) : null
    const headline = isObj(t) ? str(t.headline, 60) : null
    if (min === null || !headline) return { error: 'bad tiers' }
    const img = isObj(t) && typeof t.img === 'string' && /^\/[A-Za-z0-9_\-/]{1,80}$/.test(t.img) ? t.img : undefined
    tiers.push(img ? { min, headline, img } : { min, headline })
  }
  const m = isObj(body.msg) ? body.msg : {}
  const title = str(m.title, 60)
  const rain = str(m.rain, 80)
  const maybeRain = str(m.maybeRain, 80)
  if (!title || !rain || !maybeRain) return { error: 'bad msg' }

  return { sub: { endpoint, p256dh, auth, edition, origin, icon, tz, lat, lon, am, lead, sens, ...(cold !== undefined && heat !== undefined ? { cold, heat } : {}), tiers, msg: { title, rain, maybeRain } } }
}

/** 그 시간대의 현재 날짜(YYYY-MM-DD)와 0시부터 지난 분 */
export function localNow(tz: string, ms: number): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

/** 알림을 보낼 시각(0시부터 분): 출근 시각 - 미리 알림 */
export const notifyMinutes = (s: Pick<PushSub, 'am' | 'lead'>): number => Math.max(0, s.am * 60 - s.lead)

/** 지금 보낼 차례인가: 보낼 시각이 지났고 출근 시각+30분(최소 1시간) 안이며 오늘 아직 안 보냈다 */
export function isDue(s: Pick<PushSub, 'tz' | 'am' | 'lead' | 'lastSent'>, ms: number): boolean {
  const n = localNow(s.tz, ms)
  const t = notifyMinutes(s)
  const end = Math.max(t + SEND_WINDOW_MIN, s.am * 60 + SEND_GRACE_MIN)
  return s.lastSent !== n.date && n.minutes >= t && n.minutes < end
}

/** 알림 제목·본문 만들기 (temp는 출근 시각의 예상 기온) */
/** 이 기온에서 쓸 체감 보정 (src/lib/sensitivity.ts와 같은 기준: 15° 이하 추위, 23° 이상 더위, 사이는 비례) */
export function sensBias(s: Pick<PushSub, 'sens' | 'cold' | 'heat'>, temp: number): number {
  if (s.cold === undefined && s.heat === undefined) return s.sens // 이전에 저장된 구독
  const w = Math.min(1, Math.max(0, (temp - 15) / (23 - 15)))
  return (s.cold ?? 0) * (1 - w) + (s.heat ?? 0) * w
}

export function buildMessage(s: Pick<PushSub, 'tiers' | 'sens' | 'cold' | 'heat' | 'msg'>, temp: number, rainChance: number): { title: string; body: string; image?: string } {
  const adj = temp + sensBias(s, temp)
  const tier = s.tiers.find((t) => adj >= t.min) ?? s.tiers[s.tiers.length - 1]
  const rainLine = rainChance >= 50 ? s.msg.rain : rainChance >= 30 ? s.msg.maybeRain : null
  return {
    title: s.msg.title.replace('{t}', String(Math.round(temp))),
    body: [tier.headline, rainLine?.replace('{c}', String(Math.round(rainChance)))].filter(Boolean).join(' · '),
    image: tier.img ? `${tier.img}${rainChance >= 50 ? '_rain' : ''}.webp` : undefined, // 알림에 보일 캐릭터 그림 경로
  }
}

/** 출근 시각의 예상 기온·강수확률 (Open-Meteo, 서버에서는 인증키 없이 쓸 수 있다) */
export async function commuteWeather(lat: number, lon: number, tz: string, date: string, hour: number): Promise<{ temp: number; rainChance: number } | null> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&hourly=temperature_2m,precipitation_probability` +
    `&timezone=${encodeURIComponent(tz)}&forecast_days=2`
  const res = await fetch(url)
  if (!res.ok) return null
  const j = (await res.json()) as { hourly?: { time: string[]; temperature_2m: number[]; precipitation_probability: (number | null)[] } }
  const h = j.hourly
  if (!h) return null
  const i = h.time.indexOf(`${date}T${String(hour).padStart(2, '0')}:00`)
  if (i < 0 || typeof h.temperature_2m[i] !== 'number') return null
  return { temp: h.temperature_2m[i], rainChance: h.precipitation_probability[i] ?? 0 }
}
