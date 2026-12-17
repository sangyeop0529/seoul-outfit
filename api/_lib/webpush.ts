/**
 * 웹푸시 보내기 (RFC 8030 전송 + RFC 8291 본문 암호화 aes128gcm + RFC 8292 VAPID)
 * 외부 패키지 없이 웹 표준 암호화(crypto.subtle)만 쓴다. 서버 함수와 테스트에서 같이 쓴다.
 */

const te = new TextEncoder()

export function b64uToBytes(s: string): Uint8Array {
  const b = s.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '')
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

export function bytesToB64u(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, length * 8)
  return new Uint8Array(bits)
}

/** 테스트에서 RFC 예제 값을 넣기 위한 고정값 (운영에서는 쓰지 않는다) */
export interface FixedKeys {
  asPrivate: CryptoKey
  asPublic: Uint8Array
  salt: Uint8Array
}

/** 푸시 본문을 받는 사람의 공개키로 암호화한다 (aes128gcm, 레코드 1개) */
export async function encryptPayload(plain: Uint8Array, uaPublic: Uint8Array, authSecret: Uint8Array, fixed?: FixedKeys): Promise<Uint8Array> {
  let asPrivate: CryptoKey
  let asPublic: Uint8Array
  if (fixed) {
    asPrivate = fixed.asPrivate
    asPublic = fixed.asPublic
  } else {
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    asPrivate = pair.privateKey
    asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  }
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16))

  const uaKey = await crypto.subtle.importKey('raw', uaPublic as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPrivate, 256))

  const keyInfo = concat(te.encode('WebPush: info\0'), uaPublic, asPublic)
  const ikm = await hkdf(ecdh, authSecret, keyInfo, 32)
  const cek = await hkdf(ikm, salt, te.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(ikm, salt, te.encode('Content-Encoding: nonce\0'), 12)

  const padded = concat(plain, Uint8Array.of(0x02)) // 마지막 레코드 표시
  const aes = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aes, padded as BufferSource))

  const header = concat(salt, Uint8Array.of(0, 0, 0x10, 0), Uint8Array.of(asPublic.length), asPublic) // 레코드 크기 4096
  return concat(header, cipher)
}

export interface Vapid {
  publicKey: string // 65바이트 공개키 (base64url)
  privateKey: string // 32바이트 개인키 (base64url) — 환경변수에만 둔다
  subject: string // mailto:... 또는 https://...
}

/** VAPID 서명 (JWT, ES256) */
export async function vapidAuthHeader(endpoint: string, vapid: Vapid, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const pub = b64uToBytes(vapid.publicKey)
  const jwk: JsonWebKey = { kty: 'EC', crv: 'P-256', x: bytesToB64u(pub.slice(1, 33)), y: bytesToB64u(pub.slice(33, 65)), d: vapid.privateKey, ext: true }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = bytesToB64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = bytesToB64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: vapid.subject })))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(`${head}.${claims}`)))
  return `vapid t=${head}.${claims}.${bytesToB64u(sig)}, k=${vapid.publicKey}`
}

export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}

/** 푸시 한 건 보내기. 돌려주는 값은 푸시 서비스의 HTTP 상태 (404·410이면 구독이 사라진 것) */
export async function sendPush(target: PushTarget, payload: unknown, vapid: Vapid): Promise<number> {
  const body = await encryptPayload(te.encode(JSON.stringify(payload)), b64uToBytes(target.p256dh), b64uToBytes(target.auth))
  const res = await fetch(target.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthHeader(target.endpoint, vapid),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '3600', // 기기가 꺼져 있어도 1시간 안에 켜지면 받는다 (아침 알림이 늦게 오면 의미 없음)
      Urgency: 'normal',
    },
    body: body as BodyInit,
  })
  return res.status
}
