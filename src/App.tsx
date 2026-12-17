import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Condition, DayForecast, HourForecast, Weather } from './types'
import { fetchWeatherAuto, fetchWeekly } from './lib/weather'
import { describeWeather, isSnow } from './lib/weatherCode'
import { getCondition, getTier, recommendOutfit } from './lib/outfit'
import { skyCss, skyFor, type Sky } from './lib/sky'
import { CITIES, loadSavedPlace, nearestCity, savePlace, type Place } from './data/cities'
import { fetchAir, type Air } from './lib/air'
import { edition } from './editions'
import { currentRainLevel, type RainLevel } from './lib/rain'
import { setSensLevel, skipSensPrompt, SENS_DEFAULT, useSensAsked, useSensLevel } from './lib/sensitivity'
import { disablePush, enablePush, LEADS, setLead, syncPush, usePush } from './lib/push'
import { AM_HOURS, PM_HOURS, setCommute, useCommute, type Commute } from './lib/commute'

const FEEDBACK_URL = (import.meta.env.VITE_FEEDBACK_URL ?? '').trim()
const feedbackUrl = FEEDBACK_URL.startsWith('https://') ? FEEDBACK_URL : ''

type Status = 'loading' | 'error' | 'done'

/** 화면으로 돌아왔을 때 이 시간보다 오래된 날씨면 새로 받아온다 */
const STALE_MS = 10 * 60 * 1000 // 10분

