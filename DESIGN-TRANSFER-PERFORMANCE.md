# Design transfer performance — checkpoint 21

## Evidence scope

Isolated real Chromium 144.0.7559.96 (headless, Linux), 390×844 CSS px, DPR 2, touch/mobile emulation, CDP CPU throttling ×4. Network and production data were not used. The fixture contained the decorative Canvas and the BKD block copied from the respective index.html versions; not the complete application. This is a component benchmark, not device/GPU or full-site acceptance.

- Before: 39273734e8fac9ed30e51b30ab5182f8dae0ecf2
- After: 03517ee717f7c02d2a8c54e64b23bbd93d7b6d30
- Runs: before, after, after, before; independent browser contexts.

## Observations

| Run | Buffer reallocations for 30 same-size resize events | Event dispatch duration (ms) | Average rAF interval (ms) | Touch ignored | Canvas nonempty after rotation with reduced motion |
| --- | ---: | ---: | ---: | --- | --- |
| Before 1 | 30 | 6.9 | 16.666 | No | No |
| After 1 | 0 | 1.3 | 16.666 | Yes | Yes |
| After 2 | 0 | 1.0 | 16.666 | Yes | Yes |
| Before 2 | 30 | 13.9 | 16.666 | No | No |

Mean synchronous event dispatch: 10.4 ms → 1.15 ms (88.9% lower in this limited sample). Browser frame callback cadence remained ~60 Hz. Both versions stopped recurrent drawing after reduced motion was enabled; only the candidate repainted on rotation. Candidate retained particle array for unchanged viewport.

## Reproduction outline

1. Extract the block from `const BKD =` up to (excluding) `const THEME_PIXEL` from each commit.
2. Run each separately in an HTML page containing a full-window fixed canvas with id bkDots and the theme root data-ios=bk, a viewport meta tag and CSS --bk-dot. Supply the $ querySelector helper.
3. Instrument canvas width/height setters and clearRect; enable the theme with bkDotsSync(); allow startup frames to settle.
4. Dispatch 30 synchronous resize events without changing viewport. Record elapsed dispatch time, count canvas dimension writes (two per allocation), and whether BKD.P identity changes. Observe rAF timestamps for 1.1 seconds.
5. Enable reduced motion, dispatch a touch pointermove, rotate to 844×390. Inspect nonzero alpha pixels and confirm no recurring draw.
6. Repeat in independent contexts with alternating versions.

## Acceptance and release restrictions

The five optimization workstreams have implementation changes; whole-application performance measurement, 120 fps on compatible real hardware, cross-browser/physical iPad testing and full regression remain unverified. Do not equate 60 Hz headless rAF cadence with 120 fps hardware acceptance. Candidate CI run 48805915561 was queued at the time of this checkpoint. Existing suites and visual matrix remain intact; no publishing, production data changes or business-rule changes.


## Report-route cue — 2026-12-11

Starting source 7f3e1da87a580ac9c008ade8a99e3579ff5486a5; exact previous report-motion.js blob 8de079bfb91836cb1103a6c8f9be5d7569039da8. Isolated headless Chromium fixture using source controller and synthetic report panes, representative theme attributes, simplified cue CSS. Four viewport sizes (320×790, 390×844, 844×390, 1440×900) × four themes × two schemes = 32 configurations each before/after. Stable-cue geometry reads in a 155ms sample: 321→64 (80.1% fewer, max 11→2 per case). Both versions pass 128/128 checks (aria-hidden/non-interactive, finite cleanup, loader cancellation, no same-route replay). Event-driven resize/scroll/mutation observers are scoped to active cue and disconnected on cancellation; CSS duration/easing and palette untouched. Hidden page/ancestor cancellation added. Not full-app CPU/FPS or physical 120Hz acceptance. Evidence: route-cue/before.js, after.js, check.py, results.json in current local workspace. Native browser suite expanded to verify cue reposition and cancellation, not yet run. No deployment.


## Route cue context follow-up — 2026-12-11

Same event-driven motion and CSS retained. Exact source on isolated Chromium: 72/72 candidate lifecycle cases versus 48/72 original; stable cue criterion (at most four geometry reads in six requestAnimationFrame callbacks) 8/8 both. No claim of full application FPS or performance acceptance. See DESIGN-TRANSFER-REGRESSION.md.


## Stage 21 — reproducible performance collection — 12.12.2026

