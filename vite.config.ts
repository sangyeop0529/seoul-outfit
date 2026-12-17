import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { SITE_META, type EditionId } from './src/editions/meta'

/** index.html의 제목·설명·매니페스트를 사이트 버전(VITE_EDITION)에 맞게 바꾼다 */
function siteMeta(edition: EditionId, origin: string): Plugin {
  const m = SITE_META[edition]
  return {
    name: 'site-meta',
    transformIndexHtml: (html) =>
      html
        .replace(/__SITE_TITLE__/g, m.title)
        .replace(/__SITE_DESCRIPTION__/g, m.description)
        .replace(/__SITE_APP_TITLE__/g, m.appTitle)
        .replace(/__SITE_MANIFEST__/g, m.manifest)
        .replace(/__SITE_FAVICON__/g, m.favicon)
        .replace(/__SITE_APPLE_ICON__/g, m.appleIcon)
        .replace(/__SITE_THEME__/g, m.themeColor)
        .replace(/__SITE_LANG__/g, m.lang)
        .replace(/__SITE_OG_LOCALE__/g, m.ogLocale)
        .replace(/__SITE_OG_IMAGE__/g, origin + m.ogImage), // 카카오·SNS 미리보기는 전체 주소(https://…)가 필요하다
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_') // .env 파일과 Vercel 환경변수 모두 읽힌다
  const edition: EditionId = env.VITE_EDITION === 'kids' || env.VITE_EDITION === 'jp' ? env.VITE_EDITION : 'kr'
  // 공유 이미지 주소의 앞부분: 직접 지정(VITE_SITE_URL)하거나 Vercel이 주는 운영 주소를 쓴다
  const vercelEnv = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
  const host = vercelEnv.VERCEL_PROJECT_PRODUCTION_URL
  const origin = (env.VITE_SITE_URL || (host ? `https://${host}` : '')).replace(/\/+$/, '')
  return { plugins: [react(), siteMeta(edition, origin)] }
})
