export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;

export const TILE_SIZE = 76;
export const TILE_GAP = 4;
export const TILE_STEP = TILE_SIZE + TILE_GAP;
export const TILE_FACE_WIDTH_RATIO = 0.76;
export const TILE_FACE_HEIGHT_RATIO = 1.02;
export const TILE_BASE_TEXTURE_KEY = 'tile_base_template';
export const TILE_THEME_SEQUENCE = [
  { folder: 'nature', tilePrefix: 'nature', label: 'Nature', backgroundFilename: 'nature.png' },
  { folder: 'traditional', tilePrefix: 'traditional', label: 'Traditional', backgroundFilename: 'traditional.png' },
  { folder: 'masks', tilePrefix: 'mask', label: 'Masks', backgroundFilename: 'mask.png' },
] as const;
export const MAIN_MENU_BACKGROUND_FILENAME = 'mainmenu.png';

// 3D depth effect: each upper layer is shifted this many px toward upper-right
export const LAYER_SHADOW_X = 10;
export const LAYER_SHADOW_Y = 10;

// Layer sizes top->bottom: 2x2, 3x3, 4x4, 5x5
// Total tiles: 4+9+16+25 = 54
export const PYRAMID_LAYER_SIZES = [2, 3, 4, 5];
export const PYRAMID_LAYERS = PYRAMID_LAYER_SIZES.length;
export const TILE_TYPES = [
  'nature_01',
  'nature_02',
  'nature_03',
  'nature_04',
  'nature_05',
  'nature_06',
  'nature_07',
  'nature_08',
];

export const COLOR_ACCESSIBLE_TILE = 0xffffff;
export const WHITE_BARRIER_APPEAR_DURATION = 260; // ms fade transitions for accessible state
export const REVEAL_DURATION = 500; // ms for temporary color peek
export const MATCH_CONFIRM_DURATION = 120; // ms for match confirmation pop
export const MATCH_ANIM_DURATION = 250; // ms for remove animation
export const UNDO_MOVE_PENALTY = 3;
export const UNDO_REWIND_DURATION = 320;
export const HINT_MOVE_PENALTY = 7;
export const HINT_REVEAL_DURATION = 650;
export const ROTATION_MATCH_INTERVAL = 3;
export const ROTATION_TELEGRAPH_DURATION = 360;
export const ROTATION_ANIM_DURATION = 560;

export const COLOR_SELECTED_BORDER = 0xb8b8b8;
export const COLOR_MATCH_CONFIRM_BORDER = 0x9ddc7f;
export const COLOR_COVERED_OVERLAY = 0x000000;
export const COVERED_ALPHA = 0.58; // covered tiles appear darker
export const ACCESSIBLE_ALPHA = 1.0;
export const SELECTED_BORDER_WIDTH = 1;
