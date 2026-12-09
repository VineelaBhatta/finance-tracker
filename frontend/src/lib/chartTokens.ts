/**
 * Chart colours. Values come from the validated reference palette (light mode, white surface).
 * Categorical slots 1 and 2 passed the palette validator (CVD ΔE 26.6, normal-vision ΔE 35.2);
 * orange is below 3:1 on white, so every chart ships a visible legend, tooltips and a table view.
 */
export const chart = {
  surface: '#ffffff',
  ink: '#191919',
  inkSecondary: '#666666',
  grid: '#e7e7e7', // hairline, solid, one step off the surface
  axis: '#c2c2c2',
  income: '#257de0', // categorical slot 1
  expense: '#f47230', // categorical slot 2
  netWorth: '#257de0',
  neutralBar: '#c2c2c2', // "Uncategorised" / "Other": not a real category, so no hue
  deltaGood: '#006c10',
  deltaBad: '#dc3c3d',
} as const
