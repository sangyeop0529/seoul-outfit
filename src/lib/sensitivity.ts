import { useSyncExternalStore } from 'react'

/**
 * 내 체감 보정: 옷차림 구간을 고를 때만 기온에 더하는 값(°C). 화면에 보이는 기온은 바뀌지 않는다.
 * 추위 민감도와 더위 민감도를 따로 고른다 (둘 다 타는 사람도 있어서).
 *  - 추위를 타면 선선한 날에 더 추운 날처럼(음수), 더위를 타면 더운 날에 더 더운 날처럼(양수) 계산한다.
 *  - 두 보정은 기온에 따라 섞는다: 15° 이하는 추위 보정만, 23° 이상은 더위 보정만, 그 사이는 비례해서 섞는다.
 * (서버의 api/_lib/push.ts에도 같은 기준값이 있다. 바꿀 땐 함께 바꾼다)
 */
export const COLD_BIAS = [0, -1.5, -3] as const // 보통 / 조금 타요 / 많이 타요
export const HEAT_BIAS = [0, 1.5, 3] as const
export const SENS_LEVELS = 3
export const COLD_UNTIL = 15
export const HEAT_FROM = 23

export interface Sens {
  cold: number // 0~2
  heat: number // 0~2
}
export const SENS_DEFAULT: Sens = { cold: 0, heat: 0 }

/** 이 기온에서 쓸 보정값 (°C) */
export function sensBias(temp: number, s: Sens = current): number {
  const w = Math.min(1, Math.max(0, (temp - COLD_UNTIL) / (HEAT_FROM - COLD_UNTIL)))
  return COLD_BIAS[s.cold] * (1 - w) + HEAT_BIAS[s.heat] * w
}

const COLD_KEY = 'outfit.sens.cold'
const HEAT_KEY = 'outfit.sens.heat'
const OLD_LEVEL_KEY = 'outfit.sens.level' // 이전 방식(5단계 하나): 0~1 추위, 2 보통, 3~4 더위
const ASKED_KEY = 'outfit.sens.asked'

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

function parse(raw: string | null, max: number): number | null {
  if (raw === null) return null // Number(null)이 0이 되는 것을 막는다
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null
}

function load(): Sens {
  const cold = parse(read(COLD_KEY), SENS_LEVELS - 1)
  const heat = parse(read(HEAT_KEY), SENS_LEVELS - 1)
  if (cold !== null || heat !== null) return { cold: cold ?? 0, heat: heat ?? 0 }
  const old = parse(read(OLD_LEVEL_KEY), 4) // 이전에 고른 값이 있으면 옮겨 온다
  if (old === null) return SENS_DEFAULT
  return { cold: Math.max(0, 2 - old), heat: Math.max(0, old - 2) }
}

let current: Sens = load()
let asked = read(ASKED_KEY) === '1'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const getSens = () => current
export const isSensDefault = (s: Sens = current) => s.cold === 0 && s.heat === 0

export function setSens(next: Sens) {
  if (!(next.cold >= 0 && next.cold < SENS_LEVELS && next.heat >= 0 && next.heat < SENS_LEVELS)) return
  asked = true
  write(ASKED_KEY, '1')
  if (next.cold !== current.cold || next.heat !== current.heat) {
    current = { cold: next.cold, heat: next.heat } // 새 객체로 바꿔야 구독한 화면이 다시 그려진다
    write(COLD_KEY, String(next.cold))
    write(HEAT_KEY, String(next.heat))
  }
  emit()
}

/** 첫 방문 안내를 "나중에"로 넘길 때: 보통으로 두고 다시 묻지 않는다 */
export function skipSensPrompt() {
  asked = true
  write(ASKED_KEY, '1')
  emit()
}

export const useSens = () => useSyncExternalStore(subscribe, () => current)
export const useSensAsked = () => useSyncExternalStore(subscribe, () => asked)
