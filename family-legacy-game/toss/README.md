# 앱인토스(WebView) 번들 — 《충신이냐 역적이냐: 2000년 가문 키우기》

토스 앱인토스 콘솔(워크스페이스 `111707` > 앱 `family-legacy-700`)에 올리는 `.ait` 번들 빌드입니다.
웹 원본 `../index.html` 과 원스토어 빌드 `../onestore/` 는 건드리지 않고, 빌드 시점에 복사본만 고칩니다.

## 폴더 구성

| 경로 | 역할 |
| --- | --- |
| `src/ait-bridge.js` | `@apps-in-toss/web-framework` 3.12.1 을 import 해 `window.__AIT_ADS__`(loadFullScreenAd / showFullScreenAd / TossAds)와 광고 그룹 ID(`window.__AIT_AD_GROUPS__`)를 주입하는 소스 |
| `build_dist.py` | `../index.html` → `dist/index.html` 로 복사하며 (1) 데모 AdBridge 블록을 토스 인앱 광고 브리지로 교체, (2) `<script type="module" src="./ait-bridge.js">` 삽입, (3) esbuild 로 `src/ait-bridge.js` 를 SDK 포함 번들로 만들어 `dist/ait-bridge.js` 출력, (4) 테스트 광고 ID 0건 등 검사 |
| `dist/` | `build_dist.py` 산출물 (앱인토스 `webBundleDir`) |
| `apps-in-toss.config.ts` | `appName: "family-legacy-700"`, `webBundleDir: "dist"` |
| `package.json` | `@apps-in-toss/web-framework@3.12.1` · `esbuild` |

## 빌드

```bash
cd family-legacy-game/toss
npm install                                 # node_modules (SDK 3.12.1 + esbuild)
python3 build_dist.py                       # dist/ 생성 + 검사
npx ait build                               # family-legacy-700.ait 생성 (deploymentId 포함)
```

- `dist/ait-bridge.js` 에는 SDK 의존성(valibot · @webview-bridge/web · semver)까지 번들되어 있어
  번들러 없이도 일반 브라우저·토스 WebView 모두에서 bare import 오류 없이 로드된다.
- 일반 브라우저(토스 호스트 없음)에서는 `loadFullScreenAd.isSupported()` 가 false 라
  `AdBridge.showRewarded/showInterstitial` 이 `{ ok:false, reason:'unsupported' }` 를 돌려주고
  게임은 광고 없이 그대로 진행된다.

## 광고 그룹 (2026-12-18 발급)

| 유형 | 이름 | 그룹 ID | 연결된 게임 훅 |
| --- | --- | --- | --- |
| 리워드 | 보상_가문 혜택 | `ait.v2.live.f0c77467381f465d` | `crisis_escape`(안전도 +20) · `marriage_reroll`(혼담 리롤) · `offline_double`(오프라인 2배) · `heir_reroll`(후계자 리롤) · `speed_boost`(5분 가속) · `promotion_retry`(즉시 재응시) |
| 전면 | 전면_시대 전환 | `ait.v2.live.f4b7d6fac8784a32` | `interstitialAd('era_transition')` · `interstitialAd('generation_change')` |

- 게임 본문은 `window.AdBridge.showRewarded(kind)` / `showInterstitial(kind)` 만 호출한다.
- 토스 빌드의 `AdBridge` 구현은 `loadFullScreenAd({options:{adGroupId}})` → `loaded` 이벤트 →
  `showFullScreenAd({options:{adGroupId}})` 순서로 호출하고, `userEarnedReward` 가 온 경우에만
  리워드를 지급한다(`dismissed` 만으로는 지급 안 함). 광고가 닫히면 400ms 뒤 다음 광고를 미리 로드한다.
- 전면광고는 게임 쪽 가드(180초 쿨다운 · 하루 3회)가 함께 걸린다.

## 검증

`work/family-legacy-toss-ait/verify.py` (Playwright, 로컬 dist): 콘솔 에러 0건, SDK 브리지 로드,
가짜 토스 호스트 스텁으로 리워드·전면 호출 경로(그룹 ID·이벤트 순서·보상 지급) 확인,
세이브 유지 확인. 빌드 산출물 전체에서 테스트 광고 ID(`ait-ad-test`) 0건.

## 빌드 이력

| 날짜 | 내용 | deploymentId |
| --- | --- | --- |
| 2026-12-18 | 최초 `.ait` (`20261218-1`) — 1370 기준 웹 빌드 | `01a287d6-e8bc-7440-ad1f-95051396b2c0` |
| 2026-12-19 | 2000년판 v6 (5.01MB) 기준 재빌드 — 시작 시대 10종·300~2300년·엔딩 36종 | `01a28b70-fb4f-75d5-8e2e-ff93fb9331f7` |
| 2026-12-19 | v7 수정본 `(7)` (5.00MB) 기준 재빌드 — 클릭 활동(가업 힘쓰기) 제거·직업 설명 정리 | `01a28b9b-60e1-7b8f-9d90-2b49cd3ae7b3` |
| 2026-12-22 | 2000년판 v8 — 웹 최신본(`a8aacc9`) 반영(공화정 어휘 자연화·메뉴 정리·PC 2단·결과 공유 카드) + head 최소화(noindex,follow·GA4/OG/JSON-LD 제거). 콘솔 버전 `20261222-4`, 2026-12-22 08:02 출시 | `01a29ac5-765d-7362-9e37-bdac2cac618d` |

- 2026-12-22 빌드부터: 웹 원본 head의 SEO 메타(description·keywords·robots index·canonical·OG·JSON-LD)·GA4(gtag)는 토스 실행 빌드에서 제거하고, 원스토어 빌드처럼 `robots: noindex,follow` 최소 head로 만든다. (그 전 `a8aacc9`에서 손으로 넣은 noindex 메타 태그가 깨져 있던 것을 재빌드로 정리)

- 세이브 키: v6 부터 시대별 `gamun_save_v2_{시작연도}` (예: `gamun_save_v2_1370`). 1370 시작은 기존 `gamun_save_v1` 도 읽어 이어하기가 된다(마이그레이션 호환).
- 광고 그룹 ID·브리지(`src/ait-bridge.js`)는 2026-12-18 발급본 그대로이며 이번 빌드에서 바뀌지 않았다.
