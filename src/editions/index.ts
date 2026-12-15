import { jp } from './jp'
import { kids } from './kids'
import { kr } from './kr'
import type { Edition } from './types'

/** 배포할 때 환경변수 VITE_EDITION으로 버전을 고른다 (없으면 한국판) */
const EDITIONS: Record<string, Edition> = { kr, kids, jp }
export const edition: Edition = EDITIONS[import.meta.env.VITE_EDITION ?? ''] ?? kr

export type { Edition, Tier } from './types'
