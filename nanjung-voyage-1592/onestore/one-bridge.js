// 원스토어(ONE store) Web 상품 전용 브리지 — 《대항해 1592 : 난중항해일기》.
// - 원스토어 앱 웹뷰에서 로드되는 페이지에만 포함된다. 일반 브라우저에서는 initializeAsync 가
//   { err: "Platform Not Supported" } 를 돌려주고 아무 것도 하지 않는다.
// - 게임 코드는 window.__ONESTORE_ADS__.placements 에 값이 들어 있을 때만 광고를 요청한다.
// - 지면 ID(placementId)는 ONEconsole > 앱 수익화 > 인앱 광고 에서 이 상품용으로 발급받은 뒤 채운다.
//   (다른 게임 지면 ID를 복사해 쓰지 말 것: 지면은 상품별로 발급·집계된다.)
// - 2026-12-28 19:14 KST ONEconsole 실측 — 이 상품(Web AID OH01016179) 전면·리워드 상용 ID 2종 발급 완료.
const PLACEMENTS = {
  rewarded: "xPQ3X-RAZK-38ZB-NLKW",      // 리워드 비디오 광고 지면 ID (2026-12-28 발급)
  interstitial: "xAZ33-DYY5-KJZF-FDKJ"   // 전면광고 지면 ID (2026-12-28 발급)
};

// SDK는 원스토어 앱 웹뷰에서만 의미가 있다. 로드 실패(오프라인·일반 브라우저)해도 게임은 그대로 돈다.
let createSDK = null;
try {
  const mod = await import("https://h5sdk.onestore.net/lib/v1.2.0/onestore-h5-sdk.min.js");
  createSDK = mod.createSDK || null;
} catch (e) { createSDK = null; }

const failed = function (reason) { return Promise.resolve({ status: "failed", reason: reason || "error" }); };

if (!createSDK) {
  window.__ONESTORE_ADS__ = {
    placements: PLACEMENTS,
    isSupported: function () { return false; },
    showRewarded: function () { return failed("sdk-unavailable"); },
    showInterstitial: function () { return failed("sdk-unavailable"); },
    getRewardStatus: function () { return failed("sdk-unavailable"); }
  };
} else {
  const sdk = createSDK();

  // 이벤트 리스너는 initializeAsync() 이전에 등록한다.
  sdk.on("pause", function () {
    // 광고·백그라운드 전환: 게임 저장 훅(pagehide)을 흔들어 준다.
    try { window.dispatchEvent(new Event("pagehide")); } catch (e) {}
  });
  sdk.on("resume", function () {});
  sdk.on("exit", function () {
    // 앱이 게임 화면을 닫기 직전 — 저장은 동기로 끝내야 한다.
    try { window.dispatchEvent(new Event("pagehide")); } catch (e) {}
    try { document.dispatchEvent(new Event("visibilitychange")); } catch (e) {}
  });
  try {
    // 인게임 팝업이 열려 있으면 백키를 게임이 소비한다. 기본은 앱 종료 확인 팝업에 맡긴다.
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
      } catch (e) { return failed("error"); }
    },
    showInterstitial: function (opt) {
      try {
        return sdk.ads.showInterstitialAsync({ placementId: opt.placementId })
          .catch(function (e) { return { status: "failed", reason: (e && e.reason) || "error" }; });
      } catch (e) { return failed("error"); }
    },
    getRewardStatus: function (requestId) {
      try {
        return sdk.ads.getRewardStatusAsync({ requestId })
          .catch(function (e) { return { status: "failed", reason: (e && e.reason) || "error" }; });
      } catch (e) { return failed("error"); }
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
      if (info && info.err) return;           // 일반 브라우저 — 웹 동작 그대로
      applySafeArea(info && info.safeArea);
      sdk.setLoadingProgress(100);            // 단일 HTML — 로딩은 즉시 끝난다
      return sdk.startGameAsync().catch(function () {});
    })
    .catch(function () {
      // 초기화 실패(앱 응답 없음 등)해도 게임은 계속 돈다. 광고만 비활성.
    });
}
