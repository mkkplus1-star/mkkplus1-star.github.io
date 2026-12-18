// 앱인토스 WebView 번들 전용 SDK 주입 스크립트 — 《충신이냐 역적이냐: 700년 가문 키우기》
// build_dist.py → esbuild 로 번들되어 dist/ait-bridge.js 가 되고,
// dist/index.html 의 </body> 앞에서 <script type="module" src="./ait-bridge.js"> 로 로드된다.
// 게임의 window.AdBridge 는 window.__AIT_ADS__ · window.__AIT_AD_GROUPS__ 를 읽어
// @apps-in-toss/web-framework v3.12.1 의 통합 전면/리워드 광고 API
// (loadFullScreenAd / showFullScreenAd)를 호출한다.
import * as AIT from "@apps-in-toss/web-framework";

const { loadFullScreenAd, showFullScreenAd, TossAds } = AIT;

window.__APPS_IN_TOSS__ = true;
window.__AIT_BUILD__ = true;
window.__AIT_ADS__ = { loadFullScreenAd, showFullScreenAd, TossAds };

// 앱인토스 콘솔 > 인앱 광고 > 광고 그룹에서 발급된 실제 그룹 ID (2026-12-18)
//   리워드  보상_가문 혜택  — 게임의 리워드 훅 6종 공용
//   전면    전면_시대 전환   — era_transition · generation_change 공용
// 테스트 ID(ait-ad-test-...)는 넣지 않는다.
window.__AIT_AD_GROUPS__ = {
  rewarded: "ait.v2.live.f0c77467381f465d",
  interstitial: "ait.v2.live.f4b7d6fac8784a32",
};

// 페이지 단위로 광고를 미리 로드해 둔다 (토스 광고 가이드: load → show → 다음 load).
try {
  if (window.AdBridge && typeof window.AdBridge.preload === "function") {
    window.AdBridge.preload();
  }
} catch (e) {}
