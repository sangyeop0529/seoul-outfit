/** 화면에서 쓰는 날씨 데이터 (API 응답을 정리한 형태) */
export interface Weather {
  temp: number          // 현재 기온 (°C)
  feelsLike: number     // 현재 체감온도 (°C)
  humidity: number      // 습도 (%)
  windSpeed: number     // 풍속 (m/s)
  precipitation: number // 현재 강수량 (mm)
  code: number          // WMO 날씨 코드
  todayMin: number
  todayMax: number
  rainChance: number    // 오늘 최대 강수확률 (%)
  updatedAt: string     // 관측 시각 (ISO)
  commute: {
    morning: HourForecast // 다가오는 아침 시각 (기본 8시, 설정 가능)
    evening: HourForecast // 다가오는 저녁 시각 (기본 19시, 설정 가능)
  }
  source: 'kma' | 'open-meteo' | 'jma' // 데이터 출처 (화면 하단 표시용). jma = Open-Meteo에 일본 기상청 강수확률·기온을 덮어쓴 것
  hours?: RainHour[]    // 지금부터 최대 24시간의 시간별 강수 (비 시작·세기 안내용)
  daily?: DayForecast[] // 기상청 단기예보로 만든 내일 이후 일별 예보 (최대 4일)
}

/** 특정 시각의 예보 */
export interface HourForecast {
  time: string       // "2026-12-14T08:00"
  temp: number       // 기온 (°C)
  feelsLike: number  // 체감온도 (°C)
  rainChance: number // 강수확률 (%)
  code: number       // WMO 날씨 코드
}

/** 시간별 강수 (비가 언제 시작해서 얼마나 오는지 계산용) */
export interface RainHour {
  time: string       // "2026-12-14T14:00"
  mm: number         // 그 시간의 강수량 (mm)
  code: number       // WMO 날씨 코드
  rainChance: number // 강수확률 (%)
}

/** 옷차림 추천 결과 */
export interface Outfit {
  label: string     // 예: "쌀쌀해요"
  headline: string  // 예: "코트 입고 나가요" (화면에서 가장 크게)
  items: string[]   // 추천 옷 목록
  image: string     // 기본 이미지 파일명 (public/outfits/, 확장자 제외)
  images: string[]  // 보여줄 이미지 후보 (앞에서부터 시도, 없으면 다음 것)
  condition: Condition
  tips: string[]    // 우산·일교차 등 추가 안내
}

/** 그림·효과를 바꾸는 하늘 상태 */
export type Condition = 'clear' | 'rain' | 'snow'

/** 주간 옷차림용 하루 예보 */
export interface DayForecast {
  date: string       // "2026-12-15"
  min: number
  max: number
  rainChance: number // 최대 강수확률 (%)
  code: number       // WMO 날씨 코드
}

/** 날씨를 볼 장소 */
export interface Place {
  id: string   // 도시 id 또는 'gps'
  name: string // 화면에 보여줄 이름
  lat: number
  lon: number
  jmaOffice?: string // 일본판: 기상청 주간예보 지역 코드 (예: 도쿄 130000)
}
