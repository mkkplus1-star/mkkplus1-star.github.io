// 원스토어(ONE store) Web 상품 전용 브리지 — 《롱이냐 숏이냐》.
// - 원스토어 앱 웹뷰에서 로드되는 페이지에만 포함된다. 일반 브라우저에서는 initializeAsync 가
//   { err: "Platform Not Supported" } 를 돌려주고 아무 것도 하지 않는다.
// - 지면 ID(placementId)는 ONEconsole > 앱 수익화 > 인앱 광고 에서 이 상품용으로 발급받은 뒤 채운다.
//   (다른 게임 지면 ID를 복사해 쓰지 말 것: 지면은 상품별로 발급·집계된다.)
// - PLACEMENTS 가 비어 있는 동안에는 window.__rewardedAd / __interstitialAd 를 정의하지 않는다.
//   게임 코드는 이 함수들이 있을 때만 되돌리기·전망(리워드) 버튼과 전면광고를 요청한다.
const PLACEMENTS = {
  rewarded: "",       // 리워드 비디오 광고 지면 ID — 발급 후 기입
  interstitial: ""    // 전면광고 지면 ID — 발급 후 기입
};

let sdk = null;
try {
  const mod = await import("https://h5sdk.onestore.net/lib/v1.2.0/onestore-h5-sdk.min.js");
  sdk = mod.createSDK ? mod.createSDK() : null;
} catch (e) { sdk = null; }

const REWARD_OK = { completed: 1, rewarded: 1, success: 1 };
function csRequestId() { return "cs" + Date.now() + "-" + Math.floor(Math.random() * 1e6); }

if (sdk) {
  sdk.on("pause", function () {
    try { window.dispatchEvent(new Event("pagehide")); } catch (e) {}
  });
  sdk.on("resume", function () {});
  sdk.on("exit", function () {
    try { window.dispatchEvent(new Event("pagehide")); } catch (e) {}
    try { document.dispatchEvent(new Event("visibilitychange")); } catch (e) {}
  });

  // 리워드 광고 — 게임 코드는 window.__rewardedAd(onSuccess, purpose) 형태로 호출한다.
  if (PLACEMENTS.rewarded) {
    window.__rewardedAd = function (onReward, purpose) {
      let settled = false;
      const fail = function () {
        if (settled) return;
        settled = true;
        try { window.dispatchEvent(new CustomEvent("cs-ad-failed", { detail: purpose || "" })); } catch (e) {}
      };
      try {
        Promise.resolve(sdk.ads.showRewardedAsync({ placementId: PLACEMENTS.rewarded, requestId: csRequestId() }))
          .then(function (res) {
            if (settled) return;
            const status = (res && res.status) || "";
            if (REWARD_OK[status]) { settled = true; if (typeof onReward === "function") onReward(); }
            else fail();
          })
          .catch(fail);
      } catch (e) { fail(); }
    };
  }

  // 전면광고 — 게임 코드는 window.__interstitialAd(purpose) 형태로 호출한다(콜백 없음).
  if (PLACEMENTS.interstitial) {
    window.__interstitialAd = function (purpose) {
      try {
        return sdk.ads.showInterstitialAsync({ placementId: PLACEMENTS.interstitial })
          .catch(function () { return { status: "failed" }; });
      } catch (e) { return Promise.resolve({ status: "failed" }); }
    };
  }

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
      if (info && info.err) return;            // 일반 브라우저 — 웹 동작 그대로
      applySafeArea(info && info.safeArea);
      try { sdk.setLoadingProgress(100); } catch (e) {}   // 단일 HTML — 로딩은 즉시 끝난다
      return Promise.resolve(sdk.startGameAsync()).catch(function () {});
    })
    .catch(function () {
      // 초기화 실패(앱 응답 없음 등)해도 게임은 계속 돈다. 광고만 비활성.
    });
}
