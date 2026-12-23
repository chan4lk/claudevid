# Proposal: A lower-bitrate encode profile for `claudevid render`

**Created:** 2026-12-23
**Status:** ✅ Approved

## Problem

`render` always encodes with the `final` profile, a fixed 18 Mbps. A 15-minute 1080p60 video is about 2 GB, which makes copies
and uploads slow (25 minutes per video to YouTube on the operator's line).

## Proposed Solution

A third profile, `web`, at 8 Mbps, chosen with `claudevid render --profile web`. `final` stays the default.
On a 20 s clip of a 3D scene (1080p60, x264), 8 Mbps gives SSIM 0.998 against the 18 Mbps source.

## Scope

### In Scope
- `web` in `PROFILE_TABLE`, `--profile final|web` on `render`, help text and skill doc
- A `README.md` with four sample videos (added at the operator's request, 2026-12-23)

### Out of Scope
- Quality-based (CRF) encoding; `--profile` on `batch`, `generate` and `preview`

## Impact

- **Size:** bounded (alters the existing `render` command)
- **Files affected:** 18 (estimated)
- **Complexity:** small
- **Risk:** low: the default does not change

## Open Questions

- None. The operator asked on 2026-12-23 to add the profile, commit and push; that request is the approval. No party panel was run.
