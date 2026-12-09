# Browser support

Use the current stable browser on the device. The exact tested versions and outcomes belong with the build’s evidence. The browser models use WebAssembly and background workers. Play’s 3D view uses WebGL. Where 3D is unavailable, COCO Lab links to the 2D challenge, Concepts and Learn. Where the model runtime is unavailable, written lessons and first predictions still work.

| Browser | Verification |
| --- | --- |
| Chrome on desktop | Chromium automation covers the primary routes, model interaction and the installed offline app. Record the exact live release build before claiming release coverage. |
| Firefox on desktop | Run the primary-route and model checks in Playwright Firefox. Record the exact version and live result. |
| Safari on macOS | Playwright WebKit is an engine check. Native Safari hardware remains unverified. |
| Chrome on Android | Landscape and portrait Chromium emulation are available. The physical phone check is with Gautham. |
| Safari on iOS | Native Safari on iOS and Add to Home Screen remain unverified. |
