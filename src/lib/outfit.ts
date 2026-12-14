import type { Condition, Outfit, Weather } from '../types'
import { isRain, isSnow } from './weatherCode'

/** 기온 구간별 옷차림 — 첫 키워드는 구간 대표 옷(구간끼리 겹치지 않게), 나머지는 커플 그림에 그려진 옷 (위에서부터 검사, 첫 번째로 맞는 구간 사용) */
const TIERS: { min: number; label: string; headline: string; items: string[]; image: string }[] = [
  { min: 28, label: '무더워요', headline: '최대한 시원하게 입어요', items: ['민소매', '린넨 셔츠', '원피스', '샌들'], image: 'outfit_01' },
  { min: 23, label: '더워요', headline: '반팔이면 충분해요', items: ['반팔', '버뮤다 팬츠', '미디 스커트', '스니커즈'], image: 'outfit_02' },
  { min: 20, label: '따뜻해요', headline: '얇은 겉옷 하나 챙겨요', items: ['가디건', '셔츠', '와이드 팬츠', '로퍼'], image: 'outfit_03' },
  { min: 17, label: '선선해요', headline: '니트나 맨투맨을 입어요', items: ['맨투맨', '쿼터집', '플리츠 스커트', '스니커즈'], image: 'outfit_04' },
  { min: 12, label: '조금 쌀쌀해요', headline: '가벼운 자켓을 걸쳐요', items: ['자켓', '바람막이', '청자켓', '후드티'], image: 'outfit_05' },
  { min: 9, label: '쌀쌀해요', headline: '트렌치코트 꺼낼 때예요', items: ['트렌치코트', '블루종', '니트', '로퍼'], image: 'outfit_06' },
  { min: 5, label: '추워요', headline: '코트 입고 나가요', items: ['코트', '무스탕', '터틀넥', '부츠'], image: 'outfit_07' },
  { min: -Infinity, label: '많이 추워요', headline: '패딩 입고 나가요', items: ['패딩', '어그', '비니', '목도리'], image: 'outfit_08' },
]

/** 기온에 맞는 옷차림 구간 (구간표가 실제 기온 기준이라 체감온도가 아닌 기온을 넣는다) */
export function getTier(temp: number) {
  return TIERS.find((t) => temp >= t.min)!
}

/** 오늘 그림에 쓸 하늘 상태: 눈 예보 > 비(지금 오거나 강수확률 50% 이상) > 맑음 */
export function getCondition(w: Weather): Condition {
  if (isSnow(w.code)) return 'snow'
  if (isRain(w.code) || w.precipitation > 0 || w.rainChance >= 50) return 'rain'
  return 'clear'
}

/**
 * 상태별 그림 후보: 비 오는 날만 우산 그림(outfit_07_rain.png), 없으면 기본 그림.
 * 눈 오는 날은 기본 그림과 차이가 거의 없어서 기본 그림 + 눈송이 효과로 표현한다.
 */
function imageCandidates(base: string, condition: Condition): string[] {
  return condition === 'rain' ? [`${base}_rain`, base] : [base]
}

export function recommendOutfit(w: Weather): Outfit {
  const tier = getTier(w.temp)
  const tips: string[] = []

  // 바람·습도 때문에 체감이 3°C 이상 낮으면 한 겹 더 권하기
  if (w.temp - w.feelsLike >= 3) {
    tips.push(`🥶 체감온도는 ${Math.round(w.feelsLike)}°로 더 추워요. 한 겹 더 챙기세요.`)
  }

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

  const condition = getCondition(w)
  return {
    label: tier.label,
    headline: tier.headline,
    items: tier.items,
    image: tier.image,
    images: imageCandidates(tier.image, condition),
    condition,
    tips,
  }
}
