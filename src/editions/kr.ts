import type { Edition } from './types'
import { ko } from '../locales/ko'
import { KR_CITIES } from '../data/cities-kr'

/** 한국판 (성인 커플) */
export const kr: Edition = {
  id: 'kr',
  ui: ko,
  weather: 'kma',
  timezone: 'Asia/Seoul',
  cities: KR_CITIES,
  // 첫 키워드는 구간 대표 옷(구간끼리 겹치지 않게), 나머지는 커플 그림에 그려진 옷
  tiers: [
    { min: 28, label: '무더워요', headline: '최대한 시원하게 입어요', items: ['민소매', '린넨 셔츠', '원피스', '샌들'], image: 'outfit_01' },
    { min: 23, label: '더워요', headline: '반팔이면 충분해요', items: ['반팔', '버뮤다 팬츠', '미디 스커트', '스니커즈'], image: 'outfit_02' },
    { min: 20, label: '따뜻해요', headline: '얇은 겉옷 하나 챙겨요', items: ['가디건', '셔츠', '와이드 팬츠', '로퍼'], image: 'outfit_03' },
    { min: 17, label: '선선해요', headline: '니트나 맨투맨을 입어요', items: ['맨투맨', '쿼터집', '플리츠 스커트', '스니커즈'], image: 'outfit_04' },
    { min: 12, label: '조금 쌀쌀해요', headline: '가벼운 자켓을 걸쳐요', items: ['자켓', '바람막이', '청자켓', '후드티'], image: 'outfit_05' },
    { min: 9, label: '쌀쌀해요', headline: '트렌치코트 꺼낼 때예요', items: ['트렌치코트', '블루종', '니트', '로퍼'], image: 'outfit_06' },
    { min: 5, label: '추워요', headline: '코트 입고 나가요', items: ['코트', '무스탕', '터틀넥', '부츠'], image: 'outfit_07' },
    { min: -Infinity, label: '많이 추워요', headline: '패딩 입고 나가요', items: ['패딩', '어그', '비니', '목도리'], image: 'outfit_08' },
  ],
  imageDir: 'outfits',
  figureAlt: (label) => `${label} 날의 옷차림을 한 커플 그림`,
  landmarks: { dir: 'landmarks', ids: ['seoul', 'busan', 'jeju', 'daegu', 'incheon', 'daejeon'], kind: 'backdrop' },
  commute: {
    heading: '출퇴근 길',
    morning: { title: '출근', hour: 8 },
    evening: { title: '퇴근', hour: 19 },
  },
  shortWear: { 트렌치코트: '트렌치' },
  tips: {
    feelsColder: (f) => `🥶 체감온도는 ${f}°로 더 추워요. 한 겹 더 챙기세요.`,
    snow: '❄️ 눈이 와요. 미끄럽지 않은 신발을 신으세요.',
    rain: (c) => `☂️ 우산 챙기세요 (강수확률 ${c}%)`,
    maybeRain: (c) => `🌂 작은 우산이 있으면 좋아요 (강수확률 ${c}%)`,
    bigGap: (g) => `🌡️ 일교차가 ${g}°C예요. 겉옷을 챙기세요.`,
    windy: '💨 바람이 강해요. 바람막이나 모자가 좋아요.',
    sensApplied: (l) => `🧍 내 체감 설정(${l})을 반영했어요.`,
  },
  air: false,
}