Starting design HEAD 4f80d4b5134d9c23441d3abaa6cbb778a8b1f24c; main b93562f63dd2eff5879985c866fafa9b21ed2990; independent functional HEAD f8de1f5874f3d7da0c1a2e48022365aee74d0f66; previous CI 48884806638 queued when checked. No application source changes. The owner-approved accelerated process targets completion gates, not an artificial task quota. Added a shared performance sampler, metric tests and six candidate-only browser suites (role × scheme) under the existing regression glob. Inventory increases from 138 to 145 suites; all previous suites, six visual jobs/120 visual sessions, 16+16 regression shards and 600-second per-suite timeout remain unchanged. No workflow changes or new CI jobs. Each new role/scheme suite covers 5 existing viewport sizes ×4 themes (20 normal-motion demo sessions, 120 total planned) and all actual visible routes from the same authorized runtime menu as the visual suite. This is separate from reduced-motion visual capture. Loopback-only fixture server, route deny, service workers blocked, synthetic demo data, winter disabled, DPR1. No actual accounts, backend, source data, credentials or publication.

Metrics: raw rAF callback intervals, nearest-rank median/P95/P99/max, average callback cadence, strict interval counts over 8.333/16.667/50ms (not dropped/presented frame counts), long task count/duration when API supported (unsupported is null, not zero), visibility validity and at least 12 intervals for a usable sample. Chromium CDP cumulative Task/Script/Layout/RecalcStyle duration and count deltas across action+sample; missing/reset metrics null; heap size, DOM node/document/listener gauges at end, no leak claim. Separate Playwright wall time of action (includes automation/wait overhead), initial navigation timing, post-action rAF/long-task sample (650–1200ms, not every frame of the action or proof of loaded backend data), login first visible and steady after fonts/3s settle, synthetic demo entry including news, theme apply, each visible route, workspace idle. Records visible report loader count by client rects; do not infer server readiness. Records raw values, clean Git source SHA, browser/Playwright/Node/platform/architecture, partial phase evidence, session errors and explicit complete flag in audit-transfer-results/performance-ROLE-SCHEME.json. All expected sessions must complete without browser errors or invalid samples for collection to succeed. Every metric status MEASURED_NOT_DEVICE_ACCEPTANCE; no new relaxed numeric performance threshold or claim of 120 FPS. Full real-shell execution not performed because administrator browser URLBlocklist remains, and CI queued. Actual duration of six new browser suites is unmeasured; conservative scheduling estimate remains subject to real timing calibration.

Actual local checks: Node 22.16.0 metric unit tests 12/12, run via actual tests/design-performance-metrics.cjs wrapper in a temporary layout; six browser wrappers and shared runner syntax checked. Actual Chromium 144.0.7559.96 via installed Python-package Playwright driver, synthetic CSS transform animation, viewport 390x844 and 1440x900, 1100ms sample, three scenarios each: idle, deliberate 110ms main-thread block, simulated visibilitychange. Six scenario assertions passed. At 390: idle callback cadence 60.00Hz, max 16.8ms, zero long tasks; blocked 55.45Hz, max 100ms, one 110ms long task; visibility-change sample unusable. At 1440: idle 60.01Hz, max 16.8ms, zero long tasks; blocked 55.46Hz, max 100ms, one 112ms long task; visibility-change sample unusable. CDP TaskDuration nonnegative and longtask API supported. These validate instrumentation, not project performance. Raw data and native fixture retained in qa-performance/native-results.json, native.log, wrapper.log. No browser policy bypass. No claim independent review completed.

Physical acceptance protocol remains mandatory: freeze candidate SHA and reference SHA; use permitted offline demo/synthetic setup, same browser version/hardware/OS/display refresh/power mode/DPR/thermal state for comparison; test actual 120Hz-capable Mac/iPad (confirm display refresh in settings, record hardware), real Safari/WebKit and Chromium as applicable. Capture actual presented-frame/compositor timeline using browser developer performance tools/platform tracing, not rAF alone; evaluate normal and seasonal login, startup greeting, route/theme transitions and scroll/gesture/resize with normal motion plus separate reduced-motion accessibility run. Collect cold/warm repetitions (at least three per profile), raw frame intervals and long tasks, action/paint timing, memory snapshots across repeated navigation, screenshots and tracing files; compare like-for-like against the historical/accepted reference without lowering the approved 120 FPS target (8.33ms frame budget). Note device limitations, thermal throttling and unsupported APIs explicitly, retain outliers, do not claim a headless 60Hz or emulated 120Hz sample passes physical acceptance. No real device or presentation trace available here. 19/24 (79.2% milestone reach) unchanged. Main, functional branch, backend, source data, rights, calculations, production and publication unchanged. Stage 21 infrastructure ready for actual full-QA run; five acceptance stages still open. Prioritize a permitted external runner and actual evidence instead of speculative changes.
