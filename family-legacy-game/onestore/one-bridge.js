// 원스토어(ONE store) Web 상품 전용 브리지 — 《충신이냐 역적이냐: 2000년 가문 키우기》
// - 원스토어 앱 웹뷰에서만 동작. 일반 브라우저에서는 initializeAsync가
//   Platform Not Supported를 돌려주고 게임은 광고 없이 돈다.
// - 지면 ID는 ONEconsole > 앱 수익화 > 인앱 광고에서 이 게임용으로 발급받은 뒤 채운다.
//   발급 전에는 빈 값 유지 — 빈 값이면 게임이 리워드 버튼을 숨기고 보상을 지급하지 않는다.
//   (다른 게임 지면 ID를 복사해 쓰지 말 것: 지면은 상품별로 발급·집계된다.)
import { createSDK } from "https://h5sdk.onestore.net/lib/v1.2.0/onestore-h5-sdk.min.js";

// 지면 ID — ONEconsole > 앱 수익화 > 인앱 광고 에서 이 상품(PID 0001015299)용으로 발급된 상용 ID (2026-12-23 발급 확인).
//   rewarded     : 리워드 비디오 광고 — 위기 회피·혼인 상대 다시 보기·오프라인 2배·후계자 리롤·시간 가속·즉시 재응시 6종 보상 공용
//   interstitial : 전면광고 — 시대 전환·세대 교체 공용 (180초(3분) 쿨다운 · 하루 3회 상한)
const PLACEMENTS = {
  rewarded: "xVHV7-K7LT-9CSQ-MJFV",
  interstitial: "x52UB-2Y7G-96CA-C9KP"
};

const sdk = createSDK();

sdk.on("pause", function () {
  try { window.dispatchEvent(new Event("pagehide")); } catch (e) {}
});
sdk.on("resume", function () {});
sdk.on("exit", function () {
  try { window.dispatchEvent(new Event("pagehide")); } catch (e) {}
  try { document.dispatchEvent(new Event("visibilitychange")); } catch (e) {}
});
try {
  sdk.onBackPressed(function () {
    return !!(window.__ONESTORE_BACK_CONSUME__ && window.__ONESTORE_BACK_CONSUME__());
  });
} catch (e) {}

window.__ONESTORE_ADS__ = {
  placements: PLACEMENTS,
  isSupported: function (type) {
    try { return type ? sdk.ads.isSupported(type) : sdk.ads.isSupported(); } catch (e) { return false; }
  },
  showRewarded: function (opt) {
    try {
      return sdk.ads.showRewardedAsync({ placementId: opt.placementId, requestId: opt.requestId })
        .catch(function (e) { return { status: "failed", reason: (e && e.reason) || "error" }; });
    } catch (e) { return Promise.resolve({ status: "failed", reason: "error" }); }
  },
  showInterstitial: function (opt) {
    try {
      return sdk.ads.showInterstitialAsync({ placementId: opt.placementId })
        .catch(function (e) { return { status: "failed", reason: (e && e.reason) || "error" }; });
    } catch (e) { return Promise.resolve({ status: "failed", reason: "error" }); }
  },
  getRewardStatus: function (requestId) {
    try {
      return sdk.ads.getRewardStatusAsync({ requestId })
        .catch(function (e) { return { status: "failed", reason: (e && e.reason) || "error" }; });
    } catch (e) { return Promise.resolve({ status: "failed", reason: "error" }); }
  }
};

function applySafeArea(area) {
  if (!area) return;
  try {
    const root = document.documentElement;
    if (area.top) root.style.setProperty("--ost-safe-top", area.top + "px");
    if (area.bottom) root.style.setProperty("--ost-safe-bottom", area.bottom + "px");
    root.style.setProperty("padding-bottom", (area.bottom || 0) + "px");
  } catch (e) {}
}

sdk.initializeAsync()
  .then(function (info) {
    if (info && info.err) return;
    applySafeArea(info && info.safeArea);
    sdk.setLoadingProgress(100);
    return sdk.startGameAsync().catch(function () {});
  })
  .catch(function (e) {
    console.warn("[onestore] initializeAsync 실패", e && e.reason);
  });
