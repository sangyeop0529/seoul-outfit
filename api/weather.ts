/**
 * 기상청 단기예보 API 프록시 (Vercel 서버 함수)
 * - 인증키를 브라우저에 노출하지 않기 위해 서버에서 호출한다.
 * - 응답은 Vercel CDN에 10분 캐시되어, 같은 지역 요청은 기상청을 다시 부르지 않는다.
 * - 응답 형태는 앱의 Weather 타입과 같다 (Open-Meteo와 바꿔 쓸 수 있게).
 *
 * 필요한 환경변수: KMA_SERVICE_KEY (공공데이터포털 '일반 인증키(Decoding)')
 */
import type { DayForecast, HourForecast, RainHour, Weather } from '../src/types'

declare const process: { env: Record<string, string | undefined> }

export const config = { regions: ['icn1'] } // 서울 리전: 기상청과 가깝고 빠르다

const BASE = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0'
const MID_BASE = 'https://apis.data.go.kr/1360000/MidFcstInfoService'

/**
 * 중기예보 지역 코드: 기온(ta)은 도시별, 육상(land: 강수확률·날씨)은 권역별.
 * 위치는 가장 가까운 도시의 코드를 쓴다.
 */
const MID_REGIONS: { lat: number; lon: number; ta: string; land: string }[] = [
  { lat: 37.5665, lon: 126.978, ta: '11B10101', land: '11B00000' }, // 서울
  { lat: 37.4563, lon: 126.7052, ta: '11B20201', land: '11B00000' }, // 인천
  { lat: 37.2636, lon: 127.0286, ta: '11B20601', land: '11B00000' }, // 수원
  { lat: 37.8813, lon: 127.7298, ta: '11D10301', land: '11D10000' }, // 춘천
  { lat: 37.7519, lon: 128.8761, ta: '11D20501', land: '11D20000' }, // 강릉
  { lat: 36.6424, lon: 127.489, ta: '11C10301', land: '11C10000' }, // 청주
  { lat: 36.48, lon: 127.289, ta: '11C20404', land: '11C20000' }, // 세종
  { lat: 36.3504, lon: 127.3845, ta: '11C20401', land: '11C20000' }, // 대전
  { lat: 35.8242, lon: 127.148, ta: '11F10201', land: '11F10000' }, // 전주
  { lat: 35.1595, lon: 126.8526, ta: '11F20501', land: '11F20000' }, // 광주
  { lat: 35.8714, lon: 128.6014, ta: '11H10701', land: '11H10000' }, // 대구
  { lat: 36.019, lon: 129.3435, ta: '11H10201', land: '11H10000' }, // 포항
  { lat: 35.5384, lon: 129.3114, ta: '11H20101', land: '11H20000' }, // 울산
  { lat: 35.228, lon: 128.6811, ta: '11H20301', land: '11H20000' }, // 창원
  { lat: 35.1796, lon: 129.0756, ta: '11H20201', land: '11H20000' }, // 부산
  { lat: 33.4996, lon: 126.5312, ta: '11G00201', land: '11G00000' }, // 제주
]

function nearestMidRegion(lat: number, lon: number) {
  return MID_REGIONS.reduce((best, r) =>
    (r.lat - lat) ** 2 + (r.lon - lon) ** 2 < (best.lat - lat) ** 2 + (best.lon - lon) ** 2 ? r : best,
  )
}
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

