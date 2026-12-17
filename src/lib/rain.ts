import type { Weather } from '../types'

/** 비 세기 0 약함 / 1 보통 / 2 강함 (기상청 기준: 시간당 3mm 미만 약함, 15mm 미만 보통, 그 이상 강함) */
export type RainLevel = 0 | 1 | 2
export const rainLevel = (mm: number): RainLevel => (mm >= 15 ? 2 : mm >= 3 ? 1 : 0)

/** 지금 보여줄 비 세기 (하늘의 빗방울 양을 정하는 데 씀) */
export function currentRainLevel(w: Weather): RainLevel {
  return rainLevel(Math.max(w.precipitation, w.hours?.[0]?.mm ?? 0))
}
