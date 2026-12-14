import type { Outfit, Weather } from '../types'
import { describeWeather } from './weatherCode'
import { skyFor } from './sky'

const W = 1080
const H = 1350 // 4:5 세로 (카톡·인스타에서 잘리지 않는 비율)
const FONT = `'SUIT Variable', 'SUIT', -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`
const INK = '#1d2740'
const INK_SOFT = '#55607a'
const INK_FAINT = '#8b93a6'
const SHEET_TOP = 960 // 하늘과 흰 시트가 만나는 높이 (커플이 서는 땅)
const SITE = 'seoul-outfit.vercel.app'

interface CardData {
  weather: Weather
  outfit: Outfit
  placeName: string
}

/** "2026-12-14T14:30" → "12월 14일 (월)" */
function dateLabel(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const day = '일월화수목금토'[new Date(y, m - 1, d).getDay()]
  return `${m}월 ${d}일 (${day})`
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null) // 이미지가 없어도 카드는 만든다
    img.src = src
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h) // 오래된 브라우저는 그냥 사각형
}

/** 한 줄에 안 들어가면 글자 단위로 줄바꿈 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line)
      line = ch
    } else {
      line += ch
    }
  }
  if (line) lines.push(line)
  return lines
}

/** 공유 카드는 정지 이미지라 애니메이션 대신 하늘에 빗방울·눈송이를 고정으로 그린다 */
function drawWeatherDots(ctx: CanvasRenderingContext2D, kind: 'rain' | 'snow') {
  ctx.save()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  for (let i = 0; i < 34; i++) {
    const px = (((i * 37) % 100) / 100) * W
    const py = 40 + (((i * 53 + 11) % 100) / 100) * (SHEET_TOP - 80)
    if (kind === 'rain') {
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(px, py + 30)
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.arc(px, py, 8, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

/** 공유용 이미지 생성: 앱 화면과 같은 구성 (하늘 + 한 줄 답 + 시트 위에 선 커플) */
export async function drawShareCard({ weather: w, outfit, placeName }: CardData): Promise<Blob> {
  await document.fonts?.ready // 웹 글꼴(SUIT)이 로드된 뒤에 그려야 글꼴이 맞다
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const sky = skyFor(w.temp, outfit.condition)
  const now = describeWeather(w.code)
  ctx.textBaseline = 'top'

  // 1) 하늘
  const grad = ctx.createLinearGradient(0, 0, 0, SHEET_TOP)
  grad.addColorStop(0, sky.top)
  grad.addColorStop(1, sky.bottom)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
  if (outfit.condition !== 'clear') drawWeatherDots(ctx, outfit.condition)

  // 2) 상단: 지역·날짜
  ctx.fillStyle = INK
  ctx.font = `700 36px ${FONT}`
  ctx.fillText(`${placeName}, ${dateLabel(w.updatedAt)}`, 80, 80)

  // 3) 한 줄 답 (길면 두 줄)
  ctx.font = `800 88px ${FONT}`
  let y = 160
  for (const line of wrapText(ctx, outfit.headline, W - 160).slice(0, 2)) {
    ctx.fillText(line, 76, y)
    y += 104
  }

  // 4) 지금 날씨
  ctx.fillStyle = INK_SOFT
  ctx.font = `500 40px ${FONT}`
  ctx.fillText(`${now.text}, 지금 ${Math.round(w.temp)}° 체감 ${Math.round(w.feelsLike)}°`, 80, y + 8)
  ctx.font = `500 34px ${FONT}`
  ctx.fillText(`오늘 ${Math.round(w.todayMin)}°~${Math.round(w.todayMax)}°, 강수 ${w.rainChance}%`, 80, y + 64)
  const textBottom = y + 120

  // 5) 흰 언덕 (화면과 같은 완만한 곡선)
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.moveTo(0, SHEET_TOP)
  ctx.quadraticCurveTo(W / 2, SHEET_TOP - 112, W, SHEET_TOP) // 꼭대기는 SHEET_TOP - 56
  ctx.lineTo(W, H)
  ctx.lineTo(0, H)
  ctx.closePath()
  ctx.fill()

  // 6) 커플: 발이 시트 경계에 닿게, 남은 높이에 맞춰 크기 조절
  let img: HTMLImageElement | null = null
  for (const name of outfit.images) {
    img = await loadImage(`/outfits/${name}.png`)
    if (img) break
  }
  if (img) {
    const ground = SHEET_TOP - 56 + 26 // 언덕 꼭대기보다 살짝 안쪽에 발을 딛게
    // 기본 그림(400×480) 기준으로 사람 크기를 정하고, 우산 그림처럼 더 긴 그림은 위로만 길어지게 한다
    let scale = Math.min(660, ground - textBottom) / 480
    scale = Math.min(scale, (ground - textBottom) / img.naturalHeight) // 글자와 겹치면 줄임
    const iw = img.naturalWidth * scale
    const h = img.naturalHeight * scale
    // 발밑 그림자
    const shadow = ctx.createRadialGradient(W / 2, ground, 0, W / 2, ground, 200)
    shadow.addColorStop(0, 'rgba(29, 39, 64, 0.16)')
    shadow.addColorStop(1, 'rgba(29, 39, 64, 0)')
    ctx.save()
    ctx.scale(1, 0.12)
    ctx.fillStyle = shadow
    ctx.beginPath()
    ctx.arc(W / 2, ground / 0.12, 200, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.drawImage(img, (W - iw) / 2, ground - h, iw, h)
  }

  // 7) 시트 안: 단계 + 옷 태그 + 안내 한 줄
  let sy = SHEET_TOP + 10
  ctx.fillStyle = INK_SOFT
  ctx.font = `700 36px ${FONT}`
  ctx.fillText(outfit.label, 80, sy)
  sy += 66
  ctx.font = `600 36px ${FONT}`
  let x = 80
  for (const item of outfit.items) {
    const tw = ctx.measureText(item).width + 56
    if (x + tw > W - 80) break // 한 줄만
    ctx.fillStyle = '#eef2fb'
    roundRect(ctx, x, sy, tw, 68, 34)
    ctx.fill()
    ctx.fillStyle = INK
    ctx.fillText(item, x + 28, sy + 15)
    x += tw + 14
  }
  sy += 104
  if (outfit.tips[0]) {
    ctx.fillStyle = INK_SOFT
    ctx.font = `500 34px ${FONT}`
    ctx.fillText(wrapText(ctx, outfit.tips[0], W - 160)[0], 80, sy)
  }

  // 8) 하단 주소
  ctx.fillStyle = INK_FAINT
  ctx.font = `500 30px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText(SITE, W / 2, H - 70)

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 만들지 못했어요'))), 'image/png'),
  )
}

/** 폰 공유창으로 보내고, 지원 안 하면 이미지를 내려받는다 */
export async function shareCard(data: CardData): Promise<void> {
  const blob = await drawShareCard(data)
  const file = new File([blob], 'today-outfit.png', { type: 'image/png' })
  const text = `오늘 ${data.placeName} ${Math.round(data.weather.temp)}° · ${data.outfit.label}, ${data.outfit.items[0]} 추천!`

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // 사용자가 공유창을 닫음
      throw e
    }
    return
  }

  // PC 등 파일 공유가 안 되는 환경: 다운로드
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'today-outfit.png'
  a.click()
  URL.revokeObjectURL(url)
}
