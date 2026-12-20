// Chart color tokens for Intent Analysis, per the dataviz skill's method:
// data marks use the validated reference palette (categorical identity +
// sequential magnitude + fixed status colors), NOT the brand's forest/clay
// palette - brand colors stay on UI chrome (buttons, nav, badges). Brand
// colors were tested against the skill's validator and failed every check
// (too low chroma, too close together for CVD readers) - see this
// conversation's build notes. Light mode only, matching the rest of this
// dashboard (no dark theme built yet).

// Categorical: fixed hue order, validated - first 3 slots pass ALL-pairs
// comparisons (needed here since a pie/donut chart puts every slot
// on-screen together, unlike a stacked bar where only adjacent pairs
// touch). With 14 possible categories but typically few actually in use,
// slots are assigned in the order categories are first encountered in the
// data, and anything past slot 8 folds into "Other" per the skill's rule.
export const CATEGORICAL: string[] = [
  "#2a78d6", // 1 blue
  "#eb6834", // 2 orange
  "#1baf7a", // 3 aqua
  "#eda100", // 4 yellow
  "#e87ba4", // 5 magenta
  "#008300", // 6 green
  "#4a3aa7", // 7 violet
  "#e34948", // 8 red
];

// Sequential (confidence score, a magnitude 0-1): one hue, light -> dark.
export const SEQUENTIAL = {
  100: "#cde2fb",
  200: "#9ec5f4",
  300: "#6da7ec",
  400: "#3987e5",
  500: "#256abf",
  600: "#184f95",
  700: "#0d366b",
};

// Status palette (fixed, never themed) - mapped to queue_status.
export const STATUS: Record<string, string> = {
  done: "#0ca30c", // good
  pending: "#fab219", // warning
  processing: "#fab219", // warning (in-progress reads the same as "not done yet")
  failed: "#d03b3b", // critical
  dismissed: "#6b6a66", // neutral gray - not one of the 4 status roles, deliberately muted
};

export const CHART_TEXT_PRIMARY = "#0b0b0b";
export const CHART_TEXT_SECONDARY = "#52514e";
export const CHART_SURFACE = "#fcfcfb";
export const CHART_GRID = "#e5e3dd";
