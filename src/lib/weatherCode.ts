import { edition } from '../editions'
import type { WeatherKey } from '../locales/types'

/** WMO 날씨 코드 → 설명 종류 */
export function weatherKey(code: number): WeatherKey {
  if (code === 0) return 'clear'
  if (code <= 2) return 'partly'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if (code >= 61 && code <= 67) return 'rain'
  if (code >= 71 && code <= 77) return 'snow'
  if (code >= 80 && code <= 82) return 'shower'
  if (code === 85 || code === 86) return 'snowShower'
  if (code >= 95) return 'thunder'
  return 'unknown'
}

/** WMO 날씨 코드 → 이 버전 언어의 설명 */
export function describeWeather(code: number): { text: string } {
  return { text: edition.ui.weather[weatherKey(code)] }
}

/** 눈이 오는 코드인지 */
export const isSnow = (code: number) =>
  (code >= 71 && code <= 77) || code === 85 || code === 86

/** 비가 오는 코드인지 (이슬비·비·소나기·뇌우) */
export const isRain = (code: number) =>
  (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95
