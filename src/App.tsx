import { useCallback, useEffect, useRef, useState } from 'react'
import type { DayForecast, HourForecast, Weather } from './types'
import { fetchWeatherAuto, fetchWeekly } from './lib/weather'
import { describeWeather, isSnow } from './lib/weatherCode'
import { getTier, recommendOutfit } from './lib/outfit'
import { shareCard } from './lib/shareCard'
import { CITIES, loadSavedPlace, nearestCityName, savePlace, type Place } from './data/cities'

type Status = 'loading' | 'error' | 'done'

/** 화면으로 돌아왔을 때 이 시간보다 오래된 날씨면 새로 받아온다 */
const STALE_MS = 10 * 60 * 1000 // 10분

export default function App() {
  const [place, setPlace] = useState<Place>(loadSavedPlace)
  const [weather, setWeather] = useState<Weather | null>(null)
  const [weekly, setWeekly] = useState<DayForecast[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const [locating, setLocating] = useState(false)
  const [sharing, setSharing] = useState(false)
  const lastLoadedAt = useRef(0) // 마지막으로 날씨를 받은 시각 (ms)
  const requestId = useRef(0) // 늦게 도착한 이전 요청 결과를 버리기 위한 번호

  const load = useCallback(
    (signal?: AbortSignal) => {
      const id = ++requestId.current
      setStatus('loading')
      // 주간 예보는 따로 받고, 실패해도 메인 화면에는 영향 없게
      fetchWeekly(place.lat, place.lon, signal)
        .then((days) => id === requestId.current && setWeekly(days))
        .catch(() => id === requestId.current && setWeekly([]))
      fetchWeatherAuto(place.lat, place.lon, signal)
        .then((w) => {
          if (id !== requestId.current) return // 그 사이 지역이 바뀌었으면 무시
          setWeather(w)
          setStatus('done')
          lastLoadedAt.current = Date.now()
        })
        .catch((e: unknown) => {
          if (signal?.aborted || id !== requestId.current) return
          setError(e instanceof Error ? e.message : '알 수 없는 오류')
          setStatus('error')
        })
    },
    [place],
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
    setWeather(null) // 이전 지역 날씨가 새 지역 이름으로 잠깐 보이지 않게 (스켈레톤 표시)
    setPlace(next)
    savePlace(next)
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      alertLocation('이 브라우저는 위치 기능을 지원하지 않아요.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        changePlace({
          id: 'gps',
          name: `내 위치 (${nearestCityName(coords.latitude, coords.longitude)} 근처)`,
          lat: coords.latitude,
          lon: coords.longitude,
        })
      },
      () => {
        setLocating(false)
        alertLocation('위치를 가져오지 못했어요. 위치 권한을 확인하거나 도시를 직접 골라 주세요.')
      },
      { timeout: 10000, maximumAge: 10 * 60 * 1000 },
    )
  }

  const share = async () => {
    if (!weather) return
    setSharing(true)
    try {
      await shareCard({ weather, outfit: recommendOutfit(weather), placeName: place.name })
    } catch {
      setError('공유 이미지를 만들지 못했어요.')
      setStatus('error')
    } finally {
      setSharing(false)
    }
  }

  const alertLocation = (msg: string) => {
    setError(msg)
    setStatus('error')
  }

  return (
    <main className="app">
      <header className="header">
        <h1>오늘 뭐 입지?</h1>
        <div className="header-actions">
          <button className="refresh" onClick={share} disabled={!weather || sharing}>
            {sharing ? '만드는 중…' : '공유'}
          </button>
          <button className="refresh" onClick={() => load()} disabled={status === 'loading'}>
            새로고침
          </button>
        </div>
      </header>

      <div className="place-bar">
        <select
          className="place-select"
          aria-label="지역 선택"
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
        <button className="locate" onClick={useMyLocation} disabled={locating}>
          {locating ? '찾는 중…' : '📍 내 위치'}
        </button>
      </div>

      {status === 'loading' && !weather && <Skeleton />}

      {status === 'error' && (
        <p className="message error">
          {error}
          <br />
          잠시 후 다시 시도해 주세요.
        </p>
      )}

      {weather && <WeatherView weather={weather} weekly={weekly} placeName={place.name} />}
    </main>
  )
}