export default function App() {
  const sensLevel = useSensLevel() // 체감 설정이 바뀌면 화면 전체가 다시 그려지게 구독
  const sensAsked = useSensAsked()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const push = usePush()
  const commute = useCommute() // 출퇴근 시간이 바뀌면 날씨를 그 시각 기준으로 다시 받는다
  const [place, setPlace] = useState<Place>(loadSavedPlace)
  // 출근 전 알림이 켜져 있으면, 장소·출근 시간·체감·알림 시각이 바뀔 때마다 서버의 내 설정도 맞춘다 (앱을 열 때도 한 번)
  useEffect(() => {
    if (push.status === 'on') void syncPush(place)
  }, [push.status, push.lead, place, commute.am, sensLevel])
  const [weather, setWeather] = useState<Weather | null>(null)
  const [weekly, setWeekly] = useState<DayForecast[]>([])
  const [weeklyJma, setWeeklyJma] = useState(false) // 일본판: 주간 예보에 일본 기상청 값을 썼는지 (출처 표시용)
  const [air, setAir] = useState<Air | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const [locating, setLocating] = useState(false)
  const lastLoadedAt = useRef(0) // 마지막으로 날씨를 받은 시각 (ms)
  const requestId = useRef(0) // 늦게 도착한 이전 요청 결과를 버리기 위한 번호

  const load = useCallback(
    (signal?: AbortSignal) => {
      const id = ++requestId.current
      setStatus('loading')
      // 미세먼지는 날씨와 따로 받는다 (실패해도 화면에는 영향 없음)
      if (edition.air) {
        fetchAir(place.lat, place.lon, signal)
          .then((a) => id === requestId.current && setAir(a))
          .catch(() => id === requestId.current && setAir(null))
      }
      fetchWeatherAuto(place.lat, place.lon, signal, place.jmaOffice)
        .then((w) => {
          if (id !== requestId.current) return // 그 사이 지역이 바뀌었으면 무시
          setWeather(w)
          setStatus('done')
          lastLoadedAt.current = Date.now()
          // 주간: 기상청 데이터면 응답에 포함되어 있고, 대체(Open-Meteo)일 때만 따로 받는다
          // 일본판은 Open-Meteo + 일본 기상청을 합친 주간이 응답에 들어 있다
          setWeeklyJma(w.source === 'jma')
          if (w.source === 'kma' || edition.weather === 'jma') setWeekly(w.daily ?? [])
          else
            fetchWeekly(place.lat, place.lon, signal)
              .then((days) => id === requestId.current && setWeekly(days))
              .catch(() => id === requestId.current && setWeekly([]))
        })
        .catch((e: unknown) => {
          if (signal?.aborted || id !== requestId.current) return
          setError(e instanceof Error ? e.message : edition.ui.unknownError)
          setStatus('error')
        })
    },
    // commute는 함수 안에서 직접 쓰지 않지만(weather.ts가 읽음), 바뀔 때 다시 받으려고 의존성에 둔다
    [place, commute],
  )

  // 처음 열 때, 그리고 지역이 바뀔 때마다 날씨 받기
  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  // 앱(탭)으로 다시 돌아왔을 때 10분이 지났으면 자동 새로고침
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoadedAt.current > STALE_MS) {
        load()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  const changePlace = (next: Place) => {
    setWeekly([])
    setWeeklyJma(false)
    setAir(null)
    setWeather(null) // 이전 지역 날씨가 새 지역 이름으로 잠깐 보이지 않게 (스켈레톤 표시)
    setPlace(next)
    savePlace(next)
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      alertLocation(edition.ui.noGeolocation)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        const near = nearestCity(coords.latitude, coords.longitude)
        changePlace({
          id: 'gps',
          name: edition.ui.myLocationName(near.name),
          lat: coords.latitude,
          lon: coords.longitude,
          jmaOffice: near.jmaOffice, // 일본판 주간예보는 가장 가까운 도시의 예보 지역을 쓴다
        })
      },
      () => {
        setLocating(false)
        alertLocation(edition.ui.geolocationFailed)
      },
      { timeout: 10000, maximumAge: 10 * 60 * 1000 },
    )
  }

  const alertLocation = (msg: string) => {
    setError(msg)
    setStatus('error')
  }

  const sky: Sky = weather ? skyFor(weather.temp, getCondition(weather)) : { top: '#B9C3D3', bottom: '#EEF1F5' }
  const condition = weather ? getCondition(weather) : 'clear'
  const fxKind = weather ? pickFx(weather, condition) : null

  return (
    <div className="page" style={{ '--sky-top': sky.top, '--sky-bottom': sky.bottom } as CSSProperties}>
      <section className="sky">
        {fxKind && <WeatherFx kind={fxKind} rainLevel={weather ? currentRainLevel(weather) : 0} />}

        <header className="bar">
          <label className="place">
            <PinIcon />
            <span className="place-name">{place.name}</span>
            <ChevronIcon />
            <select
              aria-label={edition.ui.selectPlace}
              value={place.id}
              onChange={(e) => {
                const city = CITIES.find((c) => c.id === e.target.value)
                if (city) changePlace(city)
              }}
            >
              {place.id === 'gps' && <option value="gps">{place.name}</option>}
              {CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="bar-actions">
            <button className="icon-btn" onClick={useMyLocation} disabled={locating} aria-label={edition.ui.myLocation.label} title={edition.ui.myLocation.title}>
              <LocateIcon />
            </button>
            <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label={edition.ui.settings.open} title={edition.ui.settings.open}>
              <SettingsIcon />
            </button>
            <button className="icon-btn" onClick={() => load()} disabled={status === 'loading'} aria-label={edition.ui.refresh.label} title={edition.ui.refresh.title}>
              <RefreshIcon spinning={status === 'loading' && !!weather} />
            </button>
          </div>
        </header>

        {weather ? <Hero weather={weather} /> : <HeroSkeleton />}
      </section>

      <section className="sheet">
        {status === 'error' && (
          <p className="notice" role="alert">
            {error} {edition.ui.retryHint}
          </p>
        )}
        {weather ? <Details weather={weather} weekly={weekly} weeklyJma={weeklyJma} air={air} placeName={place.name} /> : <DetailsSkeleton />}
      </section>
      {weather && !sensAsked && <SensSheet />}
      {settingsOpen && <SettingsSheet place={place} onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}

/** 날씨 기준 시각("2026-12-15T15:00", 그 지역 시간)의 날짜 → "12월 15일 (화)" */
function todayLabel(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return edition.ui.dateLabel(m, d, edition.ui.weekdays[new Date(y, m - 1, d).getDay()])
}

/** 하늘 위: 한 줄 답 + 지금 날씨 + 그림 (발이 아래 시트 위에 서 있게) */
function Hero({ weather: w }: { weather: Weather }) {
  const outfit = recommendOutfit(w)
  const sky = describeWeather(w.code)
  return (
    <div className="hero">
      <p className="date">{todayLabel(w.updatedAt)}</p>
      <h1 className="answer">{outfit.headline}</h1>
      <p className="temp" aria-label={edition.ui.nowAria(Math.round(w.temp))}>
        {Math.round(w.temp)}°
      </p>
      <p className="now">
        {edition.ui.nowLine(sky.text, Math.round(w.feelsLike))}
      </p>
      <p className="range">
        {edition.ui.todayLine(Math.round(w.todayMin), Math.round(w.todayMax), w.rainChance)}
      </p>
      <figure className="figure">
        <FallbackImg key={outfit.images.join()} className="figure-img" srcs={outfit.images} alt={edition.figureAlt(outfit.label)} />
      </figure>
    </div>
  )
}

/** 시트: 옷 목록, 안내, 미세먼지, 출퇴근(등하원), 이번 주 */
function Details({
  weather: w,
  weekly,
  weeklyJma,
  air,
  placeName,
}: {
  weather: Weather
  weekly: DayForecast[]
  weeklyJma: boolean
  air: Air | null
  placeName: string
}) {
  const outfit = recommendOutfit(w, air?.grade)
  const c = edition.commute
  const time = w.updatedAt.slice(11, 16)
  const commute = [
    { title: c.morning.title, hour: w.commute.morning },
    { title: c.evening.title, hour: w.commute.evening },
  ].sort((a, b) => a.hour.time.localeCompare(b.hour.time)) // 시간이 빠른 쪽이 먼저

  return (
    <>
      <div className="wear">
        <p className="wear-label">{outfit.label}</p>
        <ul className="items">
          {outfit.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        {outfit.tips.length > 0 && (
          <ul className="tips">
            {outfit.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        )}
        {air && (
          <p className={`air air-${air.grade}`}>
            <span className="air-dot" aria-hidden />
            {edition.ui.airLabel} <strong>{edition.ui.airGrade[air.grade]}</strong>
            <span className="air-values">
              {edition.ui.airValues(air.pm10, air.pm25)}
            </span>
          </p>
        )}
      </div>

      <section className="block">
        <h2>{c.heading}</h2>
        <div className="commute">
          {commute.map(({ title, hour }) => (
            <CommuteCol key={title} title={title} hour={hour} today={w.updatedAt} />
          ))}
        </div>
      </section>

      {weekly.length > 0 && (
        <section className="block">
          <h2>{edition.ui.weekHeading}</h2>
          <ul className="week">
            {weekly.map((d) => (
              <WeekDay key={d.date} day={d} />
            ))}
          </ul>
        </section>
      )}

      <footer className="footer">
        {edition.ui.updatedAt(placeName, time)}
        <br />
        {edition.ui.weatherSource}{' '}
        {w.source === 'kma' ? (
          <a href="https://www.weather.go.kr/" target="_blank" rel="noreferrer">{edition.ui.kmaName}</a>
        ) : (
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
        )}
        {weeklyJma && weekly.length > 0 && (
          <>
            <br />
            {edition.ui.weeklyLabel}{' '}
            <a href="https://www.jma.go.jp/" target="_blank" rel="noreferrer">
              {edition.ui.jmaName}
            </a>
            {edition.ui.processedNote}
          </>
        )}
        {air && (
          <>
            <br />
            {edition.ui.airLabel}{' '}
            {air.source === 'airkorea' ? (
              <>
                <a href="https://www.airkorea.or.kr/" target="_blank" rel="noreferrer">
                  {edition.ui.airKoreaName}
                </a>{' '}
                {edition.ui.airKoreaNote(air.station ?? '')}
              </>
            ) : (
              <>
                <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">
                  Open-Meteo·CAMS
                </a>{' '}
                {edition.ui.forecastNote}
              </>
            )}
          </>
        )}
        <div className="help">
          {feedbackUrl && (
            <a className="help-feedback" href={feedbackUrl} target="_blank" rel="noreferrer">
              {edition.ui.help.feedback}
            </a>
          )}
          <details>
            <summary>{edition.ui.help.guideTitle}</summary>
            <p>{edition.ui.help.guideIos}</p>
            <p>{edition.ui.help.guideAndroid}</p>
          </details>
          <details>
            <summary>{edition.ui.help.privacyTitle}</summary>
            {edition.ui.help.privacy.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </details>
        </div>
      </footer>
    </>
  )
}

/** 추위·더위 5단계 고르기 (하단 설정은 바로 저장, 첫 방문 안내는 value/onChange로 임시 선택) */
function SensChoices({ value, onChange }: { value?: number; onChange?: (i: number) => void }) {
  const saved = useSensLevel()
  const level = value ?? saved
  return (
    <div className="sens-choices" role="radiogroup" aria-label={edition.ui.sens.question}>
      {edition.ui.sens.levels.map((label, i) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={i === level}
          className={i === level ? 'sens-chip on' : 'sens-chip'}
          onClick={() => (onChange ? onChange(i) : setSensLevel(i))}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** 한 줄 시각 고르기: 라벨 + 시간 칩 */
function HourRow({ label, hours, value, onChange }: { label: string; hours: readonly number[]; value: number; onChange: (h: number) => void }) {
  return (
    <div className="hour-row" role="radiogroup" aria-label={label}>
      <span className="hour-label">{label}</span>
      <div className="hour-chips" style={{ '--cols': hours.length <= 7 ? hours.length : 5 } as CSSProperties}>
        {hours.map((h) => (
          <button
            key={h}
            type="button"
            role="radio"
            aria-checked={h === value}
            className={h === value ? 'sens-chip hour-chip on' : 'sens-chip hour-chip'}
            onClick={() => onChange(h)}
          >
            {edition.ui.commuteSet.hour(h)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** 출근·퇴근(등원·하원) 시각 고르기. 하단 설정에서는 누르는 즉시 저장 */
function CommuteChoices({ value, onChange }: { value?: Commute; onChange?: (c: Commute) => void }) {
  const saved = useCommute()
  const c = value ?? saved
  const change = (next: Commute) => (onChange ? onChange(next) : setCommute(next))
  return (
    <div className="hour-rows">
      <HourRow label={edition.commute.morning.title} hours={AM_HOURS} value={c.am} onChange={(am) => change({ ...c, am })} />
      <HourRow label={edition.commute.evening.title} hours={PM_HOURS} value={c.pm} onChange={(pm) => change({ ...c, pm })} />
    </div>
  )
}

/** 출근 전 알림 켜기·끄기 (서버 키가 설정되지 않은 배포에서는 보이지 않는다) */
function PushSection({ place }: { place: Place }) {
  const { status, busy, lead, error } = usePush()
  const t = edition.ui.push
  if (status === 'unavailable') return null
  const note = status === 'ios-install' ? t.iosInstall : status === 'unsupported' ? t.unsupported : status === 'denied' ? t.denied : ''
  const canToggle = status === 'on' || status === 'off'
  const on = status === 'on'
  return (
    <section className="set-card">
      <div className="set-card-head">
        <h3>{t.title}</h3>
        {canToggle && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={on ? t.on : t.off}
            className={on ? 'push-switch on' : 'push-switch'}
            disabled={busy}
            onClick={() => (on ? disablePush() : enablePush(place))}
          />
        )}
      </div>
      {on && (
        <div className="hour-row push-lead" role="radiogroup" aria-label={t.leadLabel}>
          <span className="hour-label">{t.leadLabel}</span>
          <div className="hour-chips" style={{ '--cols': LEADS.length } as CSSProperties}>
            {LEADS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={m === lead} className={m === lead ? 'sens-chip hour-chip on' : 'sens-chip hour-chip'} onClick={() => setLead(m)}>
                {t.lead(m)}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="set-hint">{t.desc}</p>
      {(note || error) && <p className="set-hint push-note" role="status">{note || error}</p>}
    </section>
  )
}

/** 설정창용 체감 고르기: 5칸 눈금 + 고른 문구 한 줄 */
function SensScale() {
  const level = useSensLevel()
  const levels = edition.ui.sens.levels
  return (
    <>
      <div className="sens-scale" role="radiogroup" aria-label={edition.ui.sens.question}>
        <span aria-hidden="true">🥶</span>
        {levels.map((label, i) => (
          <button key={label} type="button" role="radio" aria-checked={i === level} aria-label={label} className={i === level ? 'on' : ''} onClick={() => setSensLevel(i)} />
        ))}
        <span aria-hidden="true">🥵</span>
      </div>
      <div className="sens-current">{levels[level]}</div>
    </>
  )
}

/** 상단 설정 버튼으로 여는 설정창: 바꾸는 즉시 저장 */
function SettingsSheet({ place, onClose }: { place: Place; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sens-sheet settings-sheet" role="dialog" aria-modal="true" aria-label={edition.ui.settings.title}>
        <div className="settings-head">
          <strong>{edition.ui.settings.title}</strong>
          <button type="button" className="settings-close" onClick={onClose}>
            {edition.ui.settings.close}
          </button>
        </div>
        <section className="set-card">
          <h3>{edition.ui.commuteSet.title(edition.commute.morning.title, edition.commute.evening.title)}</h3>
          <CommuteChoices />
          <p className="set-hint">{edition.ui.commuteSet.hint}</p>
        </section>
        <section className="set-card">
          <h3>{edition.ui.sens.title}</h3>
          <SensScale />
          <p className="set-hint">{edition.ui.sens.hint}</p>
        </section>
        <PushSection place={place} />
      </div>
    </>
  )
}

/** 처음 방문했을 때 한 번만 보이는 하단 안내: 출퇴근 시간 + 체감 설정 */
function SensSheet() {
  const saved = useCommute()
  const [draft, setDraft] = useState<Commute>(saved)
  const [sens, setSens] = useState(SENS_DEFAULT)
  const finish = () => {
    setCommute(draft)
    setSensLevel(sens) // 첫 방문 안내는 이걸로 닫힌다
  }
  return (
    <div className="sens-sheet" role="dialog" aria-label={edition.ui.commuteSet.title(edition.commute.morning.title, edition.commute.evening.title)}>
      <strong>{edition.ui.commuteSet.title(edition.commute.morning.title, edition.commute.evening.title)}</strong>
      <CommuteChoices value={draft} onChange={setDraft} />
      <strong className="sheet-sub">{edition.ui.sens.question}</strong>
      <SensChoices value={sens} onChange={setSens} />
      <p>{edition.ui.sens.sheetDesc}</p>
      <button type="button" className="sheet-done" onClick={finish}>
        {edition.ui.commuteSet.done}
      </button>
      <button type="button" className="sens-skip" onClick={skipSensPrompt}>
        {edition.ui.sens.skip}
      </button>
    </div>
  )
}

function CommuteCol({ title, hour, today }: { title: string; hour: HourForecast; today: string }) {
  const tier = getTier(hour.temp)
  const isTomorrow = hour.time.slice(0, 10) !== today.slice(0, 10)
  const h = Number(hour.time.slice(11, 13))
  const timeLabel = edition.ui.hourLabel(h, isTomorrow)
  return (
    <div className="commute-col">
      <p className="commute-when">
        <strong>{title}</strong> {timeLabel}
      </p>
      <p className="commute-temp">
        {Math.round(hour.temp)}°<span>{edition.ui.feelsShort(Math.round(hour.feelsLike))}</span>
      </p>
      <p className="commute-wear">
        {/* 옷 이름 중간에서 줄이 바뀌지 않게 이름마다 묶고, 구분 기호에서만 줄바꿈 */}
        {tier.items.slice(0, 2).map((item, i, arr) => {
          const sep = i < arr.length - 1 ? edition.ui.listSep : ''
          return (
            <span key={item}>
              {/* 구분 기호는 앞 단어에 붙여서 다음 줄 맨 앞에 오지 않게 ("、" 다음, ", " 의 공백에서만 줄바꿈) */}
              <span className="nowrap">{item + sep.trimEnd()}</span>
              {sep.endsWith(' ') ? ' ' : ''}
            </span>
          )
        })}
      </p>
      {hour.rainChance >= 50 && <p className="commute-rain">{edition.ui.umbrellaShort(hour.rainChance)}</p>}
    </div>
  )
}

/** 좁은 칸에 들어가도록 줄인 옷 이름 */
const SHORT_WEAR = edition.shortWear

/** 이번 주 하루: 그날의 하늘 색 조각 + 요일 + 대표 옷 + 기온 */
function WeekDay({ day }: { day: DayForecast }) {
  const [y, m, d] = day.date.split('-').map(Number)
  const weekday = edition.ui.weekdays[new Date(y, m - 1, d).getDay()]
  const avg = (day.min + day.max) / 2 // 하루 옷차림은 최저·최고의 중간 기온으로 판단
  const tier = getTier(avg)
  const cond = isSnow(day.code) ? 'snow' : day.rainChance >= 50 ? 'rain' : 'clear'
  return (
    <li className="day">
      <span className="day-sky" style={{ background: skyCss(skyFor(avg, cond)) }}>
        <WeatherGlyph code={day.code} cond={cond} />
      </span>
      <span className="day-name">
        {weekday}
        <small>{edition.ui.dayOfMonth(d)}</small>
      </span>
      <span className="day-wear">{SHORT_WEAR[tier.items[0]] ?? tier.items[0]}</span>
      <span className="day-temp">
        {Math.round(day.min)}°/{Math.round(day.max)}°
      </span>
    </li>
  )
}

/** 날씨를 받아오는 동안 실제 화면과 같은 자리에 회색 틀 */
function HeroSkeleton() {
  return (
    <div className="hero" aria-busy="true" aria-label={edition.ui.loading}>
      <div className="sk sk-answer" />
      <div className="sk sk-line" />
      <div className="figure">
        <div className="sk sk-figure" />
      </div>
    </div>
  )
}

function DetailsSkeleton() {
  return (
    <div aria-hidden>
      <div className="sk sk-line short" />
      <div className="sk sk-line" />
      <div className="sk sk-block" />
    </div>
  )
}

/** 후보 이미지를 앞에서부터 시도하고, 전부 없으면 숨긴다 (비 그림이 없을 때 기본 그림으로) */
function FallbackImg({ srcs, alt, className }: { srcs: string[]; alt: string; className: string }) {
  const [index, setIndex] = useState(0)
  if (index >= srcs.length) return null
  return <img className={className} src={srcs[index]} alt={alt} onError={() => setIndex((i) => i + 1)} />
}

// 빗방울·눈송이 위치와 속도 (렌더링마다 바뀌지 않게 고정값)
const DROPS = Array.from({ length: 24 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 0.53) % 1.6).toFixed(2),
  duration: (0.9 + ((i * 0.29) % 0.7)).toFixed(2),
}))

type FxKind = 'rain' | 'snow' | 'wind' | 'sun'

/** 효과는 한 번에 하나만: 비·눈 > 바람 > 햇빛 */
function pickFx(w: Weather, condition: Condition): FxKind | null {
  if (condition !== 'clear') return condition
  if (w.windSpeed >= 7) return 'wind'
  const hour = new Date().getHours()
  if (w.code <= 1 && w.temp >= 23 && hour >= 7 && hour < 18) return 'sun'
  return null
}

const GUSTS = [
  { top: 14, width: 90, delay: 0, duration: 3.2 },
  { top: 30, width: 140, delay: 1.1, duration: 3.8 },
  { top: 46, width: 70, delay: 2.3, duration: 2.9 },
  { top: 62, width: 120, delay: 0.6, duration: 3.5 },
  { top: 78, width: 80, delay: 1.8, duration: 3.1 },
]
const LEAVES = [
  { top: 24, delay: 0.4, duration: 5.5 },
  { top: 52, delay: 2.6, duration: 6.2 },
  { top: 70, delay: 4.1, duration: 5.8 },
]

/** 하늘 전체에 깔리는 날씨 효과 */
/** 비 세기별 빗방울 수 (약함·보통·강함). 눈은 늘 같은 양 */
const DROP_COUNT = [10, 18, 24]

function WeatherFx({ kind, rainLevel }: { kind: FxKind; rainLevel: RainLevel }) {
  if (kind === 'sun') {
    return (
      <div className="fx fx-sun" aria-hidden>
        <span className="sun-glow" />
        <span className="sun-rays" />
      </div>
    )
  }
  if (kind === 'wind') {
    return (
      <div className="fx fx-wind" aria-hidden>
        {GUSTS.map((g, i) => (
          <span
            key={`g${i}`}
            className="gust"
            style={{ top: `${g.top}%`, width: g.width, animationDelay: `${g.delay}s`, animationDuration: `${g.duration}s` }}
          />
        ))}
        {LEAVES.map((l, i) => (
          <span
            key={`l${i}`}
            className="leaf"
            style={{ top: `${l.top}%`, animationDelay: `${l.delay}s`, animationDuration: `${l.duration}s` }}
          />
        ))}
      </div>
    )
  }
  return (
    <div className={`fx fx-${kind}`} aria-hidden>
      {DROPS.slice(0, kind === 'rain' ? DROP_COUNT[rainLevel] : DROPS.length).map((d, i) => (
        <span
          key={i}
          style={{
            left: `${d.left}%`,
            animationDelay: `${kind === 'snow' ? Number(d.delay) * 2 : d.delay}s`,
            animationDuration: `${kind === 'snow' ? Number(d.duration) * 4 : d.duration}s`,
          }}
        />
      ))}
    </div>
  )
}

// ---------- 아이콘 (선 아이콘, 앱 아이콘과 같은 굵은 둥근 선) ----------
const iconProps = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}
const PinIcon = () => (
  <svg {...iconProps} width={18} height={18}>
    <path d="M12 21s-6-5.3-6-11a6 6 0 1 1 12 0c0 5.7-6 11-6 11z" />
    <circle cx="12" cy="10" r="2.2" />
  </svg>
)
const ChevronIcon = () => (
  <svg {...iconProps} width={16} height={16}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)
const LocateIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="2" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </svg>
)
const SettingsIcon = () => (
  <svg {...iconProps}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </svg>
)
const RefreshIcon = ({ spinning }: { spinning: boolean }) => (
  <svg {...iconProps} className={spinning ? 'spin' : undefined}>
    <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4" />
  </svg>
)

/** 이번 주 날씨 아이콘: 앱 아이콘과 같은 둥근 선 스타일 */
function WeatherGlyph({ code, cond }: { code: number; cond: 'clear' | 'rain' | 'snow' }) {
  const props = { ...iconProps, width: 22, height: 22, strokeWidth: 1.8 }
  const cloud = <path d="M7 17h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 7 10a3.5 3.5 0 0 0 0 7z" />
  if (cond === 'snow')
    return (
      <svg {...props} aria-label={edition.ui.weather.snow}>
        <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
        <path d="m10 4.5 2 1.5 2-1.5M10 19.5l2-1.5 2 1.5" />
      </svg>
    )
  if (cond === 'rain')
    return (
      <svg {...props} aria-label={edition.ui.weather.rain}>
        <path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 7 7a3.5 3.5 0 0 0 0 7z" />
        <path d="M9 17.5 8 20M13 17.5 12 20M17 17.5 16 20" />
      </svg>
    )
  if (code === 0)
    return (
      <svg {...props} aria-label={edition.ui.weather.clear}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
      </svg>
    )
  if (code <= 2)
    return (
      <svg {...props} aria-label={edition.ui.weather.partly}>
        <circle cx="9" cy="8" r="3" />
        <path d="M9 2.5v1M3.5 8h1M5.1 4.1l.7.7M12.9 4.1l-.7.7" />
        <path d="M9 19h8a3.5 3.5 0 0 0 .4-7A4.8 4.8 0 0 0 9 13a3 3 0 0 0 0 6z" />
      </svg>
    )
  return (
    <svg {...props} aria-label={edition.ui.weather.cloudy}>
      {cloud}
    </svg>
  )
}
