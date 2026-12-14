# 옷차림 일러스트 프롬프트 — 커플 버전 (제미나이 / 챗GPT)

## 작업 순서
1. **outfit_08(많이 추워요)을 먼저** 만들어 두 캐릭터를 확정한다. 마음에 들 때까지 다시 생성.
2. 나머지 7개는 확정된 이미지를 **첨부**하고 아래 "2번째부터 붙일 문장"을 함께 넣어 생성한다.
3. 정사각형 PNG로 저장 → `public/outfits/` 폴더에 아래 파일명으로 넣는다.

## 공통 스타일 (모든 프롬프트 앞에 붙이기)
```
Cute flat illustration of a young couple, a man and a woman, standing side by side,
full body, front view, centered, both fully visible with a little space around them.
The man has short dark hair, the woman has shoulder-length dark brown hair. Friendly smiles.
Simple shapes, no outlines, soft pastel colors, minimal shading.
Plain solid white background, no text, no logo, no other objects.
Square 1:1 image.
```

## 구간별 프롬프트 (공통 스타일 뒤에 붙이기)

| 파일명 | 구간 | 추가 프롬프트 |
|---|---|---|
| outfit_01.png | 무더워요 (28°~) | Man: sleeveless top, linen shorts, sandals. Woman: sleeveless linen dress, sandals, holding a small hand fan. |
| outfit_02.png | 더워요 (23~27°) | Man: short-sleeve T-shirt, cotton shorts, sneakers. Woman: short-sleeve blouse, light skirt, sneakers. |
| outfit_03.png | 따뜻해요 (20~22°) | Man: long-sleeve T-shirt, cotton pants, sneakers. Woman: thin cardigan over a T-shirt, long skirt, flats. |
| outfit_04.png | 선선해요 (17~19°) | Man: sweatshirt, jeans, sneakers. Woman: thin knit sweater, jeans, sneakers. |
| outfit_05.png | 조금 쌀쌀해요 (12~16°) | Man: light jacket over a T-shirt, jeans, sneakers. Woman: denim jacket over a top, skirt with stockings, sneakers. |
| outfit_06.png | 쌀쌀해요 (9~11°) | Man: navy jacket over a knit sweater, jeans, loafers. Woman: beige trench coat over a knit, long pants, loafers. |
| outfit_07.png | 추워요 (5~8°) | Man: wool coat over a knit sweater, long pants, boots. Woman: long wool coat, knit sweater, long skirt with thick tights, ankle boots. |
| outfit_08.png | 많이 추워요 (~4°) | Both wearing thick puffer jackets, scarves, beanies, gloves and winter boots. Man in fleece pants, woman in a long padded coat. |

## 2번째부터 붙일 문장
```
Use the attached image as the reference. Keep exactly the same two characters
(faces, hair, height difference, proportions), the same art style and the same white background.
Only change their clothes as described.
```

## 체크리스트
- [ ] 8장 모두 같은 두 사람으로 보이는지 (머리 모양·키 차이)
- [ ] 두 사람 모두 발끝까지 잘리지 않았는지
- [ ] 배경이 흰색 단색인지 (카드 배경과 맞춤)
- [ ] 글자·워터마크가 없는지
- [ ] 용량이 크면(500KB 이상) 압축 — 예: squoosh.app

---

# 비·눈 버전 (격자 한 장으로 생성 → 잘라서 사용)

기존 8장 격자 이미지를 **첨부**하고 아래 프롬프트를 사용한다.

## 비 버전 (8장, 4×2 격자)
```
Use the attached image as the reference. Create the same 4x2 grid with exactly the same
couple, same art style, same order of outfits and same white background.
In every panel it is raining: the couple shares one transparent umbrella held by the man,
both wear rain boots instead of their shoes, with a few small light-blue raindrops around them.
Keep each outfit otherwise the same. No text.
```
→ 파일명: `outfit_01_rain.png` ~ `outfit_08_rain.png`

## 눈 버전 (사용 안 함 — 기본 그림과 차이가 작아 기본 그림 + 눈송이 효과로 대체)
첨부 이미지에서 아래쪽 줄의 오른쪽 3칸(쌀쌀해요·추워요·많이 추워요)을 참고하도록 한다.
```
Use the attached image as the reference. Create a 3x1 grid of the same couple in the same art style,
wearing the outfits from the last three panels of the bottom row (trench coat, wool coat, puffer jacket).
It is snowing: soft white snowflakes around them, a little snow on their shoulders and hats,
both wearing gloves and warm boots, cheeks slightly pink. Plain white background. No text.
```
→ 파일명: `outfit_06_snow.png`, `outfit_07_snow.png`, `outfit_08_snow.png`

## 참고
- 그림이 없는 구간은 기본 그림이 나오고, 빗방울·눈송이 효과만 그 위에 표시된다.
- 격자 이미지를 채팅에 올리면 Claude가 잘라서 `public/outfits/`에 넣는다.
