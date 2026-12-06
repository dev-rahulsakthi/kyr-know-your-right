/**
 * Single source of truth for KYR responsive breakpoints.
 * Matches Tailwind @theme breakpoints in src/app/globals.css.
 */
export const BREAKPOINTS = {
  xs: 0,
  sm: 480,
  md: 768,
  lg: 1024,
  xl: 1440,
} as const;

export type BreakpointKey = keyof typeof BREAKPOINTS;

export const TABLE_MIN_WIDTH_PX = 900;
export const MIN_TOUCH_TARGET_PX = 44;
export const LANDSCAPE_MAX_HEIGHT_PX = 500;
