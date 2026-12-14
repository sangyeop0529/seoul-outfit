import type { Outfit, Weather } from '../types'
import { describeWeather } from './weatherCode'

const W = 1080
const H = 1350 // 4:5 세로 (카톡·인스타에서 잘리지 않는 비율)
const FONT = `-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`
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

/** 공유 카드는 정지 이미지라 애니메이션 대신 빗방울·눈송이를 고정으로 그린다 */
function drawWeatherDots(ctx: CanvasRenderingContext2D, kind: 'rain' | 'snow', x: number, y: number, w: number, h: number) {
  ctx.save()
  for (let i = 0; i < 22; i++) {
    // 고정된 흩뿌림 위치 (매번 같은 카드가 나오게)
    const px = x + ((i * 37) % 100) / 100 * w
    const py = y + ((i * 53 + 11) % 100) / 100 * h * 0.9
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(110, 150, 210, 0.55)'
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(px - 4, py + 26)
      ctx.stroke()
    } else {
      ctx.fillStyle = '#c6d4e6'
      ctx.beginPath()
      ctx.arc(px, py, 7, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

/** 공유용 이미지 생성 */
export async function drawShareCard({ weather: w, outfit, placeName }: CardData): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const sky = describeWeather(w.code)

  // 배경 + 흰 카드
  ctx.fillStyle = '#f4f1ea'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#fff'
  roundRect(ctx, 60, 60, W - 120, H - 180, 48)
  ctx.fill()

  // 제목 줄
  ctx.fillStyle = '#222'
  ctx.font = `700 52px ${FONT}`
  ctx.textBaseline = 'top'
  ctx.fillText('오늘 뭐 입지?', 120, 120)
  ctx.fillStyle = '#888'
  ctx.font = `400 36px ${FONT}`
  ctx.fillText(`${placeName} · ${dateLabel(w.updatedAt)}`, 120, 190)

  // 왼쪽: 날씨
  ctx.fillStyle = '#444'
  ctx.font = `400 40px ${FONT}`
  ctx.fillText(`${sky.icon} ${sky.text}`, 120, 300)
  ctx.fillStyle = '#222'
  ctx.font = `700 200px ${FONT}`
  ctx.fillText(`${Math.round(w.temp)}°`, 110, 360)
  ctx.fillStyle = '#666'
  ctx.font = `400 40px ${FONT}`
  ctx.fillText(`체감 ${Math.round(w.feelsLike)}°`, 120, 590)
  ctx.fillStyle = '#888'
  ctx.font = `400 34px ${FONT}`
  ctx.fillText(`${Math.round(w.todayMin)}° / ${Math.round(w.todayMax)}°`, 120, 650)
  ctx.fillText(`강수 ${w.rainChance}%`, 120, 700)

  // 오른쪽: 일러스트 (5:6)
  let img: HTMLImageElement | null = null
  for (const name of outfit.images) {
    img = await loadImage(`/outfits/${name}.png`)
    if (img) break
  }
  if (img) ctx.drawImage(img, 540, 270, 420, 504)
  if (outfit.condition !== 'clear') drawWeatherDots(ctx, outfit.condition, 540, 270, 420, 504)

  // 옷차림 단계 + 옷 태그
  ctx.fillStyle = '#222'
  ctx.font = `700 64px ${FONT}`
  ctx.fillText(outfit.label, 120, 800)

  ctx.font = `500 34px ${FONT}`
  let x = 120
  let y = 890
  for (const item of outfit.items) {
    const tw = ctx.measureText(item).width + 48
    if (x + tw > W - 120) {
      x = 120
      y += 70
    }
    ctx.fillStyle = '#eef3ff'
    roundRect(ctx, x, y, tw, 58, 29)
    ctx.fill()
    ctx.fillStyle = '#2b4c9a'
    ctx.fillText(item, x + 24, y + 11)
    x += tw + 16
  }

  // 안내 문구 (최대 2개)
  ctx.fillStyle = '#333'
  ctx.font = `400 36px ${FONT}`
  y += 100
  for (const tip of outfit.tips.slice(0, 2)) {
    for (const line of wrapText(ctx, tip, W - 240)) {
      if (y > H - 180) break // 카드 밖으로 넘치지 않게
      ctx.fillText(line, 120, y)
      y += 50
    }
    y += 8
  }

  // 하단 주소
  ctx.fillStyle = '#999'
  ctx.font = `400 32px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText(SITE, W / 2, H - 100)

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
