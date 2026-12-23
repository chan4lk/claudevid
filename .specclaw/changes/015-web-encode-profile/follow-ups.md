# Follow-ups

Deferred by the review loop: minors and pre-existing findings.

- [minor B4] `packages/cli/src/commands/render.ts:121` The default profile is defined twice: `findProfile()` in packages/cli/src/args.ts returns "final" when the flag is absent, and `runRender` applies `args.profile ?? "final"` again. If one default is changed, parsed CLI calls and direct `runRender` callers will use different profiles. Fix: keep the default in one place, for example by making `profile` required in `RenderCommandArgs` and dropping the `??` fallback, or by exporting a single default constant that both use. (round 1) <!-- fp:25bc6ba90be2 class:other -->
