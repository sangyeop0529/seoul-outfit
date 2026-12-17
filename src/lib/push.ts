import { useSyncExternalStore } from 'react'
import { edition } from '../editions'
import type { Place } from '../types'
import { getCommute } from './commute'
import { COLD_BIAS, getSens, HEAT_BIAS } from './sensitivity'

/**
 * 출근 전 알림 (Web Push). 켜면 이 기기의 구독 정보와 설정(위치·시간·체감 보정·옷 구간)을 서버에 보내 두고,
 * 서버가 출근 시간 전에 그날 날씨로 알림을 보낸다. 끄면 서버에서도 지운다.
 * VITE_VAPID_PUBLIC_KEY가 없으면 이 기능은 화면에 나오지 않는다.
 */
const PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()
const ON_KEY = 'outfit.push.on'
const LEAD_KEY = 'outfit.push.lead'

export const LEADS = [30, 60, 120] as const // 출근 몇 분 전에 알릴지
export const LEAD_DEFAULT = 60

export type PushStatus = 'unavailable' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on'

interface State {
  on: boolean
  lead: number
  busy: boolean
  error: string
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* 저장이 막힌 환경 */
  }
}

const savedLead = Number(read(LEAD_KEY))
let state: State = {
  on: read(ON_KEY) === '1',
  lead: (LEADS as readonly number[]).includes(savedLead) ? savedLead : LEAD_DEFAULT,
  busy: false,
  error: '',
}
const listeners = new Set<() => void>()
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

/** 지금 이 기기에서 알림을 켤 수 있는지 / 왜 못 켜는지 */
export function pushStatus(s: State = state): PushStatus {
  if (!PUBLIC_KEY) return 'unavailable'
  if (isIos() && !isStandalone()) return 'ios-install' // iPhone은 홈 화면에 추가한 앱에서만 된다
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return s.on ? 'on' : 'off'
}

export function usePush() {
  const s = useSyncExternalStore(subscribe, () => state)
  return { ...s, status: pushStatus(s) }
}

function keyBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64u.length / 4) * 4, '=')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

/** 서버가 알림을 만들 때 쓰는 문구 틀 ({t}=기온, {c}=강수확률) */
function messages() {
  const p = edition.ui.pushMsg
  return { title: p.title(edition.commute.morning.title), rain: p.rain, maybeRain: p.maybeRain }
}

function body(sub: PushSubscription, place: Place) {
  const { am } = getCommute()
  return {
    subscription: sub.toJSON(),
    edition: edition.id,
    origin: window.location.origin,
    icon: edition.id === 'kids' ? '/icon-kids-192.png' : '/icon-192.png',
    tz: edition.timezone,
    lat: Math.round(place.lat * 100) / 100, // 약 1km 단위로 줄여서 보낸다
    lon: Math.round(place.lon * 100) / 100,
    am,
    lead: state.lead,
    sens: 0, // 이전 방식(하나의 보정값). 새 방식은 아래 cold·heat를 쓴다
    cold: COLD_BIAS[getSens().cold],
    heat: HEAT_BIAS[getSens().heat],
    tiers: edition.tiers.map((t) => ({ min: Number.isFinite(t.min) ? t.min : -1000, headline: t.headline, img: `/${edition.imageDir}/${t.image}` })),
    msg: messages(),
  }
}

async function post(sub: PushSubscription, place: Place) {
  const res = await fetch('/api/push-subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body(sub, place)) })
  if (!res.ok) throw new Error(`subscribe ${res.status}`)
}

async function registration() {
  await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}

/** 알림 켜기: 반드시 사용자가 누른 직접 동작(버튼) 안에서 불러야 한다 */
export async function enablePush(place: Place) {
  if (state.busy) return
  set({ busy: true, error: '' })
  try {
    if ((await Notification.requestPermission()) !== 'granted') {
      set({ busy: false }) // 거절하면 denied 상태 안내가 나온다
      return
    }
    const reg = await registration()
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) as BufferSource }))
    await post(sub, place)
    write(ON_KEY, '1')
    set({ on: true, busy: false })
  } catch {
    set({ busy: false, error: edition.ui.push.error })
  }
}

export async function disablePush() {
  if (state.busy) return
  set({ busy: true, error: '' })
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = await reg?.pushManager.getSubscription()
    if (sub) {
      await fetch('/api/push-subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {})
      await sub.unsubscribe()
    }
  } catch {
    /* 이미 없는 구독이면 그대로 끈다 */
  }
  write(ON_KEY, null)
  set({ on: false, busy: false })
}

export function setLead(lead: number) {
  write(LEAD_KEY, String(lead))
  set({ lead })
}

/** 장소·출근 시간·체감 설정·알림 시각이 바뀌면 서버에 있는 내 설정도 맞춰 둔다 (알림이 켜져 있을 때만) */
export async function syncPush(place: Place) {
  if (pushStatus() !== 'on') return
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = await reg?.pushManager.getSubscription()
    if (sub) await post(sub, place)
    else set({ on: false }) // 브라우저가 구독을 지웠으면 꺼진 상태로 되돌린다
  } catch {
    /* 다음 실행 때 다시 맞춘다 */
  }
}