/** 중기예보 발표: 2026.11.26부터 매일 18시 1회 → 18시 30분 전이면 어제 18시 발표 */
export function midBase(now: number) {
  const t = kstNow(now - 30 * 60_000)
  const d = t.getUTCHours() >= 18 ? t : new Date(t.getTime() - 24 * 3600_000)
  return `${ymd(d)}1800`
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
    numOfRows: '2000', // 단기예보 5일치(시간별 × 항목 12개)가 다 들어오게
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

/** 중기예보 한 건 조회 (응답 항목은 1개 객체) */
async function callMid(op: string, key: string, regId: string, tmFc: string) {
  const params = new URLSearchParams({ serviceKey: key, pageNo: '1', numOfRows: '10', dataType: 'JSON', regId, tmFc })
  const res = await fetch(`${MID_BASE}/${op}?${params}`, { signal: AbortSignal.timeout(5000) })
  const text = await res.text()
  const json = JSON.parse(text) as { response?: { header?: { resultCode?: string }; body?: { items?: { item?: Record<string, unknown>[] } } } }
  if (json.response?.header?.resultCode !== '00') {
    throw new Error(`KMA ${op}: ${res.status} ${text.split(key).join('***').slice(0, 200)}`)
  }
  return json.response?.body?.items?.item?.[0] ?? {}
}

/** 중기예보 날씨 문구 → WMO 코드 ("구름많고 비", "흐리고 눈" 등) */
function wfToWmo(wf: string): number {
  if (wf.includes('눈')) return 71
  if (wf.includes('비') || wf.includes('소나기')) return 61
  if (wf.includes('흐림') || wf.includes('흐리')) return 3
  if (wf.includes('구름')) return 2
  return 0
}

/** 오전·오후 날씨 중 대표: 눈 > 비 > 오후 하늘 상태 */
function dayCode(codes: number[]): number {
  if (codes.includes(71)) return 71
  if (codes.includes(61)) return 61
  return codes[codes.length - 1] ?? 0
}

/** 중기예보 → 일별 예보 (발표일 기준 n일 뒤 필드: taMin{n}, rnSt{n}Am/Pm, wf{n}Am/Pm, 8일 이후는 오전·오후 구분 없음) */
export function buildMidDaily(ta: Record<string, unknown>, land: Record<string, unknown>, tmFc: string, dates: string[]): DayForecast[] {
  const base = Date.UTC(+tmFc.slice(0, 4), +tmFc.slice(4, 6) - 1, +tmFc.slice(6, 8))
  const out: DayForecast[] = []
  for (const date of dates) {
    const n = Math.round((Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) - base) / 86400_000)
    const min = Number(ta[`taMin${n}`])
    const max = Number(ta[`taMax${n}`])
    if (!Number.isFinite(min) || !Number.isFinite(max) || ta[`taMin${n}`] === undefined) continue
    const pops = [land[`rnSt${n}Am`], land[`rnSt${n}Pm`], land[`rnSt${n}`]].map(Number).filter(Number.isFinite)
    const wfs = [land[`wf${n}Am`], land[`wf${n}Pm`], land[`wf${n}`]].filter((v): v is string => typeof v === 'string')
    out.push({
      date,
      min,
      max,
      rainChance: pops.length ? Math.max(...pops) : 0,
      code: dayCode(wfs.map(wfToWmo)),
    })
  }
  return out
}

/** 예보 항목들을 시각별로 묶기: { '202612140900': { TMP: 3, POP: 20, ... } } */
/**
 * 단기예보 PCP(1시간 강수량) 문구 → mm
 * "강수없음", "1mm 미만", "1.0mm", "30.0~50.0mm", "50.0mm 이상" 형태로 온다
 */
export function parsePcp(text: string | undefined): number {
  if (!text || text.includes('없음')) return 0
  const nums = text.match(/\d+(?:\.\d+)?/g)?.map(Number)
  if (!nums?.length) return 0
  if (text.includes('미만')) return nums[0] / 2 // 1mm 미만 → 0.5
  if (text.includes('~')) return (nums[0] + nums[1]) / 2 // 30~50mm → 40
  return nums[0]
}

function groupForecast(items: KmaItem[]) {
  const byTime = new Map<string, Record<string, number>>()
  for (const it of items) {
    const key = `${it.fcstDate}${it.fcstTime}`
    const v = it.category === 'PCP' ? parsePcp(it.fcstValue) : Number(it.fcstValue)
    if (Number.isNaN(v)) continue
    const row = byTime.get(key) ?? {}
    row[it.category] = v
    byTime.set(key, row)
  }
  return byTime
}

const toIso = (key: string) => `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}T${key.slice(8, 10)}:${key.slice(10, 12)}`

