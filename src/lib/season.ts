/**
 * 시즌 한정 옷차림 그림. 기간 안에는 가장 추운 구간(tiers개)의 그림을 시즌 의상으로 바꿔 보여준다.
 * 그림 파일 이름: 기본 `outfit_08.webp` → `outfit_08_xmas.webp` (비 오는 날 `outfit_08_xmas_rain.webp`)
 * 시즌 그림이 아직 없으면 기본 그림으로 자동 대체되니, 기간만 지나면 코드를 지우지 않아도 된다.
 *
 * from/to: 'MM-DD'(매년 반복) 또는 'YYYY-MM-DD'(그 해만). 설날처럼 해마다 날짜가 바뀌는 시즌은 해마다 한 줄씩 추가한다.
 * editions: 적용할 버전 (생략하면 전체)
 */
export interface Season {
  id: string // 파일 이름에 붙는 말 (예: xmas)
  from: string
  to: string
  tiers: number // 가장 추운 쪽 몇 개 구간에 적용할지
  editions?: string[]
}

export const SEASONS: Season[] = [
  { id: 'xmas', from: '12-18', to: '12-26', tiers: 2 },
  // 설날 (한국판·키즈판만). 월력요항 기준: 연휴 + 대체공휴일 앞뒤로 이틀 여유
  { id: 'seollal', from: '2027-02-04', to: '2027-02-09', tiers: 2, editions: ['kr', 'kids'] },
  // 이후 해는 월력요항(우주항공청) 확인 후 추가: 2028-01-26(설날) 등
]

/** 해당 시간대의 오늘 날짜가 기간 안에 있는 시즌 (editionId를 주면 그 버전에 해당하는 시즌만) */
export function activeSeason(timeZone: string, now: Date = new Date(), editionId?: string): Season | null {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const md = `${get('month')}-${get('day')}`
  const ymd = `${get('year')}-${md}`
  return (
    SEASONS.find((s) => {
      if (s.editions && editionId && !s.editions.includes(editionId)) return false
      const v = s.from.length === 5 ? md : ymd
      return v >= s.from && v <= s.to
    }) ?? null
  )
}
