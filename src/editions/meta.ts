/** index.html·매니페스트에 들어가는 사이트 정보 (vite.config.ts에서 읽는다) */
export const SITE_META = {
  kr: {
    title: '오늘 뭐 입지? - 날씨별 옷차림',
    description: '우리 동네 날씨에 맞는 오늘의 옷차림을 알려드려요.',
    appTitle: '뭐 입지',
    manifest: '/manifest.webmanifest',
    favicon: '/favicon-32.png',
    appleIcon: '/apple-touch-icon.png',
    themeColor: '#7D96D2',
    lang: 'ko',
    ogImage: '/og-kr.png',
    ogLocale: 'ko_KR',
  },
  kids: {
    title: '우리 아이 뭐 입히지? - 날씨별 아이 옷차림',
    description: '등원·하원 날씨에 맞는 우리 아이 옷차림을 알려드려요.',
    appTitle: '뭐 입히지',
    manifest: '/manifest-kids.webmanifest',
    favicon: '/favicon-kids-32.png',
    appleIcon: '/apple-touch-icon-kids.png',
    themeColor: '#6FB6F2',
    lang: 'ko',
    ogImage: '/og-kids.png',
    ogLocale: 'ko_KR',
  },
  jp: {
    title: '今日なに着る？ - 天気別コーデ',
    description: '地域の天気に合わせて、今日の服装をお知らせします。',
    appTitle: 'なに着る',
    manifest: '/manifest-jp.webmanifest',
    favicon: '/favicon-32.png',
    appleIcon: '/apple-touch-icon.png',
    themeColor: '#7D96D2',
    lang: 'ja',
    ogImage: '/og-jp.png',
    ogLocale: 'ja_JP',
  },
} as const

export type EditionId = keyof typeof SITE_META
