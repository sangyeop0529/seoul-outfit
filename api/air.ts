/**
 * 에어코리아(한국환경공단) 미세먼지 프록시 (Vercel 서버 함수)
 * 1) 위도·경도 → TM 중부원점 좌표 (GRS80, EPSG:5181)
 * 2) 측정소정보 API로 가까운 측정소 찾기
 * 3) 대기오염정보 API로 그 측정소의 실시간 값 (값이 비어 있으면 다음으로 가까운 측정소)
 * 응답은 CDN에 30분 캐시 (측정값은 1시간마다 갱신된다).
 *
 * 필요한 환경변수: AIRKOREA_SERVICE_KEY (없으면 KMA_SERVICE_KEY 사용 — 공공데이터포털 인증키는 계정당 하나)
 */
declare const process: { env: Record<string, string | undefined> }

export const config = { regions: ['icn1'] }

const STATION_URL = 'https://apis.data.go.kr/B552584/MsrstnInfoInqireSvc/getNearbyMsrstnList'
const REALTIME_URL = 'https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getMsrstnAcctoRltmMesureDnsty'
const CACHE = 'public, s-maxage=1800, stale-while-revalidate=600'

export interface AirResponse {
  pm10: number
  pm25: number
  station: string  // 측정소 이름
  dataTime: string // 측정 시각 "2026-12-15 10:00"
  source: 'airkorea'
}

/** WGS84 위경도 → TM 중부원점(GRS80) 좌표 (횡메르카토르 근사식, 측정소 찾기에는 충분히 정확) */
export function toTM(lat: number, lon: number): { x: number; y: number } {
  const a = 6378137
  const f = 1 / 298.257222101
  const e2 = 2 * f - f * f
  const ep2 = e2 / (1 - e2)
  const rad = Math.PI / 180
  const lat0 = 38 * rad
  const lon0 = 127 * rad
  const M = (p: number) =>
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * p))
  const p = lat * rad
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2)
  const T = Math.tan(p) ** 2
  const C = ep2 * Math.cos(p) ** 2
  const A = (lon * rad - lon0) * Math.cos(p)
  const x = 200000 + N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120)
  const y =
    500000 +
    (M(p) - M(lat0) +
      N * Math.tan(p) * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720))
  return { x, y }
}

/** 공공데이터포털 호출 (인증키 오류는 XML로 오므로 원문 일부를 키를 가린 채 에러에 담는다) */
async function call<T>(url: string, params: Record<string, string>, key: string): Promise<T[]> {
  const q = new URLSearchParams({ serviceKey: key, returnType: 'json', pageNo: '1', ...params })
  const res = await fetch(`${url}?${q}`, { signal: AbortSignal.timeout(5000) })
  const text = await res.text()
  const hide = (s: string) => s.split(key).join('***').split(encodeURIComponent(key)).join('***').slice(0, 200)
  let json: { response?: { header?: { resultCode?: string; resultMsg?: string }; body?: { items?: T[] | { item?: T[] } } } }
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`${url.split('/').pop()}: ${res.status} ${hide(text)}`)
  }
  const h = json.response?.header
  if (h?.resultCode !== '00') throw new Error(`${url.split('/').pop()}: ${h?.resultCode} ${h?.resultMsg} | ${hide(text)}`)
  const items = json.response?.body?.items
  return Array.isArray(items) ? items : (items?.item ?? [])
}

/** "-"·빈 값·점검 중이면 null */
const num = (v: string | undefined) => (v && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null)

export async function GET(request: Request): Promise<Response> {
  let key = (process.env.AIRKOREA_SERVICE_KEY ?? process.env.KMA_SERVICE_KEY)?.trim()
  if (key?.includes('%')) {
    try {
      key = decodeURIComponent(key) // Encoding 키를 넣었어도 동작하게
    } catch {
      // 잘못된 % 표기면 그대로
    }
  }
  if (!key) return Response.json({ error: 'AIRKOREA_SERVICE_KEY not set' }, { status: 500 })

  const url = new URL(request.url)
  const lat = Number(url.searchParams.get('lat'))
  const lon = Number(url.searchParams.get('lon'))
  if (!(lat > 32 && lat < 39.5 && lon > 124 && lon < 132)) {
    return Response.json({ error: 'out of range' }, { status: 400 })
  }

  try {
    const { x, y } = toTM(lat, lon)
    const stations = await call<{ stationName: string; tm?: number }>(
      STATION_URL,
      { tmX: x.toFixed(2), tmY: y.toFixed(2), ver: '1.1' },
      key,
    )
    // 가까운 측정소부터 최대 3곳: 점검 중이라 값이 비어 있으면 다음 측정소
    for (const s of stations.slice(0, 3)) {
      const [m] = await call<{ pm10Value?: string; pm25Value?: string; dataTime?: string }>(
        REALTIME_URL,
        { stationName: s.stationName, dataTerm: 'DAILY', numOfRows: '1', ver: '1.3' },
        key,
      )
      const pm10 = num(m?.pm10Value)
      const pm25 = num(m?.pm25Value)
      if (pm10 !== null && pm25 !== null) {
        const body: AirResponse = { pm10, pm25, station: s.stationName, dataTime: m?.dataTime ?? '', source: 'airkorea' }
        return Response.json(body, { headers: { 'Cache-Control': CACHE } })
      }
    }
    throw new Error(`no data from nearby stations (${stations.length})`)
  } catch (e) {
    console.error(e)
    const err = e as Error & { cause?: { code?: string } }
    const detail = `${err.message ?? e}${err.cause?.code ? ` (${err.cause.code})` : ''}`.slice(0, 300)
    // 실패는 캐시하지 않는다 → 앱이 Open-Meteo 예측값으로 대체
    return Response.json({ error: 'airkorea failed', detail }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
