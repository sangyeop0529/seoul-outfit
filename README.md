# 오늘 서울, 뭐 입지? (seoul-outfit)

서울 날씨(체감온도·강수확률·일교차·바람)를 보고 옷차림을 추천하는 웹사이트.

- Vite + React + TypeScript
- 날씨: Open-Meteo (API 키 불필요, 비상업용 무료)

## 실행
```bash
npm install
npm run dev
```

## 구조
- `src/lib/weather.ts` — Open-Meteo 호출, 응답 정리
- `src/lib/outfit.ts` — 체감온도 구간별 옷차림 + 우산/일교차/바람 안내
- `src/lib/weatherCode.ts` — 날씨 코드 → 한글·아이콘
- `src/App.tsx` — 화면
