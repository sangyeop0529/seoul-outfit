import type { DayForecast, HourForecast, Place, Weather } from '../types'
import { edition } from '../editions'

/** 아침·오후 시간대 (한국판 8시·19시, 키즈판 9시·16시) */
const AM = edition.commute.morning.hour
const PM = edition.commute.evening.hour
/** 시간대 (한국·일본 모두 UTC+9지만 날짜 경계를 정확히 하려고 버전별로 둔다) */
const TZ = encodeURIComponent(edition.timezone)

const buildUrl = (lat: number, lon: number) =>
  'https://api.open-meteo.com/v1/forecast' +
  `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
  '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m' +
  '&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code' +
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
    weather_code: number[]
  }
  daily: {
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_probability_max: (number | null)[]
  }
}

export async function fetchWeather(lat: number, lon: number, signal?: AbortSignal): Promise<Weather> {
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
    source: 'open-meteo',
  }
}

/**
 * 기상청(서버 함수 /api/weather)을 먼저 시도하고, 실패하면 Open-Meteo로 대체.
 * 로컬 개발(npm run dev)에서는 서버 함수가 없어서 자동으로 Open-Meteo가 쓰인다.
 */
export async function fetchWeatherAuto(lat: number, lon: number, signal?: AbortSignal): Promise<Weather> {
  if (edition.weather !== 'kma') return fetchWeather(lat, lon, signal) // 일본판: 기상청(한국) 서버 함수는 쓰지 않는다
  // 좌표를 소수 둘째 자리(약 1km)로 맞춰서 같은 동네 요청이 CDN 캐시를 같이 쓰게 한다
  const q = `lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&am=${AM}&pm=${PM}`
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

/** /api/jma-weekly 응답의 하루 (값이 비어 있는 날은 null) */
interface JmaDay {
  date: string
  code: number
  rainChance: number | null
  min: number | null
  max: number | null
}

/**
 * 일본판 주간 예보: Open-Meteo 6일을 바탕으로, 일본 기상청 주간예보에 값이 있는 날은 기상청 값으로 바꾼다.
 * (기상청 주간예보는 첫날 기온·강수확률이 비어 있어서 두 데이터를 합친다)
 */
export async function fetchWeeklyJma(place: Place, signal?: AbortSignal): Promise<{ days: DayForecast[]; jma: boolean }> {
  const base = await fetchWeekly(place.lat, place.lon, signal)
  if (!place.jmaOffice) return { days: base, jma: false }
  try {
    const res = await fetch(`/api/jma-weekly?office=${place.jmaOffice}`, { signal })
    if (!res.ok) return { days: base, jma: false }
    const { days } = (await res.json()) as { days: JmaDay[] }
    let used = false
    const merged = base.map((d) => {
      const j = days.find((x) => x.date === d.date)
      if (!j || j.min === null || j.max === null) return d
      used = true
      return { date: d.date, min: j.min, max: j.max, code: j.code, rainChance: j.rainChance ?? d.rainChance }
    })
    return { days: merged, jma: used }
  } catch (e) {
    if (signal?.aborted) throw e
    return { days: base, jma: false }
  }
}
