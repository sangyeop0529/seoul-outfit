/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 사이트 버전: 'kr'(기본) | 'kids' */
  readonly VITE_EDITION?: string
  /** 의견 보내기 링크 (구글 폼 등). 비어 있으면 링크를 보여주지 않는다 */
  readonly VITE_FEEDBACK_URL?: string
  /** 공유 미리보기 이미지용 사이트 주소 (예: https://seoul-outfit.vercel.app). 비워도 Vercel 운영 주소를 자동으로 쓴다 */
  readonly VITE_SITE_URL?: string
  /** 출근 전 알림용 공개 키 (VAPID). 비어 있으면 알림 기능을 숨긴다 */
  readonly VITE_VAPID_PUBLIC_KEY?: string
}
