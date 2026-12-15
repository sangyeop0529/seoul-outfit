import type { Place } from '../types'
import { edition } from '../editions'

export type { Place }

/** 이 버전에서 고를 수 있는 도시 목록 */
export const CITIES: Place[] = edition.cities

export const DEFAULT_PLACE = CITIES[0]

/** 좌표에서 가장 가까운 도시 (GPS 위치를 "부산 근처"처럼 보여주고, 일본판은 예보 지역 코드도 빌려 쓴다) */
export function nearestCity(lat: number, lon: number): Place {
  let best = CITIES[0]
  let bestDist = Infinity
  for (const c of CITIES) {
    const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2 // 가까운 순서만 비교하면 돼서 간단한 거리로 충분
    if (d < bestDist) {
      bestDist = d
      best = c
    }
  }
  return best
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
