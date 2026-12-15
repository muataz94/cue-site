// @ts-check
// Rail icons (CP-REDESIGN 3.6): 24 x 24 stroke paths, decorative only; mount builds them in the SVG namespace.
import { h } from './dom.js';

/** @type {Readonly<Record<string, string>>} */
export const ICON_PATHS = Object.freeze({
  '#/overview': 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  '#/review': 'M4 13l2-8h12l2 8v6H4zM4 13h5l1 2h4l1-2h5',
  '#/prompts': 'M4 5h16v11H9l-5 4z',
  '#/skills': 'M13 3L5 14h6l-1 7 8-11h-6z',
  '#/templates': 'M4 5h16v14H4zM4 10h16M10 10v9',
  '#/sync': 'M20 6v5h-5M4 18v-5h5M18.5 11A7 7 0 0 0 6 8M5.5 13A7 7 0 0 0 18 16',
  '#/ai-access': 'M10 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM10 12h11M17 12v4M21 12v3',
  '#/settings': 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4',
  '#/audit': 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
});

/**
 * @param {string} route a key of ICON_PATHS
 */
export const icon = (route) => h('svg', {
  class: 'icon', width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8',
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
}, h('path', { d: ICON_PATHS[route] ?? '' }));
