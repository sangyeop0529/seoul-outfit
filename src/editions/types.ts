import type { SkyPalette } from '../lib/sky'
import type { UiText } from '../locales/types'
import type { Place } from '../types'

/** 기온 구간 하나 (위에서부터 검사해서 처음 맞는 구간을 쓴다) */
export interface Tier {
  min: number       // 이 기온(°C) 이상이면 이 구간
  label: string     // 예: "쌀쌀해요"
  headline: string  // 화면에서 가장 크게 보이는 한 줄 답
  items: string[]   // 추천 옷 (첫 번째가 구간 대표 옷)
  image: string     // 그림 파일 이름 (확장자 제외)
}

/** 사이트 버전(한국판·키즈판 등)마다 달라지는 내용. 화면·날씨 코드는 공통이다. */
export interface Edition {
  id: 'kr' | 'kids' | 'jp'
  /** 날씨 데이터: 'kma' 한국 기상청(서버 함수) 우선, 'jma' Open-Meteo + 일본 기상청 주간예보 */
  weather: 'kma' | 'jma'
  timezone: string // 예: 'Asia/Seoul'
  /** 고를 수 있는 도시 (첫 번째가 기본) */
  cities: Place[]
  /** 화면 공통 문구 (언어) */
  ui: UiText
  tiers: Tier[]
  /** 그림 폴더 (public/ 아래, 단계별 .webp와 비 오는 날 _rain.webp) */
  imageDir: string
  figureAlt: (label: string) => string
  /** 아침·오후 시간대 (예: 출근 8시·퇴근 19시, 등원 9시·하원 16시) */
  /** 도시별 랜드마크 그림 (public/<dir>/<도시 id>.webp). ids에 있는 도시만 보여준다 */
  landmarks: { dir: string; ids: string[]; kind: 'backdrop' | 'object' } // backdrop: 풍경 배경, object: 캐릭터 옆 물체
  commute: {
    heading: string
    morning: { title: string; hour: number }
    evening: { title: string; hour: number }
  }
  /** 이번 주 칸처럼 좁은 곳에서 쓰는 짧은 옷 이름 */
  shortWear: Record<string, string>
  tips: {
    feelsColder: (feels: number) => string
    snow: string
    rain: (chance: number) => string
    maybeRain: (chance: number) => string
    bigGap: (gap: number) => string
    windy: string
    sensApplied: (label: string) => string // 내 체감 설정을 반영했다는 안내
    hot?: string        // 28° 이상
    freezing?: string   // 5° 미만
    dust?: (grade: string) => string // 미세먼지 나쁨 이상
  }
  /** 미세먼지 표시 여부 */
  air: boolean
  /** 하늘 색 (없으면 기본 하늘) */
  sky?: SkyPalette
}