/** 내일부터 예보가 있는 날까지 일별 요약 (주간 옷차림용) */
export function buildDaily(fcst: KmaItem[], today: string): DayForecast[] {
  const hours = groupForecast(fcst)
  const extremes = new Map<string, { TMN?: number; TMX?: number }>()
  for (const it of fcst) {
    if (it.category !== 'TMN' && it.category !== 'TMX') continue
    const e = extremes.get(it.fcstDate!) ?? {}
    e[it.category] = Number(it.fcstValue)
    extremes.set(it.fcstDate!, e)
  }
  const dates = [...new Set([...hours.keys()].map((k) => k.slice(0, 8)))].filter((d) => d > today).sort()

  return dates.map((date) => {
    const rows = [...hours.entries()].filter(([k]) => k.startsWith(date)).map(([, r]) => r)
    const temps = rows.map((r) => r.TMP).filter((v) => v !== undefined)
    const e = extremes.get(date) ?? {}
    // 하루 중 눈이 한 번이라도 있으면 눈, 비가 있으면 비, 없으면 낮 12시 하늘 상태
    const ptys = rows.map((r) => r.PTY ?? 0)
    const pty = ptys.some((p) => p === 3 || p === 7) ? 3 : ptys.find((p) => p > 0) ?? 0
    const noon = hours.get(`${date}1200`) ?? rows[0]
    return {
      date: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`,
      min: e.TMN ?? Math.min(...temps),
      max: e.TMX ?? Math.max(...temps),
      rainChance: Math.max(0, ...rows.map((r) => r.POP ?? 0)),
      code: toWmo(pty, noon?.SKY ?? 1),
    }
  }).filter((d) => Number.isFinite(d.min) && Number.isFinite(d.max))
}

/** 기상청 응답 3개를 앱의 Weather 형태로 합치기 */
export function buildWeather(
  ncst: KmaItem[],
  fcst: KmaItem[],
  minMax: KmaItem[],
  ncstAt: { date: string; time: string },
  at = { am: 8, pm: 19 }, // 아침·오후 예보 시각 (키즈판은 9시·16시)
): Weather {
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

  // 지금부터 24시간의 시간별 강수 (비 시작 시각·세기 안내용)
  const rainHours: RainHour[] = keys
    .filter((k) => k >= nowKey)
    .slice(0, 24)
    .map((k) => {
      const r = hours.get(k)!
      return { time: toIso(k), mm: r.PCP ?? 0, code: toWmo(r.PTY ?? 0, r.SKY ?? 1), rainChance: r.POP ?? 0 }
    })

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
    commute: { morning: nextAt(at.am), evening: nextAt(at.pm) },
    hours: rainHours,
    source: 'kma',
    daily: buildDaily(fcst, today),
  }
}

/** ?am=9 같은 시각 파라미터 (0~23 정수가 아니면 기본값) */
function hourParam(url: URL, name: string, fallback: number): number {
  const v = Number(url.searchParams.get(name))
  return url.searchParams.has(name) && Number.isInteger(v) && v >= 0 && v <= 23 ? v : fallback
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
    const weather = buildWeather(ncst, fcst, minMax, nBase, { am: hourParam(url, 'am', 8), pm: hourParam(url, 'pm', 19) })

    // 주간: 단기예보가 없는 날을 중기예보로 채워 내일부터 6일
    const daily = weather.daily ?? []
    const tomorrow = Date.UTC(+nBase.date.slice(0, 4), +nBase.date.slice(4, 6) - 1, +nBase.date.slice(6, 8)) + 86400_000
    const wanted = Array.from({ length: 6 }, (_, i) => new Date(tomorrow + i * 86400_000).toISOString().slice(0, 10))
    const missing = wanted.filter((d) => !daily.some((x) => x.date === d))
    if (missing.length) {
      try {
        const region = nearestMidRegion(lat, lon)
        const tmFc = midBase(now)
        const [ta, land] = await Promise.all([
          callMid('getMidTa', key, region.ta, tmFc),
          callMid('getMidLandFcst', key, region.land, tmFc),
        ])
        daily.push(...buildMidDaily(ta, land, tmFc, missing))
      } catch (e) {
        console.error('mid forecast failed', e) // 중기예보 실패 시 단기예보 날짜만 보여줌
      }
    }
    weather.daily = daily.filter((d) => wanted.includes(d.date)).sort((a, b) => a.date.localeCompare(b.date))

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
