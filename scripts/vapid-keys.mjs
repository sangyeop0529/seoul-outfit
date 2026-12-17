// 출근 전 알림용 VAPID 키 한 쌍을 만든다. 내 컴퓨터에서만 실행하고, 출력된 값은 Vercel 환경변수에만 넣는다.
//   node scripts/vapid-keys.mjs
// 개인키는 채팅·깃허브·README 등 어디에도 붙여넣지 않는다.
import { webcrypto as crypto } from 'node:crypto'

const b64u = (bytes) => Buffer.from(bytes).toString('base64url')
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const publicKey = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)

console.log('--- Vercel 환경변수 (3개 프로젝트 모두 같은 값) ---')
console.log(`VITE_VAPID_PUBLIC_KEY=${publicKey}`)
console.log(`VAPID_PUBLIC_KEY=${publicKey}`)
console.log(`VAPID_PRIVATE_KEY=${jwk.d}   <- Sensitive로 저장, 다른 곳에 공유 금지`)
console.log('VAPID_SUBJECT=mailto:내이메일@example.com')
console.log(`CRON_SECRET=${b64u(crypto.getRandomValues(new Uint8Array(24)))}   <- Sensitive로 저장, GitHub Secrets에도 같은 값`)
