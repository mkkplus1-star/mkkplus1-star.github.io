import { defineConfig } from "@apps-in-toss/web-framework/config";

// 앱인토스 콘솔에 등록한 appName 과 반드시 동일해야 합니다.
export default defineConfig({
  appName: "family-legacy-700",
  webView: {},
  permissions: [],
  webBundleDir: "dist",
});
