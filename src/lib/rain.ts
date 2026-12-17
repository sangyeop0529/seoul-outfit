import type { Weather } from '../types'
import { edition } from '../editions'
import { isRain, isSnow } from './weatherCode'

/** 비 세기 0 약함 / 1 보통 / 2 강함 (기상청 기준: 시간당 3mm 미만 약함, 15mm 미만 보통, 그 이상 강함) */
export type RainLevel = 0 | 1 | 2
export const rainLevel = (mm: number): RainLevel => (mm >= 15 ? 2 : mm >= 3 ? 1 : 0)

export interface RainOutlook {
  kind: 'rain' | 'snow'
  level: RainLevel
  /** now: 지금 오는 중 / later: 앞으로 시작 */
  state: 'now' | 'later'
  /** now면 그치는 시각, later면 시작 시각 (없으면 24시간 안에 그치지 않음) */
  at?: { hour: number; tomorrow: boolean }
}

type Hour = NonNullable<Weather['hours']>[number]
/** 비·눈이 오는 시간인지 (예보 코드가 비·눈이거나 강수량이 있을 때) */
const wet = (h: Hour) => isRain(h.code) || isSnow(h.code) || h.mm >= 0.2

/** 지금 비가 오는지 (실황 강수량이나 코드) */
export const isRainingNow = (w: Weather) => w.precipitation > 0 || isRain(w.code) || isSnow(w.code)

/** 지금 보여줄 비 세기 (비 효과의 양을 정하는 데 씀) */
export function currentRainLevel(w: Weather): RainLevel {
  return rainLevel(Math.max(w.precipitation, w.hours?.[0]?.mm ?? 0))
}

const parts = (time: string, today: string) => ({ hour: Number(time.slice(11, 13)), tomorrow: time.slice(0, 10) !== today.slice(0, 10) })

/** 지금부터 24시간 안의 비(눈): 오는 중이면 언제 그치는지, 아니면 언제 시작하는지와 세기 */
export function rainOutlook(w: Weather): RainOutlook | null {
  const hours = w.hours ?? []
  const today = w.updatedAt
  if (isRainingNow(w)) {
    const kind = isSnow(w.code) ? 'snow' : 'rain'
    // 지금 시각 다음 시간부터 처음으로 비가 멈추는 시각
    const stop = hours.findIndex((h, i) => i > 0 && !wet(h))
    const run = stop === -1 ? hours : hours.slice(0, stop)
    const mm = Math.max(w.precipitation, ...run.map((h) => h.mm))
    return { kind, level: rainLevel(mm), state: 'now', at: stop === -1 ? undefined : parts(hours[stop].time, today) }
  }
  const first = hours.findIndex(wet)
  if (first === -1) return null
  let end = first
  while (end < hours.length && wet(hours[end])) end++
  const run = hours.slice(first, end)
  return {
    kind: isSnow(hours[first].code) ? 'snow' : 'rain',
    level: rainLevel(Math.max(...run.map((h) => h.mm))),
    state: 'later',
    at: parts(hours[first].time, today),
  }
}

/** 화면에 보여줄 한 줄 (비 소식이 없으면 null) */
export function rainOutlookText(w: Weather): string | null {
  const o = rainOutlook(w)
  if (!o) return null
  const when = o.at ? edition.ui.hourLabel(o.at.hour, o.at.tomorrow) : null
  return o.state === 'now' ? edition.ui.rain.now(o.kind, o.level, when) : edition.ui.rain.later(o.kind, o.level, when ?? '')
}
