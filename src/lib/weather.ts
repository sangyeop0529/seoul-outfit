import type { DayForecast, HourForecast, RainHour, Weather } from '../types'
import { edition } from '../editions'
import { getCommute } from './commute'

/** 시간대 (한국·일본 모두 UTC+9지만 날짜 경계를 정확히 하려고 버전별로 둔다) */
const TZ = encodeURIComponent(edition.timezone)

const buildUrl = (lat: number, lon: number) =>
  'https://api.open-meteo.com/v1/forecast' +
  `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
  '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m' +
  '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code' +
  '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
  `&wind_speed_unit=ms&timezone=${TZ}&forecast_days=2` // 저녁 이후엔 내일 출근 시간을 보여주려고 2일치

/** Open-Meteo 응답 중 실제로 쓰는 부분만 타입으로 정의 */
interface OpenMeteoResponse {
  current: {
    time: string
    temperature_2m: number
    apparent_temperature: number
    relative_humidity_2m: number
    precipitation: number
    weather_code: number
    wind_speed_10m: number
  }
  hourly: {
    time: string[] // "2026-12-14T08:00" 형식, 서울 시간
    temperature_2m: number[]
    apparent_temperature: number[]
    precipitation_probability: (number | null)[]
    precipitation?: (number | null)[]
    weather_code: number[]
  }
  daily: {
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_probability_max: (number | null)[]
  }
}

export async function fetchWeather(lat: number, lon: number, signal?: AbortSignal): Promise<Weather> {
  const { am: AM, pm: PM } = getCommute() // 내가 고른 아침·오후 시각
  const res = await fetch(buildUrl(lat, lon), { signal })
  if (!res.ok) throw new Error(edition.ui.errors.weather(res.status))

  const data: OpenMeteoResponse = await res.json()
  const { current: c, hourly: h, daily: d } = data

  // 지금 이후로 처음 오는 hour시 예보 찾기 (지났으면 내일 것)
  const nowHour = c.time.slice(0, 13) + ':00' // "2026-12-14T13:15" → "2026-12-14T13:00"
  const nextAt = (hour: number): HourForecast => {
    const hh = String(hour).padStart(2, '0')
    let i = h.time.findIndex((t) => t >= nowHour && t.slice(11, 13) === hh)
    if (i === -1) i = h.time.findIndex((t) => t.slice(11, 13) === hh) // 안전장치
    return {
      time: h.time[i],
      temp: h.temperature_2m[i],
      feelsLike: h.apparent_temperature[i],
      rainChance: h.precipitation_probability[i] ?? 0,
      code: h.weather_code[i],
    }
  }

  // 지금부터 24시간의 시간별 강수 (비 시작 시각·세기 안내용)
  const start = Math.max(0, h.time.findIndex((t) => t >= nowHour))
  const hours: RainHour[] = h.time.slice(start, start + 24).map((time, k) => ({
    time,
    mm: h.precipitation?.[start + k] ?? 0,
    code: h.weather_code[start + k],
    rainChance: h.precipitation_probability[start + k] ?? 0,
  }))

  return {
    temp: c.temperature_2m,
    feelsLike: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    windSpeed: c.wind_speed_10m,
    precipitation: c.precipitation,
    code: c.weather_code,
    todayMin: d.temperature_2m_min[0],
    todayMax: d.temperature_2m_max[0],
    rainChance: d.precipitation_probability_max[0] ?? 0,
    updatedAt: c.time,
    commute: { morning: nextAt(AM), evening: nextAt(PM) },
    hours,
    source: 'open-meteo',
  }
}

/**
 * 기상청(서버 함수 /api/weather)을 먼저 시도하고, 실패하면 Open-Meteo로 대체.
 * 로컬 개발(npm run dev)에서는 서버 함수가 없어서 자동으로 Open-Meteo가 쓰인다.
 */
export async function fetchWeatherAuto(lat: number, lon: number, signal?: AbortSignal, jmaOffice?: string): Promise<Weather> {
  if (edition.weather === 'jma') return fetchWeatherJma(lat, lon, jmaOffice, signal) // 일본판: 한국 기상청 서버 함수는 쓰지 않는다
  // 좌표를 소수 둘째 자리(약 1km)로 맞춰서 같은 동네 요청이 CDN 캐시를 같이 쓰게 한다
  const { am, pm } = getCommute()
  const q = `lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&am=${am}&pm=${pm}`
  try {
    const res = await fetch(`/api/weather?${q}`, { signal })
    if (res.ok) {
      const data = (await res.json()) as Weather
      if (data.source === 'kma' && typeof data.temp === 'number') return data
    }
  } catch (e) {
    if (signal?.aborted) throw e // 화면을 떠난 경우는 대체 호출도 하지 않음
  }
  return fetchWeather(lat, lon, signal)
}

/** 주간 예보 (내일부터 6일): 기상청 단기예보는 기간이 짧아서 Open-Meteo 사용 */
export async function fetchWeekly(lat: number, lon: number, signal?: AbortSignal): Promise<DayForecast[]> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code' +
    `&timezone=${TZ}&forecast_days=7`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(edition.ui.errors.weekly(res.status))
  const { daily: d } = (await res.json()) as {
    daily: {
      time: string[]
      temperature_2m_max: number[]
      temperature_2m_min: number[]
      precipitation_probability_max: (number | null)[]
      weather_code: number[]
    }
  }
  return d.time.slice(1).map((date, i) => ({
    date,
    max: d.temperature_2m_max[i + 1],
    min: d.temperature_2m_min[i + 1],
    rainChance: d.precipitation_probability_max[i + 1] ?? 0,
    code: d.weather_code[i + 1],
  }))
}

/** /api/jma-weekly 응답 */
interface JmaResponse {
  days: { date: string; code: number; rainChance: number | null; min: number | null; max: number | null }[]
  pops: { time: string; pop: number }[] // 6시간 강수확률 (time = 블록 시작)
  temps: Record<string, { min?: number; max?: number }> // 단기예보 날짜별 최저·최고
}

const addHours = (iso: string, h: number) => {
  const d = new Date(`${iso}:00Z`) // 시간대 계산 없이 더하기만 하려고 UTC로 취급
  d.setUTCHours(d.getUTCHours() + h)
  return d.toISOString().slice(0, 16)
}

/** 그 시각이 들어 있는 6시간 블록의 강수확률 */
const popAt = (pops: JmaResponse['pops'], time: string) =>
  pops.find((p) => p.time <= time && time < addHours(p.time, 6))?.pop

/**
 * 일본판: Open-Meteo(현재 기온·시간별)를 바탕으로 일본 기상청 값을 덮어쓴다.
 * - 오늘·출퇴근 강수확률: 기상청 6시간 강수확률 (Open-Meteo 값이 일본에서 높게 나오는 경우가 있음)
 * - 오늘 최저·최고: 기상청 단기예보에 있으면 사용
 * - 이번 주: Open-Meteo 6일에 기상청 주간예보·단기예보 기온을 덮어씀
 * 기상청 호출이 실패하면 Open-Meteo 값 그대로.
 */
async function fetchWeatherJma(lat: number, lon: number, office: string | undefined, signal?: AbortSignal): Promise<Weather> {
  const jmaReq: Promise<JmaResponse | null> = office
    ? fetch(`/api/jma-weekly?office=${office}`, { signal })
        .then((r) => (r.ok ? (r.json() as Promise<JmaResponse>) : null))
        .catch(() => null)
    : Promise.resolve(null)
  const [w, week, jma] = await Promise.all([
    fetchWeather(lat, lon, signal),
    fetchWeekly(lat, lon, signal).catch(() => [] as DayForecast[]),
    jmaReq,
  ])
  if (!jma) return { ...w, daily: week }

  const today = w.updatedAt.slice(0, 10)
  const now = w.updatedAt.slice(0, 13) + ':00'
  // 오늘 남은 시간의 최대 강수확률 (지난 블록은 제외)
  const left = jma.pops.filter((p) => p.time.startsWith(today) && addHours(p.time, 6) > now).map((p) => p.pop)
  const rainChance = left.length ? Math.max(...left) : w.rainChance
  const t = jma.temps[today]
  const commuteFix = (h: Weather['commute']['morning']) => ({ ...h, rainChance: popAt(jma.pops, h.time) ?? h.rainChance })

  const daily = week.map((d) => {
    const j = jma.days.find((x) => x.date === d.date)
    const s = jma.temps[d.date]
    return {
      date: d.date,
      code: j?.code ?? d.code,
      rainChance: j?.rainChance ?? d.rainChance,
      min: j?.min ?? s?.min ?? d.min,
      max: j?.max ?? s?.max ?? d.max,
    }
  })

  return {
    ...w,
    rainChance,
    // 기상청 단기예보는 낮 이후 오늘 최저·최고에 같은 값을 주므로, 최저가 최고 이상이면 Open-Meteo 최저를 쓴다
    todayMin: t?.min != null && t?.max != null && t.min < t.max ? t.min : w.todayMin,
    todayMax: t?.max ?? w.todayMax,
    commute: { morning: commuteFix(w.commute.morning), evening: commuteFix(w.commute.evening) },
    daily,
    source: 'jma',
  }
}
