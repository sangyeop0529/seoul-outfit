import { useSyncExternalStore } from 'react'
import { edition } from '../editions'

/**
 * 내 출퇴근(등하원) 시간: 날씨 카드에 보여줄 아침·오후 시각.
 * 설정하지 않으면 버전별 기본값(한국판 8시·19시, 키즈판 9시·16시)을 쓴다.
 */
export interface Commute {
  am: number
  pm: number
}

/** 고를 수 있는 시각: 0~23시 전체 (야간 근무도 고를 수 있게. 예보가 1시간 단위라 시 단위) */
export const HOURS: readonly number[] = Array.from({ length: 24 }, (_, i) => i)

const AM_KEY = 'outfit.commute.am'
const PM_KEY = 'outfit.commute.pm'

const DEFAULT: Commute = { am: edition.commute.morning.hour, pm: edition.commute.evening.hour }

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* 저장이 막힌 브라우저에서는 이번 방문 동안만 유지 */
  }
}

/** 저장된 값이 없거나 고를 수 없는 값이면 기본값 */
function load(key: string, allowed: readonly number[], fallback: number): number {
  const raw = read(key)
  if (raw === null) return fallback
  const n = Number(raw)
  return allowed.includes(n) ? n : fallback
}

let current: Commute = { am: load(AM_KEY, HOURS, DEFAULT.am), pm: load(PM_KEY, HOURS, DEFAULT.pm) }
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const getCommute = () => current

export function setCommute(next: Commute) {
  const am = HOURS.includes(next.am) ? next.am : current.am
  const pm = HOURS.includes(next.pm) ? next.pm : current.pm
  if (am === current.am && pm === current.pm) return
  current = { am, pm } // 새 객체로 바꿔야 구독한 화면이 다시 그려진다
  write(AM_KEY, String(am))
  write(PM_KEY, String(pm))
  listeners.forEach((l) => l())
}

export const useCommute = () => useSyncExternalStore(subscribe, () => current)
