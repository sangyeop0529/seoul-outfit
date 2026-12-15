import type { Condition } from '../types'
import { edition } from '../editions'

/** 하늘 그라데이션 (위 → 아래). 기온과 날씨가 화면 색을 정한다. */
export interface Sky {
  top: string
  bottom: string
}

/** 날씨별 하늘 색 묶음 (버전마다 다르게 쓸 수 있다) */
export interface SkyPalette {
  rain: Sky
  snow: Sky
  hot: Sky   // 23° 이상
  mild: Sky  // 17° 이상
  cool: Sky  // 9° 이상
  cold: Sky  // 그 아래
}

/** 기본(한국판) 하늘 */
export const DEFAULT_SKY: SkyPalette = {
  rain: { top: '#8E9BB0', bottom: '#DCE2EA' }, // 회청색 비구름
  snow: { top: '#B7C6DD', bottom: '#F3F6FB' }, // 흐린 눈하늘
  hot: { top: '#FFB070', bottom: '#FFE9C9' }, // 한여름 살구빛
  mild: { top: '#7FC6F2', bottom: '#DDF1FF' }, // 맑은 봄·가을 하늘
  cool: { top: '#9DB8E6', bottom: '#EAF0FA' }, // 선선한 하늘
  cold: { top: '#7D96D2', bottom: '#E4EBF9' }, // 차가운 겨울 하늘
}

export function skyFor(temp: number, condition: Condition): Sky {
  const p = edition.sky ?? DEFAULT_SKY
  if (condition === 'rain') return p.rain
  if (condition === 'snow') return p.snow
  if (temp >= 23) return p.hot
  if (temp >= 17) return p.mild
  if (temp >= 9) return p.cool
  return p.cold
}

/** 주간 칸에 쓰는 하늘 색 (작은 색 조각) */
export const skyCss = (s: Sky) => `linear-gradient(180deg, ${s.top}, ${s.bottom})`
