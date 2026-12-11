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
