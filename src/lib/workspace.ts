// Pure helpers for workspaces: divisions and human-readable record numbers.
// No imports on purpose, so `node --test` can run this file directly
// (see tests/unit/workspace.test.mjs).

/** A business unit inside a customer company (e.g. "Building Systems", code BLD). */
export interface Division {
  id: string;
  name: string;
  /** 2–4 uppercase letters, used in project numbers: PRJ-{code}-001. */
  code: string;
}

export const DIVISION_CODE = /^[A-Z]{2,4}$/;

const padded = (n: number) => String(n).padStart(3, '0');

/** Highest trailing number among ids matching `prefix` + digits. */
const highestIn = (ids: (string | undefined)[], prefix: string): number => {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  return ids.reduce((max, id) => {
    const match = id?.match(pattern);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
};

/**
 * Next project number: `PRJ-{code}-NNN` per division, or `PRJ-NNN` when the
 * project has no division. Continues from the highest number in that series.
 */
export function nextProjectNumber(existing: (string | undefined)[], code?: string): string {
  const prefix = code ? `PRJ-${code}-` : 'PRJ-';
  return `${prefix}${padded(highestIn(existing, prefix) + 1)}`;
}

/**
 * A project-number series: the shared counter it is reserved from
 * (workspaces/{ws}/counters/{counterKey}), the highest number already used in
 * it, and how a reserved number is written.
 */
export function projectNumberSeries(existing: (string | undefined)[], code?: string) {
  const prefix = code ? `PRJ-${code}-` : 'PRJ-';
  return {
    counterKey: code ? `projects-${code}` : 'projects',
    highest: highestIn(existing, prefix),
    format: (n: number) => `${prefix}${padded(n)}`,
  };
}

/**
 * Next client organisation id: `ORG-{initials}-NNN`, where initials are the
 * first letters of up to three words of the client's name.
 */
export function nextOrganizationId(clientName: string, existing: (string | undefined)[]): string {
  const initials = clientName
    .trim()
    .split(/\s+/)
    .map(word => word.match(/[A-Za-z]/)?.[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 3) || 'CL';
  const prefix = `ORG-${initials}-`;
  return `${prefix}${padded(highestIn(existing, prefix) + 1)}`;
}

// Badge styles for divisions, picked by the division's position in the list.
const DIVISION_COLORS = [
  'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
];

export function divisionColor(index: number): string {
  const i = ((index % DIVISION_COLORS.length) + DIVISION_COLORS.length) % DIVISION_COLORS.length;
  return DIVISION_COLORS[i];
}

/**
 * Convert a hex colour (#rgb or #rrggbb) to the "H S% L%" triple used by the
 * theme's CSS variables (e.g. --primary: 142 71% 45%). Null if not a hex colour.
 */
export function hexToHsl(hex: string | undefined): string | null {
  const match = hex?.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;
  const digits = match[1].length === 3 ? [...match[1]].map(c => c + c).join('') : match[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(digits.slice(i, i + 2), 16) / 255);

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return `${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

// WCAG relative luminance of an HSL colour (h in degrees, s and l in 0-100).
function luminance(h: number, s: number, l: number): number {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// Aim a little above the 4.5:1 WCAG AA minimum so rounding never drops below it.
const READABLE = 4.6;

/** The lightest shade of the hue (at most `start`) that white text is readable on. */
function darkEnoughForWhite(h: number, s: number, start: number): number {
  let l = start;
  while (l > 5 && contrast(1, luminance(h, s, l)) < READABLE) l -= 1;
  return l;
}

/** The darkest shade of the hue (at least `start`) readable against a dark colour. */
function lightEnoughOn(h: number, s: number, start: number, darkLum: number): number {
  let l = start;
  while (l < 95 && contrast(luminance(h, s, l), darkLum) < READABLE) l += 1;
  return l;
}

/**
 * CSS that re-themes the app to a company's brand colour, for both light and
 * dark mode. The default theme (src/index.css) is tinted with one hue; this
 * swaps that hue for the brand's while keeping each variable's designed
 * saturation/lightness. The primary colour keeps the brand's hue and
 * saturation; its lightness is moved just enough to stay readable (white text
 * on it in light mode, dark text on it in dark mode), because the same
 * lightness is much brighter for yellow than for blue. `--success` is left
 * alone: it means "done", not "brand". Returns '' for an invalid colour.
 */
export function brandThemeCss(hex: string | undefined): string {
  const hsl = hexToHsl(hex);
  if (!hsl) return '';
  const [hStr, sPct, lPct] = hsl.split(' ');
  const h = Number(hStr);
  const sNum = parseInt(sPct, 10);
  const s = sPct;
  const l = parseInt(lPct, 10);

  // Dark text used on bright brand colours, and the dark card behind links.
  const darkText = `${h} 50% 7%`;
  const darkTextLum = luminance(h, 50, 7);
  const darkCardLum = luminance(h, 25, 12);

  const lightL = darkEnoughForWhite(h, sNum, Math.min(l, 50));
  const lightPrimary = `${h} ${s} ${lightL}%`;
  const darkL = lightEnoughOn(h, sNum, Math.min(Math.max(l, 45), 60), Math.max(darkTextLum, darkCardLum));
  const darkPrimary = `${h} ${s} ${darkL}%`;
  const sidebarPrimary = `${h} ${s} ${lightEnoughOn(h, sNum, 55, darkTextLum)}%`;

  const light: Record<string, string> = {
    '--primary': lightPrimary,
    '--ring': lightPrimary,
    '--secondary': `${h} 30% 94%`,
    '--muted': `${h} 20% 96%`,
    '--accent': `${h} 60% 92%`,
    '--accent-foreground': `${h} 72% 24%`,
    '--border': `${h} 12% 84%`,
    '--input': `${h} 10% 72%`,
    '--sidebar-background': `${h} 40% 18%`,
    '--sidebar-primary': sidebarPrimary,
    '--sidebar-primary-foreground': darkText,
    '--sidebar-accent': `${h} 40% 25%`,
    '--sidebar-border': `${h} 30% 25%`,
    '--sidebar-ring': sidebarPrimary,
    '--gradient-primary': `linear-gradient(135deg, hsl(${lightPrimary}) 0%, hsl(${h} ${s} ${Math.max(lightL - 6, 5)}%) 100%)`,
    '--gradient-card': `linear-gradient(180deg, hsl(0 0% 100%) 0%, hsl(${h} 30% 98%) 100%)`,
    '--gradient-sidebar': `linear-gradient(180deg, hsl(${h} 40% 18%) 0%, hsl(${h} 45% 12%) 100%)`,
  };
  const dark: Record<string, string> = {
    '--background': `${h} 30% 8%`,
    '--card': `${h} 25% 12%`,
    '--popover': `${h} 25% 12%`,
    '--primary': darkPrimary,
    '--primary-foreground': darkText,
    '--ring': darkPrimary,
    '--secondary': `${h} 25% 18%`,
    '--muted': `${h} 20% 18%`,
    '--muted-foreground': `${h} 10% 60%`,
    '--accent': `${h} 30% 20%`,
    '--accent-foreground': `${h} 60% 70%`,
    '--border': `${h} 20% 22%`,
    '--input': `${h} 15% 32%`,
    '--gradient-primary': `linear-gradient(135deg, hsl(${darkPrimary}) 0%, hsl(${h} ${s} ${Math.min(darkL + 6, 95)}%) 100%)`,
    '--sidebar-background': `${h} 35% 10%`,
    '--sidebar-primary': sidebarPrimary,
    '--sidebar-primary-foreground': darkText,
    '--sidebar-accent': `${h} 30% 18%`,
    '--sidebar-border': `${h} 25% 18%`,
    '--sidebar-ring': sidebarPrimary,
  };
  const block = (selector: string, vars: Record<string, string>) =>
    `${selector} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;
  return `${block(':root', light)}\n${block('.dark', dark)}\n`;
}

export function newDivisionId(): string {
  return `div-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
