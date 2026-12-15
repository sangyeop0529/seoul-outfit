import { kids } from './kids'
import { kr } from './kr'
import type { Edition } from './types'

/** 배포할 때 환경변수 VITE_EDITION으로 버전을 고른다 (없으면 한국판) */
export const edition: Edition = import.meta.env.VITE_EDITION === 'kids' ? kids : kr

export type { Edition, Tier } from './types'
