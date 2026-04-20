export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;

export const TILE_SIZE = 76;
export const TILE_GAP = 4;
export const TILE_STEP = TILE_SIZE + TILE_GAP;

// 3D depth effect: each upper layer is shifted this many px toward upper-right
export const LAYER_SHADOW_X = 10;
export const LAYER_SHADOW_Y = 10;

// Layer sizes top→bottom: 2×2, 3×3, 4×4, 1×1 (hidden "treasure" at bottom)
// Total tiles: 4+9+16+1 = 30 = 15 pairs  ·  5 types × 3 pairs × 2 = 30
export const PYRAMID_LAYER_SIZES = [2, 3, 4, 1];
export const PYRAMID_LAYERS = PYRAMID_LAYER_SIZES.length;
export const TILE_COLORS: Record<string, number> = {
  red:    0xe05555,
  blue:   0x4a90d9,
  green:  0x5ab55a,
  yellow: 0xe0b84a,
  purple: 0x9b6bc4,
};

export const TILE_TYPES = Object.keys(TILE_COLORS);
export const PAIRS_PER_TYPE = 3; // 5 types × 3 pairs × 2 tiles = 30

export const COLOR_ACCESSIBLE_TILE = 0xffffff;
export const REVEAL_DURATION = 500;   // ms for temporary color peek
export const MATCH_ANIM_DURATION = 250; // ms for remove animation

export const COLOR_SELECTED_BORDER = 0xffffff;
export const COLOR_COVERED_OVERLAY = 0x000000;
export const COVERED_ALPHA = 0.45;    // covered tiles appear darker
export const ACCESSIBLE_ALPHA = 1.0;
export const SELECTED_BORDER_WIDTH = 3;
