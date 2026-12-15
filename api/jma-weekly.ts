/**
 * 일본 기상청(気象庁) 예보 프록시 (Vercel 서버 함수, 일본판 전용)
 * - 기상청 홈페이지가 쓰는 예보 JSON을 받아 주간(날짜별 날씨·강수확률·기온)과
 *   단기(6시간 강수확률, 오늘·내일 최저/최고)를 돌려준다.
 * - 공식 문서화된 API가 아니라 형식이 바뀔 수 있어서, 실패하면 앱이 Open-Meteo 값만 쓴다.
 * - 출처: 気象庁ホームページ (화면에 "加工して作成"과 함께 표시)
 * 요청: /api/jma-weekly?office=130000 (府県予報区コード)
 */
export const config = { regions: ['hnd1'] } // 도쿄 리전

const CACHE = 'public, s-maxage=1800, stale-while-revalidate=1800' // 단기예보는 하루 3번(5·11·17시) 발표

interface JmaTimeSeries {
  timeDefines: string[]
  areas: {
    area: { name: string; code: string }
    weatherCodes?: string[]
    pops?: string[]
    temps?: string[]
    tempsMin?: string[]
    tempsMax?: string[]
  }[]
}
interface JmaReport {
  reportDatetime: string
  timeSeries: JmaTimeSeries[]
}

export interface JmaDay {
  date: string // "2026-12-16"
  code: number // WMO 코드로 바꾼 날씨
  rainChance: number | null
  min: number | null
  max: number | null
}

/** 기상청 날씨 코드(100 맑음, 200 흐림, 300 비, 400 눈 …) → WMO 코드 (앱의 날씨 아이콘·문구용) */
export function jmaToWmo(code: string): number {
  const c = Number(code)
  const group = Math.floor(c / 100)
  if (group === 1) return c === 100 ? 0 : 2 // 맑음 / 맑음 뒤 흐림·비 등은 "구름 조금"
  if (group === 2) return 3
  if (group === 3) return 61
  if (group === 4) return 71
  return 3
}

const num = (v: string | undefined) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : null)

/** 단기예보의 6시간 강수확률 (예: 12시~18시 블록이면 time = 12:00) */
export interface JmaPop {
  time: string // "2026-12-15T12:00"
  pop: number
}

/**
 * 단기예보(오늘·내일): 6시간 강수확률과 날짜별 최저(00시)·최고(09시) 기온.
 * Open-Meteo 강수확률이 일본에서 실제보다 높게 나오는 경우가 있어 오늘·출퇴근 값은 이걸로 바꾼다.
 */
export function parseShort(reports: JmaReport[]): { pops: JmaPop[]; temps: Record<string, { min?: number; max?: number }> } {
  const short = reports[0]
  const popSeries = short?.timeSeries.find((t) => t.areas[0]?.pops)
  const tempSeries = short?.timeSeries.find((t) => t.areas[0]?.temps)
  const pops: JmaPop[] = []
  popSeries?.timeDefines.forEach((iso, i) => {
    const v = num(popSeries.areas[0].pops?.[i])
    if (v !== null) pops.push({ time: iso.slice(0, 16), pop: v })
  })
  const temps: Record<string, { min?: number; max?: number }> = {}
  tempSeries?.timeDefines.forEach((iso, i) => {
    const v = num(tempSeries.areas[0].temps?.[i])
    if (v === null) return
    const date = iso.slice(0, 10)
    const t = (temps[date] ??= {})
    if (iso.slice(11, 13) === '00') t.min = v // 0시 값은 아침 최저
    else t.max = v // 9시 값은 낮 최고
  })
  return { pops, temps }
}

export function parseWeekly(reports: JmaReport[]): JmaDay[] {
  // 주간예보: 시계열 2개(날씨·강수확률 / 기온)에 tempsMin이 있는 보고서
  const weekly = reports.find((r) => r.timeSeries.length >= 2 && r.timeSeries[1].areas[0]?.tempsMin)
  if (!weekly) throw new Error('weekly report not found')
  const [wx, temp] = weekly.timeSeries
  const a = wx.areas[0] // 첫 지역이 그 현의 대표 지역 (예: 東京地方)
  const t = temp.areas[0] // 첫 지점이 대표 관측소 (예: 東京)
  return wx.timeDefines.map((iso, i) => {
    const ti = temp.timeDefines.indexOf(iso)
    return {
      date: iso.slice(0, 10),
      code: jmaToWmo(a.weatherCodes?.[i] ?? ''),
      rainChance: num(a.pops?.[i]),
      min: ti >= 0 ? num(t.tempsMin?.[ti]) : null,
      max: ti >= 0 ? num(t.tempsMax?.[ti]) : null,
    }
  })
}

export async function GET(request: Request): Promise<Response> {
  const office = new URL(request.url).searchParams.get('office') ?? ''
  if (!/^\d{6}$/.test(office)) return Response.json({ error: 'bad office' }, { status: 400 })
  try {
    const res = await fetch(`https://www.jma.go.jp/bosai/forecast/data/forecast/${office}.json`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(`jma ${res.status}`)
    const reports = (await res.json()) as JmaReport[]
    const days = parseWeekly(reports)
    const short = parseShort(reports)
    return Response.json({ days, pops: short.pops, temps: short.temps }, { headers: { 'Cache-Control': CACHE } })
  } catch (e) {
    console.error(e)
    return Response.json({ error: 'jma failed', detail: String((e as Error).message ?? e).slice(0, 200) }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
