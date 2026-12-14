/** 날씨를 볼 장소 */
export interface Place {
  id: string   // 도시 id 또는 'gps'
  name: string // 화면에 보여줄 이름
  lat: number
  lon: number
}

/** 선택 가능한 도시 목록 (각 시청 부근 좌표) */
export const CITIES: Place[] = [
  { id: 'seoul', name: '서울', lat: 37.5665, lon: 126.978 },
  { id: 'incheon', name: '인천', lat: 37.4563, lon: 126.7052 },
  { id: 'suwon', name: '수원', lat: 37.2636, lon: 127.0286 },
  { id: 'chuncheon', name: '춘천', lat: 37.8813, lon: 127.7298 },
  { id: 'gangneung', name: '강릉', lat: 37.7519, lon: 128.8761 },
  { id: 'cheongju', name: '청주', lat: 36.6424, lon: 127.489 },
  { id: 'sejong', name: '세종', lat: 36.48, lon: 127.289 },
  { id: 'daejeon', name: '대전', lat: 36.3504, lon: 127.3845 },
  { id: 'jeonju', name: '전주', lat: 35.8242, lon: 127.148 },
  { id: 'gwangju', name: '광주', lat: 35.1595, lon: 126.8526 },
  { id: 'daegu', name: '대구', lat: 35.8714, lon: 128.6014 },
  { id: 'pohang', name: '포항', lat: 36.019, lon: 129.3435 },
  { id: 'ulsan', name: '울산', lat: 35.5384, lon: 129.3114 },
  { id: 'changwon', name: '창원', lat: 35.228, lon: 128.6811 },
  { id: 'busan', name: '부산', lat: 35.1796, lon: 129.0756 },
  { id: 'jeju', name: '제주', lat: 33.4996, lon: 126.5312 },
]

export const DEFAULT_PLACE = CITIES[0]

/** 좌표에서 가장 가까운 도시 이름 (GPS 위치를 "부산 근처"처럼 보여주려고) */
export function nearestCityName(lat: number, lon: number): string {
  let best = CITIES[0]
  let bestDist = Infinity
  for (const c of CITIES) {
    const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2 // 가까운 순서만 비교하면 돼서 간단한 거리로 충분
    if (d < bestDist) {
      bestDist = d
      best = c
    }
  }
  return best.name
}

const STORAGE_KEY = 'outfit:place'

/** 마지막으로 고른 장소 불러오기 (없거나 읽을 수 없으면 서울) */
export function loadSavedPlace(): Place {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_PLACE
    const p = JSON.parse(raw) as Place
    if (typeof p.lat === 'number' && typeof p.lon === 'number' && p.name) return p
  } catch {
    // 저장소를 못 쓰는 환경이면 기본값 사용
  }
  return DEFAULT_PLACE
}

export function savePlace(place: Place) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(place))
  } catch {
    // 저장 실패는 무시 (다음에 서울로 열릴 뿐)
  }
}
