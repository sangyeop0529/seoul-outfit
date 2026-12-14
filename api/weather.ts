/**
 * 기상청 단기예보 API 프록시 (Vercel 서버 함수)
 * - 인증키를 브라우저에 노출하지 않기 위해 서버에서 호출한다.
 * - 응답은 Vercel CDN에 10분 캐시되어, 같은 지역 요청은 기상청을 다시 부르지 않는다.
 * - 응답 형태는 앱의 Weather 타입과 같다 (Open-Meteo와 바꿔 쓸 수 있게).
 *
 * 필요한 환경변수: KMA_SERVICE_KEY (공공데이터포털 '일반 인증키(Decoding)')
 */
import type { HourForecast, Weather } from '../src/types'

declare const process: { env: Record<string, string | undefined> }

export const config = { regions: ['icn1'] } // 서울 리전: 기상청과 가깝고 빠르다

const BASE = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0'
const CACHE = 'public, s-maxage=600, stale-while-revalidate=600' // CDN 10분 캐시

// ---------- 위경도 → 기상청 격자(nx, ny) : 기상청 활용가이드의 LCC 변환식 ----------
export function toGrid(lat: number, lon: number): { nx: number; ny: number } {
  const RE = 6371.00877, GRID = 5.0, SLAT1 = 30.0, SLAT2 = 60.0, OLON = 126.0, OLAT = 38.0, XO = 43, YO = 136
  const D = Math.PI / 180
  const re = RE / GRID
  const slat1 = SLAT1 * D, slat2 = SLAT2 * D, olon = OLON * D, olat = OLAT * D
  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5)
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn)
  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5)
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5)
  ro = (re * sf) / Math.pow(ro, sn)
  let ra = Math.tan(Math.PI * 0.25 + lat * D * 0.5)
  ra = (re * sf) / Math.pow(ra, sn)
  let theta = lon * D - olon
  if (theta > Math.PI) theta -= 2 * Math.PI
  if (theta < -Math.PI) theta += 2 * Math.PI
  theta *= sn
  return {
    nx: Math.floor(ra * Math.sin(theta) + XO + 0.5),
    ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5),
  }
}

