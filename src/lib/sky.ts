import type { Condition } from '../types'

/** 하늘 그라데이션 (위 → 아래). 기온과 날씨가 화면 색을 정한다. */
export interface Sky {
  top: string
  bottom: string
}

export function skyFor(temp: number, condition: Condition): Sky {
  if (condition === 'rain') return { top: '#8E9BB0', bottom: '#DCE2EA' } // 회청색 비구름
  if (condition === 'snow') return { top: '#B7C6DD', bottom: '#F3F6FB' } // 흐린 눈하늘
  if (temp >= 23) return { top: '#FFB070', bottom: '#FFE9C9' } // 한여름 살구빛
  if (temp >= 17) return { top: '#7FC6F2', bottom: '#DDF1FF' } // 맑은 봄·가을 하늘
  if (temp >= 9) return { top: '#9DB8E6', bottom: '#EAF0FA' } // 선선한 하늘
  return { top: '#7D96D2', bottom: '#E4EBF9' } // 차가운 겨울 하늘
}

/** 주간 칸에 쓰는 하늘 색 (작은 색 조각) */
export const skyCss = (s: Sky) => `linear-gradient(180deg, ${s.top}, ${s.bottom})`
