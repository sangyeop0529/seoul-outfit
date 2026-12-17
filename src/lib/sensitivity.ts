import { useSyncExternalStore } from 'react'

/**
 * 내 체감 보정: 옷차림 구간을 고를 때만 기온에 더하는 값(°C).
 * 추위를 타면 음수(더 추운 날처럼), 더위를 타면 양수. 화면에 보이는 기온은 바뀌지 않는다.
 */
export const SENS_BIAS = [-3, -1.5, 0, 1.5, 3] as const
export const SENS_DEFAULT = 2 // 보통

const LEVEL_KEY = 'outfit.sens.level'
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

function loadLevel(): number {
  const raw = read(LEVEL_KEY)
  if (raw === null) return SENS_DEFAULT // 저장된 값이 없으면 "보통" (Number(null)이 0이 되는 것을 막는다)
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 && n < SENS_BIAS.length ? n : SENS_DEFAULT
}

let level = loadLevel()
let asked = read(ASKED_KEY) === '1'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** 옷차림 구간 계산에 쓰는 보정값 */
export const getSensBias = () => SENS_BIAS[level]
export const getSensLevel = () => level

export function setSensLevel(next: number) {
  if (!(next >= 0 && next < SENS_BIAS.length)) return
  level = next
  asked = true
  write(LEVEL_KEY, String(next))
  write(ASKED_KEY, '1')
  emit()
}

/** 첫 방문 안내를 "나중에"로 넘길 때: 보통으로 두고 다시 묻지 않는다 */
export function skipSensPrompt() {
  asked = true
  write(ASKED_KEY, '1')
  emit()
}

export const useSensLevel = () => useSyncExternalStore(subscribe, () => level)
export const useSensAsked = () => useSyncExternalStore(subscribe, () => asked)