// ---------- 발표 시각 계산 (서버는 UTC라서 한국 시간으로 바꿔서 계산) ----------
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`
const kstNow = (now: number) => new Date(now + 9 * 3600_000) // getUTC*로 읽으면 한국 시간

/** 초단기실황: 매시 정시 관측, 40분 이후 제공 → 40분 전이면 한 시간 전 */
export function ncstBase(now: number) {
  const t = kstNow(now - 40 * 60_000)
  return { date: ymd(t), time: `${pad(t.getUTCHours())}00` }
}

/** 단기예보: 02·05·08·11·14·17·20·23시 발표, 10분 이후 제공 → 가장 최근 발표 */
export function vilageBase(now: number) {
  const t = kstNow(now - 10 * 60_000)
  const h = t.getUTCHours()
  const base = [23, 20, 17, 14, 11, 8, 5, 2].find((b) => b <= h)
  if (base === undefined) {
    const y = new Date(t.getTime() - 24 * 3600_000) // 02:10 전이면 어제 23시
    return { date: ymd(y), time: '2300' }
  }
  return { date: ymd(t), time: `${pad(base)}00` }
}

/** 오늘 최저/최고(TMN/TMX)가 들어 있는 발표: 오늘 02시 (02:10 전이면 어제 23시) */
export function minMaxBase(now: number) {
  const t = kstNow(now - 10 * 60_000)
  if (t.getUTCHours() >= 2) return { date: ymd(t), time: '0200' }
  return { date: ymd(new Date(t.getTime() - 24 * 3600_000)), time: '2300' }
}

// ---------- 날씨 코드·체감온도 ----------
/** 기상청 PTY(강수형태)·SKY(하늘상태) → 앱에서 쓰는 WMO 코드 */
export function toWmo(pty: number, sky: number): number {
  if (pty === 1 || pty === 5) return 61 // 비, 빗방울
  if (pty === 2 || pty === 6) return 66 // 비/눈, 빗방울눈날림 → 비로 취급
  if (pty === 3 || pty === 7) return 71 // 눈, 눈날림
  if (pty === 4) return 80 // 소나기
  if (sky === 1) return 0 // 맑음
  if (sky === 3) return 2 // 구름많음
  return 3 // 흐림
}

/** 겨울철 체감온도(기상청 공식): 기온 10°C 이하, 풍속 1.3m/s 이상일 때만 적용 */
export function feelsLike(temp: number, windMs: number): number {
  const v = windMs * 3.6 // km/h
  if (temp > 10 || v < 4.8) return temp
  const p = Math.pow(v, 0.16)
  return Math.round((13.12 + 0.6215 * temp - 11.37 * p + 0.3965 * p * temp) * 10) / 10
}

// ---------- 기상청 호출 ----------
interface KmaItem {
  category: string
  obsrValue?: string
  fcstDate?: string
  fcstTime?: string
  fcstValue?: string
}

async function callKma(op: string, key: string, base: { date: string; time: string }, nx: number, ny: number) {
  const params = new URLSearchParams({
    serviceKey: key,
    pageNo: '1',
    numOfRows: '1000',
    dataType: 'JSON',
    base_date: base.date,
    base_time: base.time,
    nx: String(nx),
    ny: String(ny),
  })
  const res = await fetch(`${BASE}/${op}?${params}`, { signal: AbortSignal.timeout(5000) })
  const text = await res.text()
  let json: { response?: { header?: { resultCode?: string; resultMsg?: string }; body?: { items?: { item?: KmaItem[] } } } }
  try {
    json = JSON.parse(text)
  } catch {
    // 인증키 오류 등은 JSON 대신 XML로 온다
    throw new Error(`KMA ${op}: ${res.status} ${text.split(key).join('***').slice(0, 200)}`)
  }
  const code = json.response?.header?.resultCode
  if (code !== '00') {
    // 예상과 다른 형태의 응답: 원문 일부를 담아 원인을 볼 수 있게 (혹시 키가 섞여 있으면 가림)
    const raw = text.split(key).join('***').split(encodeURIComponent(key)).join('***')
    throw new Error(`KMA ${op}: ${code} ${json.response?.header?.resultMsg} | ${res.status} ${raw.slice(0, 200)}`)
  }
  return json.response?.body?.items?.item ?? []
}

/** 예보 항목들을 시각별로 묶기: { '202612140900': { TMP: 3, POP: 20, ... } } */
function groupForecast(items: KmaItem[]) {
  const byTime = new Map<string, Record<string, number>>()
  for (const it of items) {
    const key = `${it.fcstDate}${it.fcstTime}`
    const v = Number(it.fcstValue)
    if (Number.isNaN(v)) continue
    const row = byTime.get(key) ?? {}
    row[it.category] = v
    byTime.set(key, row)
  }
  return byTime
}

const toIso = (key: string) => `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}T${key.slice(8, 10)}:${key.slice(10, 12)}`

/** 기상청 응답 3개를 앱의 Weather 형태로 합치기 */
export function buildWeather(ncst: KmaItem[], fcst: KmaItem[], minMax: KmaItem[], ncstAt: { date: string; time: string }): Weather {
  const obs: Record<string, number> = {}
  for (const it of ncst) obs[it.category] = Number(it.obsrValue)

  const hours = groupForecast(fcst)
  const keys = [...hours.keys()].sort()
  const today = ncstAt.date
  const nowKey = `${ncstAt.date}${ncstAt.time}`

  // 지금과 가장 가까운 예보 시각의 하늘 상태 (실황에는 하늘 상태가 없어서)
  const nearKey = keys.find((k) => k >= nowKey) ?? keys[0]
  const sky = hours.get(nearKey)?.SKY ?? 1

  const temp = obs.T1H
  const wind = obs.WSD ?? 0

  // 오늘 최저/최고: 02시 발표의 TMN/TMX, 없으면 오늘 시간별 기온으로 계산
  let todayMin: number | undefined
  let todayMax: number | undefined
  for (const it of minMax) {
    if (it.fcstDate !== today) continue
    if (it.category === 'TMN') todayMin = Number(it.fcstValue)
    if (it.category === 'TMX') todayMax = Number(it.fcstValue)
  }
  const todayTemps = keys.filter((k) => k.startsWith(today)).map((k) => hours.get(k)!.TMP).filter((v) => v !== undefined)
  todayMin ??= Math.min(temp, ...todayTemps)
  todayMax ??= Math.max(temp, ...todayTemps)

  const rainChance = Math.max(0, ...keys.filter((k) => k.startsWith(today)).map((k) => hours.get(k)!.POP ?? 0))

  const nextAt = (hour: number): HourForecast => {
    const hh = pad(hour)
    const key = keys.find((k) => k >= nowKey && k.slice(8, 10) === hh) ?? keys.find((k) => k.slice(8, 10) === hh) ?? keys[0]
    const r = hours.get(key)!
    return {
      time: toIso(key),
      temp: r.TMP,
      feelsLike: feelsLike(r.TMP, r.WSD ?? 0),
      rainChance: r.POP ?? 0,
      code: toWmo(r.PTY ?? 0, r.SKY ?? 1),
    }
  }

  return {
    temp,
    feelsLike: feelsLike(temp, wind),
    humidity: obs.REH ?? 0,
    windSpeed: wind,
    precipitation: obs.RN1 ?? 0,
    code: toWmo(obs.PTY ?? 0, sky),
    todayMin,
    todayMax,
    rainChance,
    updatedAt: toIso(nowKey),
    commute: { morning: nextAt(8), evening: nextAt(19) },
    source: 'kma',
  }
}

export async function GET(request: Request): Promise<Response> {
  let key = process.env.KMA_SERVICE_KEY?.trim()
  // Encoding 키(%2B 등 포함)를 넣었어도 동작하게 Decoding 형태로 맞춘다 (아래에서 다시 인코딩됨)
  if (key?.includes('%')) {
    try {
      key = decodeURIComponent(key)
    } catch {
      // 잘못된 % 표기면 그대로 사용
    }
  }
  if (!key) return Response.json({ error: 'KMA_SERVICE_KEY not set' }, { status: 500 })

  const url = new URL(request.url)
  const lat = Number(url.searchParams.get('lat'))
  const lon = Number(url.searchParams.get('lon'))
  // 대한민국 범위 밖이면 거절 (기상청 격자는 국내만)
  if (!(lat > 32 && lat < 39.5 && lon > 124 && lon < 132)) {
    return Response.json({ error: 'out of range' }, { status: 400 })
  }

  const { nx, ny } = toGrid(lat, lon)
  const now = Date.now()
  const nBase = ncstBase(now)
  try {
    const [ncst, fcst, minMax] = await Promise.all([
      callKma('getUltraSrtNcst', key, nBase, nx, ny),
      callKma('getVilageFcst', key, vilageBase(now), nx, ny),
      callKma('getVilageFcst', key, minMaxBase(now), nx, ny),
    ])
    const weather = buildWeather(ncst, fcst, minMax, nBase)
    return Response.json(weather, { headers: { 'Cache-Control': CACHE } })
  } catch (e) {
    console.error(e)
    // 원인 확인용 (기상청 응답 일부나 네트워크 오류 코드만 담기고 인증키는 들어가지 않는다)
    const err = e as Error & { cause?: { code?: string } }
    const detail = `${err.message ?? e}${err.cause?.code ? ` (${err.cause.code})` : ''}`.slice(0, 300)
    // 실패는 캐시하지 않는다 → 앱이 Open-Meteo로 대체
    return Response.json({ error: 'kma failed', detail }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
