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
  // 그림은 한국판과 같은 16장(outfits)을 쓴다. 첫 이름은 구간 대표 옷, 나머지는 그림에 그려진 옷
  tiers: [
    { min: 28, label: 'とても暑い', headline: 'とにかく涼しく着よう', items: ['リネンシャツ', 'ノースリーブワンピース', 'ショートパンツ', 'サンダル'], image: 'outfit_01' },
    { min: 23, label: '暑い', headline: '半袖で十分', items: ['半袖Tシャツ', 'バミューダパンツ', 'ミディスカート', 'スニーカー'], image: 'outfit_02' },
    { min: 20, label: '暖かい', headline: '薄手の羽織りを一枚', items: ['カーディガン', 'シャツ', 'ワイドパンツ', 'ローファー'], image: 'outfit_03' },
    { min: 17, label: '過ごしやすい', headline: 'スウェットでちょうどいい', items: ['スウェット', 'ハーフジップ', 'プリーツスカート', 'スニーカー'], image: 'outfit_04' },
    { min: 12, label: '少し肌寒い', headline: 'ジャケットを羽織ろう', items: ['デニムジャケット', 'ミリタリージャケット', 'パーカー', 'スニーカー'], image: 'outfit_05' },
    { min: 9, label: '肌寒い', headline: 'トレンチやブルゾンの出番', items: ['トレンチコート', 'ブルゾン', 'ニット', 'ローファー'], image: 'outfit_06' },
    { min: 5, label: '寒い', headline: 'コートを着て出かけよう', items: ['チェスターコート', 'ムートンジャケット', 'タートルネック', 'ブーツ'], image: 'outfit_07' },
    { min: -Infinity, label: 'とても寒い', headline: 'ダウンを着て出かけよう', items: ['ダウンジャケット', 'ロングダウン', 'ニット帽', 'マフラー'], image: 'outfit_08' },
  ],
  imageDir: 'outfits',
  figureAlt: (label) => `${label}日の服装をしたカップルのイラスト`,
  landmarks: { dir: 'landmarks-jp', ids: ['tokyo', 'osaka', 'kyoto', 'sapporo', 'fukuoka', 'naha'], kind: 'object' },
  commute: {
    heading: '通勤',
    morning: { title: '出勤', hour: 8 },
    evening: { title: '退勤', hour: 19 },
  },
  // 今週の欄（狭い）で使う短い名前
  shortWear: {
    リネンシャツ: 'リネン',
    半袖Tシャツ: '半袖',
    デニムジャケット: 'デニム',
    トレンチコート: 'トレンチ',
    チェスターコート: 'コート',
    ダウンジャケット: 'ダウン',
  },
  tips: {
    feelsColder: (f) => `🥶 体感は${f}°でもっと寒いです。一枚多めに。`,
    snow: '❄️ 雪です。滑りにくい靴で出かけましょう。',
    rain: (c) => `☂️ 傘を持って出かけましょう（降水確率 ${c}%）`,
    maybeRain: (c) => `🌂 折りたたみ傘があると安心（降水確率 ${c}%）`,
    bigGap: (g) => `🌡️ 寒暖差が${g}°Cあります。羽織りものを。`,
    windy: '💨 風が強いです。ウインドブレーカーや帽子がおすすめ。',
    sensApplied: (l) => `🧍 体感設定（${l}）を反映しています。`,
  },
  air: false,
}
