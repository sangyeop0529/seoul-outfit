import { edition } from '../editions'

/**
 * 미세먼지: 에어코리아 측정소 실측값(서버 함수 /api/air)을 먼저 쓰고,
 * 실패하면 Open-Meteo 대기질 API(CAMS 예측 모델, 약 45km 격자)로 대체한다.
 */
export interface Air {
  pm10: number
  pm25: number
  grade: AirGrade // 미세먼지·초미세먼지 중 나쁜 쪽 등급
  source: 'airkorea' | 'open-meteo'
  station?: string // 에어코리아 측정소 이름
}

/** 환경부 4단계 (글자는 언어별 문구 edition.ui.airGrade에서) */
export type AirGrade = 'good' | 'normal' | 'bad' | 'worst'

const GRADES: AirGrade[] = ['good', 'normal', 'bad', 'worst']

/** 환경부 예보 등급 기준 (㎍/㎥): PM10 30/80/150, PM2.5 15/35/75 */
function gradeIndex(value: number, limits: [number, number, number]): number {
  const i = limits.findIndex((l) => value <= l)
  return i === -1 ? 3 : i
}

export function airGrade(pm10: number, pm25: number): AirGrade {
  return GRADES[Math.max(gradeIndex(pm10, [30, 80, 150]), gradeIndex(pm25, [15, 35, 75]))]
}

export async function fetchAir(lat: number, lon: number, signal?: AbortSignal): Promise<Air> {
  try {
    const res = await fetch(`/api/air?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, { signal })
    if (res.ok) {
      const d = (await res.json()) as { pm10?: number; pm25?: number; station?: string; source?: string }
      if (d.source === 'airkorea' && typeof d.pm10 === 'number' && typeof d.pm25 === 'number') {
        return { pm10: d.pm10, pm25: d.pm25, grade: airGrade(d.pm10, d.pm25), source: 'airkorea', station: d.station }
      }
    }
  } catch (e) {
    if (signal?.aborted) throw e
  }
  return fetchAirOpenMeteo(lat, lon, signal)
}

/** Open-Meteo 대체 (로컬 개발이나 에어코리아 장애 시) */
async function fetchAirOpenMeteo(lat: number, lon: number, signal?: AbortSignal): Promise<Air> {
  const url =
    'https://air-quality-api.open-meteo.com/v1/air-quality' +
    `?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=pm10,pm2_5&timezone=Asia%2FSeoul`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(edition.ui.errors.air(res.status))
  const { current } = (await res.json()) as { current: { pm10: number | null; pm2_5: number | null } }
  if (current.pm10 == null || current.pm2_5 == null) throw new Error(edition.ui.errors.airEmpty)
  const pm10 = Math.round(current.pm10)
  const pm25 = Math.round(current.pm2_5)
  return { pm10, pm25, grade: airGrade(pm10, pm25), source: 'open-meteo' }
}
