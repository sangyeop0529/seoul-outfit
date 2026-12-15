/**
 * 미세먼지 (Open-Meteo 대기질 API, CAMS 예측 모델 값).
 * 측정소 실측값이 아니라 약 45km 격자의 모델 추정값이다. 에어코리아 실측으로 바꾸려면 별도 인증키가 필요하다.
 */
export interface Air {
  pm10: number
  pm25: number
  grade: AirGrade // 미세먼지·초미세먼지 중 나쁜 쪽 등급
}

export type AirGrade = '좋음' | '보통' | '나쁨' | '매우나쁨'

const GRADES: AirGrade[] = ['좋음', '보통', '나쁨', '매우나쁨']

/** 환경부 예보 등급 기준 (㎍/㎥): PM10 30/80/150, PM2.5 15/35/75 */
function gradeIndex(value: number, limits: [number, number, number]): number {
  const i = limits.findIndex((l) => value <= l)
  return i === -1 ? 3 : i
}

export function airGrade(pm10: number, pm25: number): AirGrade {
  return GRADES[Math.max(gradeIndex(pm10, [30, 80, 150]), gradeIndex(pm25, [15, 35, 75]))]
}

export async function fetchAir(lat: number, lon: number, signal?: AbortSignal): Promise<Air> {
  const url =
    'https://air-quality-api.open-meteo.com/v1/air-quality' +
    `?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=pm10,pm2_5&timezone=Asia%2FSeoul`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`미세먼지 정보를 불러오지 못했어요 (${res.status})`)
  const { current } = (await res.json()) as { current: { pm10: number | null; pm2_5: number | null } }
  if (current.pm10 == null || current.pm2_5 == null) throw new Error('미세먼지 값이 비어 있어요')
  const pm10 = Math.round(current.pm10)
  const pm25 = Math.round(current.pm2_5)
  return { pm10, pm25, grade: airGrade(pm10, pm25) }
}
