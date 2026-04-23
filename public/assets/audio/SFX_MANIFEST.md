# Mosaik Audio Asset Manifest (Mobile-Light)

This pack is intentionally small for mobile. Use these exact file names and folders.

## 1) Core SFX (shared)
Place all files in:
`public/assets/audio/sfx/`

Required files:
- `tile_select.ogg` — tile tap/select (short, soft click)
- `pair_match.ogg` — successful pair match
- `pair_collision_impact.ogg` — tile collision impact at match hit moment
- `pair_mismatch.ogg` — invalid pair/shake
- `layer_uncover.ogg` — tile becomes playable after upper layer clears
- `board_rotate_whoosh.ogg` — board rotation transition
- `hint_reveal.ogg` — hint reveal pulse
- `undo_rewind.ogg` — undo rewind action
- `puzzle_complete.ogg` — puzzle solved

Optional (if you want separate best-score feedback):
- `new_best.ogg` — only for personal-best moments

## 2) Theme Ambience Loops
Each theme has one short loop.

- `public/assets/audio/ambience/nature/loop.ogg`
- `public/assets/audio/ambience/traditional/loop.ogg`
- `public/assets/audio/ambience/masks/loop.ogg`

## 3) Practical Mobile Targets (recommended)
- Format: `.ogg` (48 kHz or 44.1 kHz)
- SFX length: `80ms` to `900ms`
- Loop length: `20s` to `45s`
- Keep tails short and avoid heavy low-end to reduce muddiness on phone speakers.
- Avoid clipping; leave headroom.

## 4) Total Asset Count
- Required now: **11 files** (8 SFX + 3 ambience loops)
- Optional: +1 (`new_best.ogg`)
