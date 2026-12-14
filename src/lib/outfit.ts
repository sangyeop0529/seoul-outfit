import type { Outfit, Weather } from '../types'
import { isSnow } from './weatherCode'

/** 체감온도 구간별 옷차림 (위에서부터 검사, 첫 번째로 맞는 구간 사용) */
const TIERS: { min: number; label: string; items: string[]; image: string }[] = [
  { min: 28, label: '무더워요', items: ['민소매', '반팔', '반바지', '린넨 옷'], image: 'outfit_01' },
  { min: 23, label: '더워요', items: ['반팔', '얇은 셔츠', '반바지', '면바지'], image: 'outfit_02' },
  { min: 20, label: '따뜻해요', items: ['얇은 가디건', '긴팔 티', '면바지', '청바지'], image: 'outfit_03' },
  { min: 17, label: '선선해요', items: ['얇은 니트', '맨투맨', '가디건', '청바지'], image: 'outfit_04' },
  { min: 12, label: '조금 쌀쌀해요', items: ['자켓', '가디건', '야상', '청바지'], image: 'outfit_05' },
  { min: 9, label: '쌀쌀해요', items: ['트렌치코트', '자켓', '니트', '청바지'], image: 'outfit_06' },
  { min: 5, label: '추워요', items: ['코트', '가죽 자켓', '히트텍', '니트'], image: 'outfit_07' },
  { min: -Infinity, label: '많이 추워요', items: ['패딩', '두꺼운 코트', '목도리', '기모 제품'], image: 'outfit_08' },
]

/** 체감온도에 맞는 옷차림 구간 */
export function getTier(feelsLike: number) {
  return TIERS.find((t) => feelsLike >= t.min)!
}

export function recommendOutfit(w: Weather): Outfit {
  const tier = getTier(w.feelsLike)
  const tips: string[] = []

  if (isSnow(w.code)) {
    tips.push('❄️ 눈이 와요. 미끄럽지 않은 신발을 신으세요.')
  } else if (w.precipitation > 0 || w.rainChance >= 50) {
    tips.push(`☂️ 우산 챙기세요 (강수확률 ${w.rainChance}%)`)
  } else if (w.rainChance >= 30) {
    tips.push(`🌂 작은 우산이 있으면 좋아요 (강수확률 ${w.rainChance}%)`)
  }

  const gap = w.todayMax - w.todayMin
  if (gap >= 10) {
    tips.push(`🌡️ 일교차가 ${Math.round(gap)}°C예요. 겉옷을 챙기세요.`)
  }

  if (w.windSpeed >= 7) {
    tips.push('💨 바람이 강해요. 바람막이나 모자가 좋아요.')
  }

  return { label: tier.label, items: tier.items, image: tier.image, tips }
}
