# Spec: A lower-bitrate encode profile

## Functional requirements

- **FR-1:** `PROFILE_TABLE` has `web` at 8000 kbps. `preview` and `final` do not change.
- **FR-2:** `claudevid render --profile final|web` picks the profile. Without the flag it is `final`.
- **FR-3:** Any other value stops with an error that names the choices.
- **FR-4:** `README.md` covers install, quick start, commands and options, and shows the 3D, cartoon, realistic and Sinhala samples.

## Acceptance Criteria

- **AC-1:** `resolveProfile("web", ...)` returns 8000 kbps.
- **AC-2:** `render --profile web` passes `web` to the render pipeline; without the flag it passes `final`.
- **AC-3:** `--profile preview`, an unknown name and a missing value throw `ArgError`.
- **AC-4:** A real render with `--profile web` is smaller than the same render with `final`.
- **AC-5:** Every relative link in `README.md` resolves, and each of the four samples has a preview and a video in `docs/samples/`.

## Approach

`PROFILE_TABLE` stays the one list of names: `ProfileName` replaces the hand-written unions in `pipe.ts` and `render-pipeline.ts`.
`RenderCommandArgs.profile`, declared but never read until now, carries the choice.
`preview` is not offered on `render`, because it belongs to the `preview` command.
