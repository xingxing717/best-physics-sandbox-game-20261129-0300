// config.js — every fixed number the game shares: stage size, physics tuning, the tool list
// and the palette. Nothing here changes at run time.

export const STAGE = { width: 1280, height: 720 };
export const TOOLBAR_H = 56;
/** The play field inside the stage, below the toolbar. */
export const FIELD = { left: 8, top: TOOLBAR_H + 8, right: STAGE.width - 8, bottom: STAGE.height - 8 };
/** The y of the floor's top surface: towers are measured up from here. */
export const GROUND_Y = 692;

export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const SOLVER_ITERATIONS = 10;
export const MAX_BODIES = 140;

export const GRAVITY_MIN = 200;
export const GRAVITY_MAX = 2000;
export const GRAVITY_DEFAULT = 900;

/** Piece sizes the spawn tools drop into the world. */
export const CRATE_SIZE = 52;
export const BALL_RADIUS = 20;
export const PLANK = { width: 156, height: 14 };
export const RAMP = { width: 176, height: 16 };

export const TOOLS = ['grab', 'box', 'ball', 'plank', 'ramp', 'erase'];
export const TOOL_LABELS = {
  grab: 'Grab',
  box: 'Box',
  ball: 'Ball',
  plank: 'Plank',
  ramp: 'Ramp',
  erase: 'Erase',
};

export const COLORS = {
  skyTop: '#1d2a4a',
  skyBottom: '#3a5a8c',
  grid: 'rgba(255,255,255,0.05)',
  ground: '#5a4030',
  groundEdge: '#8a6844',
  crate: '#c98f4e',
  crateEdge: '#8a5a26',
  crateBrace: 'rgba(120,72,28,0.55)',
  ball: '#d84f3a',
  ballDark: '#9c2f1f',
  plank: '#7d8ea3',
  plankEdge: '#4d5c70',
  ramp: '#e08a2e',
  rampEdge: '#9c5c14',
  target: '#ffd94d',
  toolbar: '#141a29',
  toolbarEdge: '#2c3852',
  button: '#232f47',
  buttonActive: '#b97e2c',
  buttonText: '#e8edf5',
  buttonDim: '#5d6a82',
  panel: 'rgba(16,22,38,0.88)',
  text: '#f2f5fa',
  textDim: '#a9b6cc',
};
