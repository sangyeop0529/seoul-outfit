import type { Place } from '../types'

/** 日本の都市（市役所付近の座標）。jmaOffice は気象庁の府県予報区コード（週間予報用） */
export const JP_CITIES: Place[] = [
  { id: 'tokyo', name: '東京', lat: 35.6895, lon: 139.6917, jmaOffice: '130000' },
  { id: 'yokohama', name: '横浜', lat: 35.4437, lon: 139.638, jmaOffice: '140000' },
  { id: 'saitama', name: 'さいたま', lat: 35.8617, lon: 139.6455, jmaOffice: '110000' },
  { id: 'chiba', name: '千葉', lat: 35.6073, lon: 140.1063, jmaOffice: '120000' },
  { id: 'sapporo', name: '札幌', lat: 43.0621, lon: 141.3544, jmaOffice: '016000' },
  { id: 'sendai', name: '仙台', lat: 38.2682, lon: 140.8694, jmaOffice: '040000' },
  { id: 'niigata', name: '新潟', lat: 37.9161, lon: 139.0364, jmaOffice: '150000' },
  { id: 'kanazawa', name: '金沢', lat: 36.5613, lon: 136.6562, jmaOffice: '170000' },
  { id: 'shizuoka', name: '静岡', lat: 34.9756, lon: 138.3828, jmaOffice: '220000' },
  { id: 'nagoya', name: '名古屋', lat: 35.1815, lon: 136.9066, jmaOffice: '230000' },
  { id: 'kyoto', name: '京都', lat: 35.0116, lon: 135.7681, jmaOffice: '260000' },
  { id: 'osaka', name: '大阪', lat: 34.6937, lon: 135.5023, jmaOffice: '270000' },
  { id: 'kobe', name: '神戸', lat: 34.6901, lon: 135.1956, jmaOffice: '280000' },
  { id: 'hiroshima', name: '広島', lat: 34.3853, lon: 132.4553, jmaOffice: '340000' },
  { id: 'fukuoka', name: '福岡', lat: 33.5902, lon: 130.4017, jmaOffice: '400000' },
  { id: 'naha', name: '那覇', lat: 26.2124, lon: 127.6809, jmaOffice: '471000' },
]
