# 오늘 뭐 입지? (seoul-outfit)

날씨(기온·강수·일교차·바람)를 보고 옷차림을 알려주는 웹앱. 한 코드, 한 GitHub 저장소에서 세 가지 버전을 만들고, 버전마다 Vercel 프로젝트를 따로 배포한다.

| 버전 | `VITE_EDITION` | 대상 | 날씨 데이터 |
|---|---|---|---|
| 한국판 | `kr` (기본) | 성인 커플, 출근 8시·퇴근 19시 | 기상청(서버 함수) → 실패 시 Open-Meteo |
| 키즈판 | `kids` | 유치원생(4~7세) 보호자, 등원 9시·하원 16시 | 기상청 → 실패 시 Open-Meteo |
| 일본판 | `jp` | 일본어, 성인 커플 | Open-Meteo + 일본 기상청 강수확률·기온 |

- Vite + React 19 + TypeScript(strict)

## 실행
```bash
npm install
npm run dev                      # 한국판
VITE_EDITION=kids npm run dev    # 키즈판 (jp도 같은 방식)
npm run build                    # 타입검사(src·api) + 빌드
```
로컬 개발(`npm run dev`)에는 서버 함수(`/api/*`)가 없어서 자동으로 Open-Meteo가 쓰인다.

## 환경변수 (Vercel 프로젝트별)
| 이름 | 용도 |
|---|---|
| `VITE_EDITION` | 버전 선택 (`kids`, `jp`. 한국판은 비워도 됨) |
| `VITE_FEEDBACK_URL` | 의견 보내기 링크(`https://`로 시작). 빌드 때 읽으니 바꾸면 Redeploy |
| `VITE_SITE_URL` | 공유 이미지(og) 절대주소용. 비우면 Vercel 기본 주소 사용 |
| `KMA_SERVICE_KEY` | 기상청 공공데이터 키 (한국판·키즈판). Sensitive로 저장, `VITE_` 접두사 금지 |

## 구조
- `src/editions/` — 버전별 설정(기온 구간·옷 이름·그림 폴더·문구). `meta.ts`는 제목·공유 이미지 같은 사이트 정보
- `src/locales/` — 화면 문구(`ko`, `ja`). 키즈판은 `ko`를 쓰되 체감 설정 문구만 따로
- `src/lib/weather.ts` — 날씨 호출·정리 (기상청 우선, 일본판은 일본 기상청 값 덮어쓰기)
- `src/lib/outfit.ts` — 기온 → 옷차림 구간·안내, `sensitivity.ts` — 내 체감 설정(추위·더위 5단계), `rain.ts` — 비 세기(빗방울 양)
- `src/App.tsx` — 화면 (히어로·상세·출퇴근·이번 주·하단 설정)
- `api/` — Vercel 서버 함수: `weather`(기상청), `air`(에어코리아), `jma-weekly`(일본 기상청)
- `public/outfits`(한국·일본), `public/outfits-kids` — 단계별 그림 `…01~08.webp`, 비 오는 날 `…_rain.webp`. 공유 이미지는 `og-*.png`
- `vite.config.ts` — `index.html`의 `__SITE_*__` 자리를 버전별 제목·공유 이미지로 바꿈
- `docs/illustration-prompts.md` — 초기 그림 프롬프트 기록 (지금 캐릭터는 4.5등신 새 시트 기준이라 내용이 다름)

## 배포
`main`에 push하면 Vercel이 자동 빌드한다. 세 프로젝트가 같은 저장소를 쓰므로 push 한 번에 세 판이 모두 다시 배포된다.

## 그림 바꾸기
1. 단계 8장(기본)과 8장(우산) 그리드를 만든다 (투명 배경)
2. 칸을 잘라 400×480(기본)·400×484(우산) 캔버스에 발 위치를 맞춘다
3. WebP로 변환(품질 90)해 `public/outfits…`에 넣는다. 파일명은 `outfit_01.webp`·`outfit_01_rain.webp`(키즈는 `kids_01…`)