function WeatherView({ weather: w, weekly, placeName }: { weather: Weather; weekly: DayForecast[]; placeName: string }) {
  const sky = describeWeather(w.code)
  const outfit = recommendOutfit(w)
  const time = w.updatedAt.slice(11, 16) // "2026-12-14T11:30" → "11:30"

  return (
    <>
      {/* 날씨 + 옷차림을 한 카드에: 모바일 첫 화면에 다 보이게 */}
      <section className="card hero">
        <div className="hero-top">
          <div className="hero-info">
            <p className="sky">
              <span aria-hidden>{sky.icon}</span> {sky.text}
            </p>
            <p className="temp">{Math.round(w.temp)}°</p>
            <p className="feels">체감 {Math.round(w.feelsLike)}°</p>
            <p className="meta">
              {Math.round(w.todayMin)}° / {Math.round(w.todayMax)}°
              <br />
              강수 {w.rainChance}%
              <br />
              바람 {w.windSpeed.toFixed(1)}m/s
            </p>
          </div>
          <div className="outfit-visual">
            <FallbackImg
              key={outfit.images.join()}
              className="outfit-img"
              names={outfit.images}
              alt={`${outfit.label} 옷차림 일러스트`}
            />
            {outfit.condition !== 'clear' && <WeatherFx kind={outfit.condition} />}
          </div>
        </div>

        <div className="outfit">
          <h2>{outfit.label}</h2>
          <ul className="items">
            {outfit.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        {outfit.tips.length > 0 && (
          <ul className="tips">
            {outfit.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="commute">
        {[
          { title: '출근', hour: w.commute.morning },
          { title: '퇴근', hour: w.commute.evening },
        ]
          .sort((a, b) => a.hour.time.localeCompare(b.hour.time)) // 시간이 빠른 카드가 왼쪽
          .map(({ title, hour }) => (
            <CommuteCard key={title} title={title} hour={hour} today={w.updatedAt} />
          ))}
      </section>

      {weekly.length > 0 && (
        <section className="week">
          <h3>이번 주 옷차림</h3>
          <ul className="week-list">
            {weekly.map((d) => (
              <WeekDay key={d.date} day={d} />
            ))}
          </ul>
        </section>
      )}

      <footer className="footer">
        {time} 기준 · {placeName} · 날씨 데이터{' '}
        {w.source === 'kma' ? (
          <>
            <a href="https://www.weather.go.kr/" target="_blank" rel="noreferrer">기상청</a>
            {weekly.length > 0 && (
              <>
                {' '}· 주간{' '}
                <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
              </>
            )}
          </>
        ) : (
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
        )}
      </footer>
    </>
  )
}

function CommuteCard({ title, hour, today }: { title: string; hour: HourForecast; today: string }) {
  const tier = getTier(hour.temp)
  const isTomorrow = hour.time.slice(0, 10) !== today.slice(0, 10)
  const h = Number(hour.time.slice(11, 13))
  const timeLabel = `${isTomorrow ? '내일 ' : ''}${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시`

  return (
    <div className="card commute-card">
      <p className="commute-title">
        {title} <span>{timeLabel}</span>
      </p>
      <p className="commute-temp">
        {describeWeather(hour.code).icon} {Math.round(hour.temp)}°
        <span className="commute-feels">체감 {Math.round(hour.feelsLike)}°</span>
      </p>
      <p className="commute-label">{tier.label}</p>
      <p className="commute-items">{tier.items.slice(0, 2).join(' · ')}</p>
      {hour.rainChance >= 50 && <p className="commute-rain">☂️ 우산 {hour.rainChance}%</p>}
    </div>
  )
}

/** 날씨를 받아오는 동안 실제 화면과 같은 모양의 회색 틀을 보여준다 */
function Skeleton() {
  return (
    <div className="skeleton" aria-busy="true" aria-label="날씨를 불러오는 중">
      <div className="card hero">
        <div className="hero-top">
          <div className="hero-info">
            <div className="sk sk-line short" />
            <div className="sk sk-temp" />
            <div className="sk sk-line" />
          </div>
          <div className="sk sk-img" />
        </div>
        <div className="sk sk-line" />
      </div>
      <div className="commute">
        <div className="card commute-card"><div className="sk sk-line" /><div className="sk sk-line short" /></div>
        <div className="card commute-card"><div className="sk sk-line" /><div className="sk sk-line short" /></div>
      </div>
    </div>
  )
}

/** 후보 이미지를 앞에서부터 시도하고, 전부 없으면 숨긴다 (비/눈 그림이 아직 없을 때 기본 그림으로) */
function FallbackImg({ names, alt, className }: { names: string[]; alt: string; className: string }) {
  const [index, setIndex] = useState(0)
  if (index >= names.length) return null
  return (
    <img
      className={className}
      src={`/outfits/${names[index]}.png`}
      alt={alt}
      onError={() => setIndex((i) => i + 1)}
    />
  )
}

// 빗방울·눈송이 위치와 속도 (매번 랜덤이면 렌더링마다 바뀌어서 고정값으로)
const DROPS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 0.53) % 1.6).toFixed(2),
  duration: (0.9 + ((i * 0.29) % 0.7)).toFixed(2),
}))

/** 그림 위에 내리는 비·눈 효과 */
function WeatherFx({ kind }: { kind: 'rain' | 'snow' }) {
  return (
    <div className={`fx fx-${kind}`} aria-hidden>
      {DROPS.map((d, i) => (
        <span
          key={i}
          style={{
            left: `${d.left}%`,
            animationDelay: `${kind === 'snow' ? Number(d.delay) * 2 : d.delay}s`,
            animationDuration: `${kind === 'snow' ? Number(d.duration) * 3 : d.duration}s`,
          }}
        />
      ))}
    </div>
  )
}

/** 주간 옷차림 칩 하나: 요일, 대표 옷, 최저/최고, 비·눈 */
function WeekDay({ day }: { day: DayForecast }) {
  const [y, m, d] = day.date.split('-').map(Number)
  const weekday = '일월화수목금토'[new Date(y, m - 1, d).getDay()]
  // 하루 전체 옷차림은 최저·최고의 중간 기온으로 판단
  const tier = getTier((day.min + day.max) / 2)
  const mark = isSnow(day.code) ? '❄️' : day.rainChance >= 50 ? '☂️' : ''
  return (
    <li className="week-day">
      <span className="week-name">
        {weekday} <small>{m}/{d}</small>
      </span>
      <span className="week-item">{tier.items[0]}</span>
      <span className="week-temp">
        {Math.round(day.min)}° / {Math.round(day.max)}°
      </span>
      <span className="week-mark" aria-label={mark ? (mark === '❄️' ? '눈' : '비') : undefined}>
        {mark || '\u00a0'}
      </span>
    </li>
  )
}
