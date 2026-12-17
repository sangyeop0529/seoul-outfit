import type { AirGrade } from '../lib/air'

/** 날씨 설명 종류 (WMO 코드를 이 키로 바꾼 뒤 언어별 글자로 보여준다) */
export type WeatherKey =
  | 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'shower' | 'snowShower' | 'thunder' | 'unknown'

/** 화면에 나오는 공통 문구 (언어마다 하나씩) */
export interface UiText {
  lang: string // <html lang>, 예: 'ko'
  // 위치·오류
  unknownError: string
  noGeolocation: string
  geolocationFailed: string
  myLocationName: (nearCity: string) => string
  retryHint: string // 오류 문구 뒤에 붙는 안내
  // 상단 버튼 (화면 읽기 프로그램용 이름 포함)
  selectPlace: string
  myLocation: { label: string; title: string }
  refresh: { label: string; title: string }
  loading: string
  // 하늘 위
  nowAria: (temp: number) => string
  nowLine: (sky: string, feels: number) => string
  todayLine: (min: number, max: number, rain: number) => string
  // 시트
  feelsShort: (feels: number) => string
  umbrellaShort: (chance: number) => string
  hourLabel: (hour: number, tomorrow: boolean) => string
  weekHeading: string
  weekdays: string[] // 일요일부터 7개
  dayOfMonth: (d: number) => string
  listSep: string // 옷 이름 나열 구분 기호
  dateLabel: (month: number, day: number, weekday: string) => string // 하늘 위 오늘 날짜
  // 미세먼지
  airLabel: string
  airValues: (pm10: number, pm25: number) => string
  airGrade: Record<AirGrade, string>
  // 하단 출처
  updatedAt: (place: string, time: string) => string
  weatherSource: string
  kmaName: string
  airKoreaName: string
  airKoreaNote: (station: string) => string
  forecastNote: string
  weeklyLabel: string // 주간 예보 출처 앞에 붙는 말
  jmaName: string // 일본 기상청
  processedNote: string // 가공했다는 표시 (일본 기상청 출처 표기 규칙)
  // 하단 안내
  help: {
    feedback: string // 의견 보내기 링크 이름
    guideTitle: string
    guideIos: string
    guideAndroid: string
    privacyTitle: string
    privacy: string[] // 문단별
  }
  // 내 체감 설정: 옷차림 구간만 바꾸고 기온 표시는 그대로
  sens: {
    title: string // 하단 설정 이름
    question: string
    coldName: string // 예: 추위
    heatName: string // 예: 더위
    levels: [string, string, string] // 보통 / 조금 / 많이
    hint: string
    sheetDesc: string // 첫 방문 안내 설명
    skip: string
  }
  // 설정창 (상단 버튼으로 여는 하단 시트)
  settings: { open: string; title: string; close: string }
  // 출퇴근(등하원) 시간 설정
  commuteSet: {
    title: (morning: string, evening: string) => string // 예: 출근·퇴근 시간
    hint: string
    hour: (h: number) => string // 예: 8시
    done: string
  }
  // 출근 전 알림
  push: {
    title: string
    desc: string
    on: string
    off: string
    leadLabel: string
    lead: (min: number) => string // 예: 1시간 전
    iosInstall: string
    unsupported: string
    denied: string
    error: string
  }
  pushMsg: { title: (morning: string) => string; rain: string; maybeRain: string } // {t}=기온 {c}=강수확률
  // 날씨 설명
  weather: Record<WeatherKey, string>
  // 데이터 오류
  errors: {
    weather: (status: number) => string
    weekly: (status: number) => string
    air: (status: number) => string
    airEmpty: string
  }
}
