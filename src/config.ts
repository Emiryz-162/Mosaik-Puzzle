export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;

export const TILE_SIZE = 76;
export const TILE_GAP = 4;
export const TILE_STEP = TILE_SIZE + TILE_GAP;

// 3D depth effect: each upper layer is shifted this many px toward upper-right
export const LAYER_SHADOW_X = 10;
export const LAYER_SHADOW_Y = 10;

// Layer sizes top->bottom: 2x2, 3x3, 4x4, 5x5
// Total tiles: 4+9+16+25 = 54
export const PYRAMID_LAYER_SIZES = [2, 3, 4, 5];
export const PYRAMID_LAYERS = PYRAMID_LAYER_SIZES.length;
export const TILE_TYPES = [
  'mosaik_01',
  'mosaik_02',
  'mosaik_03',
  'mosaik_04',
  'mosaik_05',
  'mosaik_06',
];

export const COLOR_ACCESSIBLE_TILE = 0xffffff;
export const WHITE_BARRIER_APPEAR_DURATION = 120; // ms fade-in for accessible white barrier
export const REVEAL_DURATION = 500; // ms for temporary color peek
export const MATCH_CONFIRM_DURATION = 120; // ms for match confirmation pop
export const MATCH_ANIM_DURATION = 250; // ms for remove animation

export const COLOR_SELECTED_BORDER = 0xb8b8b8;
export const COLOR_MATCH_CONFIRM_BORDER = 0x9ddc7f;
export const COLOR_COVERED_OVERLAY = 0x000000;
export const COVERED_ALPHA = 0.58; // covered tiles appear darker
export const ACCESSIBLE_ALPHA = 1.0;
export const SELECTED_BORDER_WIDTH = 1;
