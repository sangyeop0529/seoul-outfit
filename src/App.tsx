import { useCallback, useEffect, useRef, useState } from 'react'
import type { HourForecast, Weather } from './types'
import { fetchSeoulWeather } from './lib/weather'
import { describeWeather } from './lib/weatherCode'
import { getTier, recommendOutfit } from './lib/outfit'

type Status = 'loading' | 'error' | 'done'

/** 화면으로 돌아왔을 때 이 시간보다 오래된 날씨면 새로 받아온다 */
const STALE_MS = 10 * 60 * 1000 // 10분

export default function App() {
  const [weather, setWeather] = useState<Weather | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const lastLoadedAt = useRef(0) // 마지막으로 날씨를 받은 시각 (ms)

  const load = useCallback((signal?: AbortSignal) => {
    setStatus('loading')
    fetchSeoulWeather(signal)
      .then((w) => {
        setWeather(w)
        setStatus('done')
        lastLoadedAt.current = Date.now()
      })
      .catch((e: unknown) => {
        if (signal?.aborted) return // 화면을 떠나서 취소된 요청은 무시
        setError(e instanceof Error ? e.message : '알 수 없는 오류')
        setStatus('error')
      })
  }, [])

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

  return (
    <main className="app">
      <header className="header">
        <h1>오늘 서울, 뭐 입지?</h1>
        <button className="refresh" onClick={() => load()} disabled={status === 'loading'}>
          새로고침
        </button>
      </header>

      {status === 'loading' && !weather && <Skeleton />}

      {status === 'error' && (
        <p className="message error">
          {error}
          <br />
          잠시 후 새로고침을 눌러 주세요.
        </p>
      )}

      {weather && <WeatherView weather={weather} />}
    </main>
  )
}

function WeatherView({ weather: w }: { weather: Weather }) {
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
          <img
            className="outfit-img"
            src={`/outfits/${outfit.image}.png`}
            alt={`${outfit.label} 옷차림 일러스트`}
            onError={(e) => (e.currentTarget.style.display = 'none')} // 이미지가 아직 없으면 숨김
          />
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

      <footer className="footer">
        {time} 기준 · 서울시청 · 날씨 데이터 <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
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
