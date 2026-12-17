import type { Edition } from './types'
import { ko, koKidsSens } from '../locales/ko'
import { KR_CITIES } from '../data/cities-kr'

/**
 * 키즈판 (유치원 4~7세, 부모가 보는 화면)
 * 기온 구간: 미국소아과학회(AAP)의 "어린아이는 같은 날씨에 어른보다 한 겹 더" 원칙에 따라
 * 20° 아래 구간은 한국판보다 2°씩 일찍(17→19, 12→14, 9→11, 5→7) 두꺼운 옷으로 넘어간다. 더운 구간은 한국판과 같다.
 * 목도리는 목에 걸릴 수 있어 넥워머로 대신한다.
 */
export const kids: Edition = {
  id: 'kids',
  ui: { ...ko, sens: koKidsSens },
  weather: 'kma',
  timezone: 'Asia/Seoul',
  cities: KR_CITIES,
  tiers: [
    { min: 28, label: '무더워요', headline: '얇고 시원하게 입혀요', items: ['반팔', '반바지', '샌들', '모자'], image: 'kids_01' },
    { min: 23, label: '더워요', headline: '반팔이면 충분해요', items: ['반팔', '7부 바지', '원피스', '운동화'], image: 'kids_02' },
    { min: 20, label: '따뜻해요', headline: '얇은 긴팔을 입혀요', items: ['긴팔 티', '얇은 가디건', '면바지', '운동화'], image: 'kids_03' },
    { min: 19, label: '선선해요', headline: '맨투맨에 겉옷을 챙겨요', items: ['맨투맨', '바람막이', '긴바지', '운동화'], image: 'kids_04' },
    { min: 14, label: '조금 쌀쌀해요', headline: '가벼운 점퍼를 입혀요', items: ['경량 점퍼', '후리스', '맨투맨', '레깅스'], image: 'kids_05' },
    { min: 11, label: '쌀쌀해요', headline: '도톰한 니트를 입혀요', items: ['니트', '도톰한 바지', '내복', '운동화'], image: 'kids_06' },
    { min: 7, label: '추워요', headline: '내복에 패딩을 입혀요', items: ['숏패딩', '내복', '니트', '넥워머'], image: 'kids_07' },
    { min: -Infinity, label: '많이 추워요', headline: '롱패딩에 장갑까지 챙겨요', items: ['롱패딩', '털모자', '장갑', '넥워머'], image: 'kids_08' },
  ],
  imageDir: 'outfits-kids',
  // 아이 그림이 들어오기 전까지는 같은 단계의 어른 그림을 대신 보여준다
  fallbackImages: { dir: 'outfits', names: ['outfit_01', 'outfit_02', 'outfit_03', 'outfit_04', 'outfit_05', 'outfit_06', 'outfit_07', 'outfit_08'] },
  figureAlt: (label) => `${label} 날의 옷차림을 한 아이들 그림`,
  commute: {
    heading: '등원·하원 길',
    morning: { title: '등원', hour: 9 },
    evening: { title: '하원', hour: 16 },
  },
  shortWear: { '경량 점퍼': '경량', '긴팔 티': '긴팔' },
  // 360px 폭에서도 한 줄에 들어가게 짧게
  tips: {
    feelsColder: (f) => `🥶 체감 ${f}°, 한 겹 더 입혀 주세요.`,
    snow: '❄️ 눈이 와요. 장갑을 챙겨 주세요.',
    rain: (c) => `☂️ 우산·장화 챙겨 주세요 (${c}%)`,
    maybeRain: (c) => `🌂 작은 우산 챙겨 주세요 (${c}%)`,
    bigGap: (g) => `🌡️ 일교차 ${g}°, 겉옷 챙겨 주세요.`,
    windy: '💨 바람이 세요. 모자를 씌워 주세요.',
    sensApplied: (l) => `🧒 우리 아이 체감 설정(${l})을 반영했어요.`,
    hot: '🧢 모자와 물병을 챙겨 주세요.',
    freezing: '🚗 카시트에선 패딩을 벗겨 주세요.',
    dust: (g) => `😷 미세먼지 ${g}, 마스크 챙겨 주세요.`,
  },
  air: true,
  // 날씨별 색 구분은 한국판과 같고, 더 밝고 선명한 파스텔
  sky: {
    rain: { top: '#A9B8D9', bottom: '#EEF2FA' }, // 밝은 회청
    snow: { top: '#C9D8F5', bottom: '#FFFFFF' },
    hot: { top: '#FFB58A', bottom: '#FFF1D6' }, // 복숭아
    mild: { top: '#7FD8F0', bottom: '#E6FBFF' }, // 하늘색
    cool: { top: '#8FC8FF', bottom: '#E5F4FF' }, // 맑은 하늘 (하늘색과 파랑 사이)
    cold: { top: '#8FB8FF', bottom: '#E3F0FF' }, // 맑은 파랑
  },
}
