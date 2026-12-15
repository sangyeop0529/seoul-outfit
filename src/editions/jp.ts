import type { Edition } from './types'
import { ja } from '../locales/ja'
import { JP_CITIES } from '../data/cities-jp'

/** 日本版（大人カップル）。気温区分と絵は韓国版と同じ */
export const jp: Edition = {
  id: 'jp',
  ui: ja,
  weather: 'jma',
  timezone: 'Asia/Tokyo',
  cities: JP_CITIES,
  // 옷 구성은 일본 2026 가을·겨울 트렌드(클래식·테일러드·플라이트 재킷·더플 등)를 반영한 그림과 같다
  tiers: [
    { min: 28, label: 'とても暑い', headline: 'とにかく涼しく着よう', items: ['リネンシャツ', 'ノースリーブワンピース', 'ショートパンツ', 'サンダル'], image: 'jp_01' },
    { min: 23, label: '暑い', headline: '半袖で十分', items: ['半袖Tシャツ', 'カーゴショーツ', 'サテンスカート', 'スニーカー'], image: 'jp_02' },
    { min: 20, label: '暖かい', headline: '薄手の羽織りを一枚', items: ['クレリックシャツ', 'カーディガン', 'スリムパンツ', 'ローファー'], image: 'jp_03' },
    { min: 17, label: '過ごしやすい', headline: 'ニットの季節', items: ['ニット', 'ニットベスト', 'カーゴパンツ', 'プリーツスカート'], image: 'jp_04' },
    { min: 12, label: '少し肌寒い', headline: 'ジャケットを羽織ろう', items: ['テーラードジャケット', 'ナポレオンジャケット', 'デニム', 'スニーカー'], image: 'jp_05' },
    { min: 9, label: '肌寒い', headline: 'トレンチやMA-1の出番', items: ['フライトジャケット', 'トレンチコート', 'ニット', 'ローファー'], image: 'jp_06' },
    { min: 5, label: '寒い', headline: 'コートを着て出かけよう', items: ['ダッフルコート', 'チェスターコート', 'タートルネック', 'ブーツ'], image: 'jp_07' },
    { min: -Infinity, label: 'とても寒い', headline: 'ダウンを着て出かけよう', items: ['ダウンジャケット', 'ロングダウン', 'ニット帽', 'マフラー'], image: 'jp_08' },
  ],
  imageDir: 'outfits-jp',
  // 日本版の絵が入るまでは同じ段階の韓国版の絵を使う
  fallbackImages: { dir: 'outfits', names: ['outfit_01', 'outfit_02', 'outfit_03', 'outfit_04', 'outfit_05', 'outfit_06', 'outfit_07', 'outfit_08'] },
  figureAlt: (label) => `${label}日の服装をしたカップルのイラスト`,
  commute: {
    heading: '通勤',
    morning: { title: '出勤', hour: 8 },
    evening: { title: '退勤', hour: 19 },
  },
  // 今週の欄（狭い）で使う短い名前
  shortWear: {
    リネンシャツ: 'リネン',
    半袖Tシャツ: '半袖',
    クレリックシャツ: 'シャツ',
    テーラードジャケット: 'ジャケ',
    フライトジャケット: 'MA-1',
    ダッフルコート: 'ダッフル',
    ダウンジャケット: 'ダウン',
  },
  tips: {
    feelsColder: (f) => `🥶 体感は${f}°でもっと寒いです。一枚多めに。`,
    snow: '❄️ 雪です。滑りにくい靴で出かけましょう。',
    rain: (c) => `☂️ 傘を持って出かけましょう（降水確率 ${c}%）`,
    maybeRain: (c) => `🌂 折りたたみ傘があると安心（降水確率 ${c}%）`,
    bigGap: (g) => `🌡️ 寒暖差が${g}°Cあります。羽織りものを。`,
    windy: '💨 風が強いです。ウインドブレーカーや帽子がおすすめ。',
  },
  air: false,
}
