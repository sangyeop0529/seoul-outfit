import type { Condition, Outfit, Weather } from '../types'
import { edition } from '../editions'
import { isRain, isSnow } from './weatherCode'
import type { AirGrade } from './air'
import { getSensBias, getSensLevel, SENS_DEFAULT } from './sensitivity'
import { rainOutlookText } from './rain'

/** 기온에 맞는 옷차림 구간 (구간표가 실제 기온 기준이라 체감온도가 아닌 기온을 넣는다) */
export function getTier(temp: number) {
  const adj = temp + getSensBias() // 내 체감 보정 (보통이면 0)
  return edition.tiers.find((t) => adj >= t.min)!
}

/** 오늘 그림에 쓸 하늘 상태: 눈 예보 > 비(지금 오거나 강수확률 50% 이상) > 맑음 */
export function getCondition(w: Weather): Condition {
  if (isSnow(w.code)) return 'snow'
  if (isRain(w.code) || w.precipitation > 0 || w.rainChance >= 50) return 'rain'
  return 'clear'
}

/**
 * 상태별 그림 경로 후보 (앞에서부터 시도): 비 오는 날만 우산 그림(…_rain.png), 없으면 기본 그림.
 * 눈 오는 날은 기본 그림과 차이가 거의 없어서 기본 그림 + 눈송이 효과로 표현한다.
 * 이 버전의 그림이 아직 없으면 대체 그림(fallbackImages)을 쓴다.
 */
function imageCandidates(tierIndex: number, condition: Condition): string[] {
  const names = (dir: string, base: string) =>
    (condition === 'rain' ? [`${base}_rain`, base] : [base]).map((n) => `/${dir}/${n}.png`)
  const own = names(edition.imageDir, edition.tiers[tierIndex].image)
  const fb = edition.fallbackImages
  return fb ? [...own, ...names(fb.dir, fb.names[tierIndex])] : own
}

/** dustGrade: 미세먼지 등급 (미세먼지를 쓰는 버전에서만) */
export function recommendOutfit(w: Weather, dustGrade?: AirGrade): Outfit {
  const adj = w.temp + getSensBias()
  const tierIndex = edition.tiers.findIndex((t) => adj >= t.min)
  const tier = edition.tiers[tierIndex]
  const t = edition.tips
  const tips: string[] = []

  // 바람·습도 때문에 체감이 3°C 이상 낮으면 한 겹 더 권하기
  if (w.temp - w.feelsLike >= 3) tips.push(t.feelsColder(Math.round(w.feelsLike)))

  const outlook = rainOutlookText(w) // 비·눈이 언제 시작하고 얼마나 오는지
  if (outlook) tips.push(outlook)
  if (isSnow(w.code)) tips.push(t.snow)
  else if (w.precipitation > 0 || w.rainChance >= 50) tips.push(t.rain(w.rainChance))
  else if (w.rainChance >= 30) tips.push(t.maybeRain(w.rainChance))

  if (getSensLevel() !== SENS_DEFAULT) tips.push(t.sensApplied(edition.ui.sens.levels[getSensLevel()]))

  const gap = w.todayMax - w.todayMin
  if (gap >= 10) tips.push(t.bigGap(Math.round(gap)))

  if (w.windSpeed >= 7) tips.push(t.windy)
  if (t.hot && w.todayMax >= 28) tips.push(t.hot)
  if (t.freezing && w.temp < 5) tips.push(t.freezing)
  if (t.dust && (dustGrade === 'bad' || dustGrade === 'worst')) tips.push(t.dust(edition.ui.airGrade[dustGrade]))

  const condition = getCondition(w)
  return {
    label: tier.label,
    headline: tier.headline,
    items: tier.items,
    image: tier.image,
    images: imageCandidates(tierIndex, condition),
    condition,
    tips,
  }
}
