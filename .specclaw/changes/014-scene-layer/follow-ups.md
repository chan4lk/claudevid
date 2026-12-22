# Follow-ups

Deferred by the review loop: minors and pre-existing findings.

- [minor B12] `packages/cli/src/commands/check-motion.ts:75` The FFmpeg child has no timeout, so an input that stalls (FIFO or network URL) hangs the command. Add a bounded timeout that kills the child and reports that the check did not run. (round 1) <!-- fp:5d64b035bcda class:other -->
- [minor B4] `packages/cli/test/scene-layer.live.test.ts:17` Chrome detection is copied into three test files. This copy omits /opt/google/chrome/chrome, so on Linux with Chrome installed the pipeline tests are skipped while the other two suites run. Share one helper. (round 1) <!-- fp:7b7a2c6a74b9 class:other -->
- [minor B4] `.claude/skills/video-generator/SKILL.md:113` SKILL.md (and the director prompt) recommends blur: 2 for scene layers without exception. The realistic kit does its own motion blur and says to leave blur at 1, as its example does. State that exception in both places, or readers will double the capture cost of the slowest style. (round 1) <!-- fp:6d1bff6d7242 class:other -->
- [minor B1] `packages/layer-scene/src/browser.ts:237` page.goto is outside the try that calls checkPage. If serve refuses the entry document itself, goto rejects and the recorded reason is never read, so the failure is not reported as the intended SceneError. Catch the goto rejection and call checkPage(), or wrap it in a SceneError. (round 2) <!-- fp:cd69b3aec11d class:other -->
- [minor B1] `packages/layer-scene/src/browser.ts:196` Blocked WebSockets are still silent: the routeWebSocket handler closes the socket without recording anything in `refused`, unlike every other blocked request. Record the URL there too. (round 2) <!-- fp:36deff4d4783 class:other -->
