/**
 * 시즌 한정 옷차림 그림. 기간 안에는 가장 추운 구간(tiers개)의 그림을 시즌 의상으로 바꿔 보여준다.
 * 그림 파일 이름: 기본 `outfit_08.webp` → `outfit_08_xmas.webp` (비 오는 날 `outfit_08_xmas_rain.webp`)
 * 시즌 그림이 아직 없으면 기본 그림으로 자동 대체되니, 기간만 지나면 코드를 지우지 않아도 된다.
 */
export interface Season {
  id: string // 파일 이름에 붙는 말 (예: xmas)
  from: string // 'MM-DD' (포함)
  to: string // 'MM-DD' (포함)
  tiers: number // 가장 추운 쪽 몇 개 구간에 적용할지
}

export const SEASONS: Season[] = [{ id: 'xmas', from: '12-18', to: '12-26', tiers: 2 }]

/** 해당 시간대의 오늘 날짜(MM-DD)가 기간 안에 있는 시즌 */
export function activeSeason(timeZone: string, now: Date = new Date()): Season | null {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, month: '2-digit', day: '2-digit' }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const md = `${get('month')}-${get('day')}`
  return SEASONS.find((s) => md >= s.from && md <= s.to) ?? null
}
