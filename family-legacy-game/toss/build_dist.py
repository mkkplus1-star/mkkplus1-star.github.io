#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《충신이냐 역적이냐: 700년 가문 키우기》 앱인토스(WebView) 번들 dist/ 생성.

    python3 build_dist.py

1) work/root-pages-1218/family-legacy-game/index.html (웹 원본, 수정 없음) 을 읽어
   - 데모 AdBridge(무조건 보상) 블록을 토스 인앱 광고 브리지(window.__AIT_ADS__)로 교체
   - </body> 앞에 <script type="module" src="./ait-bridge.js"></script> 삽입
2) src/ait-bridge.js 를 esbuild 로 번들(@apps-in-toss/web-framework 3.12.1 포함) → dist/ait-bridge.js
3) manifest.webmanifest · icon.svg 동반 복사
4) 검사: 테스트 광고 ID(ait-ad-test) 0건, demo 브리지 0건, 실제 광고 그룹 ID 2종 존재

원본 index.html 과 onestore/ 는 건드리지 않는다.
"""
import os
import pathlib
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
# 레포의 family-legacy-game/toss/ 에서는 부모가 게임 폴더(../index.html),
# 작업 폴더(work/family-legacy-toss-ait/)에서는 root-pages-1218 쪽을 본다.
SRC_DIR = HERE.parent if (HERE.parent / "index.html").exists() else HERE.parent / "root-pages-1218" / "family-legacy-game"
# 선택: FAMILY_SRC_HTML 로 원본 HTML 경로를 지정 (예: 새 수정본 (7)로 빌드할 때, 원본 폴더는 그대로 두고)
if os.environ.get("FAMILY_SRC_HTML"):
    SRC_HTML = pathlib.Path(os.environ["FAMILY_SRC_HTML"]).resolve()
    SRC_DIR = SRC_HTML.parent
else:
    SRC_HTML = SRC_DIR / "index.html"
DIST = HERE / "dist"
BRIDGE_SRC = HERE / "src" / "ait-bridge.js"
BRIDGE_OUT = DIST / "ait-bridge.js"

NODE_BIN = pathlib.Path("/workspace/work/pro-reporter/google-play/toolchain/node-v26.14.0-linux-x64/bin")
ESBUILD = HERE / "node_modules" / ".bin" / "esbuild"

REWARDED_ID = "ait.v2.live.f0c77467381f465d"
INTERSTITIAL_ID = "ait.v2.live.f4b7d6fac8784a32"

DEMO_BRIDGE = """window.AdBridge = window.AdBridge || {
    showRewarded: (placement) => new Promise(resolve => setTimeout(() => resolve({ ok:true, demo:true, placement }), 350)),
    showInterstitial: (placement) => new Promise(resolve => setTimeout(() => resolve({ ok:true, demo:true, placement }), 250))
};"""

TOSS_BRIDGE = """// 앱인토스 빌드: 데모 브리지(무조건 보상)를 제거하고 토스 인앱 광고 브리지로 교체.
// SDK(ait-bridge.js)가 주입한 window.__AIT_ADS__ · window.__AIT_AD_GROUPS__ 를 사용한다.
// 광고 그룹 ID가 없거나 토스 앱 WebView가 아니면 보상을 지급하지 않는다.
window.AdBridge = (function () {
    var STATE = {
        rewarded: { loaded: false, loading: false, waiters: [], unregLoad: null, unregShow: null },
        interstitial: { loaded: false, loading: false, waiters: [], unregLoad: null, unregShow: null }
    };
    function ads() { return window.__AIT_ADS__ || null; }
    function groupId(type) { var g = window.__AIT_AD_GROUPS__; return (g && g[type]) || ''; }
    function safeSupported(fn) {
        try { return !!(fn && (typeof fn.isSupported !== 'function' || fn.isSupported())); }
        catch (e) { return false; }
    }
    function available(type) {
        var s = ads();
        if (!s || typeof s.loadFullScreenAd !== 'function' || typeof s.showFullScreenAd !== 'function') return false;
        if (!groupId(type)) return false;
        if (!safeSupported(s.loadFullScreenAd) || !safeSupported(s.showFullScreenAd)) return false;
        return true;
    }
    function takeWaiters(type, ok) {
        var st = STATE[type];
        var w = st.waiters || []; st.waiters = [];
        w.forEach(function (fn) { try { fn(ok); } catch (e) {} });
    }
    function preload(type) {
        if (!available(type)) return;
        var st = STATE[type];
        if (st.loaded || st.loading) return;
        st.loading = true;
        try {
            st.unregLoad = ads().loadFullScreenAd({
                options: { adGroupId: groupId(type) },
                onEvent: function (ev) {
                    if (ev && ev.type === 'loaded') { st.loaded = true; st.loading = false; takeWaiters(type, true); }
                },
                onError: function () { st.loaded = false; st.loading = false; takeWaiters(type, false); }
            });
        } catch (e) { st.loading = false; takeWaiters(type, false); }
    }
    function waitLoaded(type, ms) {
        var st = STATE[type];
        if (st.loaded) return Promise.resolve(true);
        return new Promise(function (resolve) {
            var done = false;
            var finish = function (ok) { if (done) return; done = true; resolve(ok); };
            (st.waiters = st.waiters || []).push(finish);
            setTimeout(function () { finish(st.loaded); }, ms || 8000);
        });
    }
    function reset(type) {
        var st = STATE[type];
        st.loaded = false; st.loading = false;
        try { if (st.unregLoad) st.unregLoad(); } catch (e) {}
        try { if (st.unregShow) st.unregShow(); } catch (e) {}
        st.unregLoad = null; st.unregShow = null;
        // load → show → (광고가 닫힌 뒤) 다음 load
        setTimeout(function () { preload(type); }, 400);
    }
    function play(type, isRewarded) {
        return new Promise(function (resolve) {
            var st = STATE[type];
            var settled = false;
            var earned = false;
            function done(r) {
                if (settled) return; settled = true;
                try { if (st.unregShow) st.unregShow(); } catch (e) {}
                st.unregShow = null;
                reset(type);
                resolve(r);
            }
            try {
                st.unregShow = ads().showFullScreenAd({
                    options: { adGroupId: groupId(type) },
                    onEvent: function (ev) {
                        if (!ev) return;
                        if (ev.type === 'userEarnedReward') { earned = true; }
                        else if (ev.type === 'dismissed') {
                            if (isRewarded) done({ ok: earned, reason: earned ? 'rewarded' : 'dismissed' });
                            else done({ ok: true, reason: 'dismissed' });
                        }
                        else if (ev.type === 'failedToShow') { done({ ok: false, reason: 'failed' }); }
                    },
                    onError: function () { done({ ok: false, reason: 'error' }); }
                });
            } catch (e) { done({ ok: false, reason: 'error' }); return; }
            setTimeout(function () {
                if (isRewarded) done({ ok: earned, reason: earned ? 'rewarded' : 'timeout' });
                else done({ ok: false, reason: 'timeout' });
            }, 90000);
        });
    }
    return {
        isLimited: function () { return !groupId('rewarded'); },
        preload: function () { preload('rewarded'); preload('interstitial'); },
        showRewarded: async function (kind) {
            if (!available('rewarded')) return { ok: false, reason: 'unsupported' };
            if (!STATE.rewarded.loaded) {
                preload('rewarded');
                var ok = await waitLoaded('rewarded', 8000);
                if (!ok) return { ok: false, reason: 'no-fill' };
            }
            return play('rewarded', true);
        },
        showInterstitial: async function (kind) {
            if (!available('interstitial')) return { ok: false, reason: 'unsupported' };
            if (!STATE.interstitial.loaded) {
                preload('interstitial');
                var ok2 = await waitLoaded('interstitial', 5000);
                if (!ok2) return { ok: false, reason: 'no-fill' };
            }
            return play('interstitial', false);
        }
    };
})();"""

SCRIPT_TAG = """<script type="module" src="./ait-bridge.js"></script>
</body>"""

# 2026-12-20 SEO 작업으로 웹 원본 head에 description·keywords·robots(index)·canonical·OG·JSON-LD·GA4(gtag)가 들어갔다.
# 토스 실행 빌드(그리고 GitHub Pages에 함께 배포되는 toss/dist)는 본체 웹판과 내용이 중복되므로
# 원스토어 빌드처럼 최소 head로 정리한다: charset · __AIT_BUILD__ · robots noindex,follow · viewport · title.
SEO_HEAD_START = '    <meta name="description"'
VIEWPORT_OPEN = '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />'
TOSS_HEAD_BLOCK = ('    <script>window.__AIT_BUILD__ = true;</script>\n'
                   '    <meta name="robots" content="noindex,follow">\n'
                   '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />')
ROBOTS_NOINDEX = '<meta name="robots" content="noindex,follow">'
TITLE_WEB = '<title>충신이냐 역적이냐: 2000년 가문 키우기 | 무료 웹게임</title>'
TITLE_TOSS = '<title>충신이냐 역적이냐: 2000년 가문 키우기</title>'


def run(cmd, **kw):
    env = dict(os.environ)
    env["PATH"] = str(NODE_BIN) + os.pathsep + env.get("PATH", "")
    r = subprocess.run(cmd, env=env, **kw)
    if r.returncode != 0:
        raise SystemExit(f"명령 실패: {cmd}")


def main():
    if not SRC_HTML.exists():
        raise SystemExit(f"게임 원본이 없습니다: {SRC_HTML}")
    html = SRC_HTML.read_text(encoding="utf-8")

    if html.count(DEMO_BRIDGE) != 1:
        raise SystemExit(f"데모 AdBridge 블록을 정확히 1개 찾지 못했습니다 (count={html.count(DEMO_BRIDGE)})")
    html = html.replace(DEMO_BRIDGE, TOSS_BRIDGE)

    # 웹 SEO/GA4 head 블록 제거 → 토스 최소 head (원스토어 빌드와 동일한 규칙)
    if html.count(SEO_HEAD_START) != 1 or html.count(VIEWPORT_OPEN) != 1:
        raise SystemExit(f"웹 head 앵커를 찾지 못했습니다 (description={html.count(SEO_HEAD_START)}, viewport={html.count(VIEWPORT_OPEN)})")
    i = html.index(SEO_HEAD_START)
    j = html.index(VIEWPORT_OPEN)
    if not (0 < i < j):
        raise SystemExit("웹 head 블록 순서가 예상과 다릅니다")
    head_block = html[i:j + len(VIEWPORT_OPEN)]
    for must in ("googletagmanager", "application/ld+json", 'rel="canonical"', 'name="robots"'):
        if must not in head_block:
            raise SystemExit(f"제거 대상 웹 head 블록에 {must} 가 없습니다")
    html = html[:i] + TOSS_HEAD_BLOCK + html[j + len(VIEWPORT_OPEN):]
    if html.count(TITLE_WEB) != 1:
        raise SystemExit(f"웹 title을 정확히 1개 찾지 못했습니다 (count={html.count(TITLE_WEB)})")
    html = html.replace(TITLE_WEB, TITLE_TOSS, 1)

    if html.count("</body>") != 1:
        raise SystemExit("/body 태그가 1개가 아닙니다")
    html = html.replace("</body>", SCRIPT_TAG, 1)

    DIST.mkdir(parents=True, exist_ok=True)
    (DIST / "index.html").write_text(html, encoding="utf-8")
    for extra in ("manifest.webmanifest", "icon.svg"):
        p = SRC_DIR / extra
        if p.exists():
            shutil.copy2(p, DIST / extra)

    if not BRIDGE_SRC.exists():
        raise SystemExit(f"브리지 소스가 없습니다: {BRIDGE_SRC}")
    run([str(ESBUILD), str(BRIDGE_SRC), "--bundle", "--format=esm", "--target=es2018",
         "--minify", f"--outfile={BRIDGE_OUT}"], cwd=str(HERE))

    # ---- 검사 ----
    dist_html = (DIST / "index.html").read_text(encoding="utf-8")
    bridge_js = BRIDGE_OUT.read_text(encoding="utf-8")
    checks = {
        "dist/index.html 에 테스트 광고 ID 0건": dist_html.count("ait-ad-test") == 0 and bridge_js.count("ait-ad-test") == 0,
        "dist 에 demo:true 브리지 0건": "demo:true" not in dist_html,
        "리워드 그룹 ID 존재": REWARDED_ID in bridge_js,
        "전면 그룹 ID 존재": INTERSTITIAL_ID in bridge_js,
        "SDK 통합 광고 API loadFullScreenAd": "loadFullScreenAd" in bridge_js,
        "SDK 통합 광고 API showFullScreenAd": "showFullScreenAd" in bridge_js,
        "ait-bridge.js 스크립트 태그": 'src="./ait-bridge.js"' in dist_html,
        "window.__AIT_BUILD__ 마커": "window.__AIT_BUILD__ = true" in dist_html,
        "원스토어 브리지 미잔존": "__ONESTORE_ADS__" not in dist_html,
        "robots noindex,follow": ROBOTS_NOINDEX in dist_html and "index,follow,max-image-preview" not in dist_html,
        "canonical 제거": 'rel="canonical"' not in dist_html,
        "GA4(gtag) 제거": "googletagmanager" not in dist_html and "gtag(" not in dist_html,
        "OG·JSON-LD 제거": "application/ld+json" not in dist_html and "og:title" not in dist_html and "twitter:card" not in dist_html,
        "외부 스토어 링크 0건": all(x not in dist_html for x in ("apps.microsoft.com", "play.google.com", "onestore.co.kr", "apps.apple.com")),
        "애드센스 0건": "adsbygoogle" not in dist_html and "pagead2.googlesyndication" not in dist_html,
    }
    failed = [k for k, v in checks.items() if not v]
    for k, v in checks.items():
        print(("PASS " if v else "FAIL ") + k)
    if failed:
        raise SystemExit("검사 실패: " + ", ".join(failed))

    print(f"dist/index.html {len(dist_html.encode('utf-8')):,}B · dist/ait-bridge.js {len(bridge_js.encode('utf-8')):,}B")


if __name__ == "__main__":
    main()
