import { StyleSheet } from 'react-native';

/**
 * Laces Out design tokens. Light by default; dark ("stadium at night") is a setting.
 * One accent colour, which follows the user's favourite team if they chose one.
 *
 * `C` is updated in place by `applyTheme`, and the root layout remounts the app when
 * the theme changes. Stylesheets made with `themed()` are rebuilt for the new colours.
 */
type Token =
  | 'bg' | 'bgRaised' | 'card' | 'cardHi' | 'line' | 'lineSoft' | 'text' | 'sub' | 'dim'
  | 'accent' | 'accentInk' | 'accentSoft' | 'heroFrom' | 'heroTo'
  | 'win' | 'winSoft' | 'loss' | 'lossSoft' | 'push' | 'pushSoft' | 'live' | 'liveSoft'
  | 'info' | 'infoSoft' | 'gold' | 'goldSoft' | 'bronze' | 'hot'
  | 'track' | 'overlay' | 'avgLine' | 'badgeEdge';

export type Mode = 'light' | 'dark';

const LIGHT: Record<Token, string> = {
  bg: '#F3F4F7',
  bgRaised: '#EBEDF1',
  card: '#FFFFFF',
  cardHi: '#FAFBFC',
  line: '#D9DDE4',
  lineSoft: '#E6E9EE',
  text: '#0E1116',
  sub: '#4A5363',
  dim: '#7A8494',
  accent: '#0E9F55',
  accentInk: '#FFFFFF',
  accentSoft: 'rgba(14,159,85,0.10)',
  heroFrom: '#E3F5EA',
  heroTo: '#FFFFFF',
  win: '#0E9F62',
  winSoft: 'rgba(14,159,98,0.11)',
  loss: '#DC3545',
  lossSoft: 'rgba(220,53,69,0.10)',
  push: '#C27C00',
  pushSoft: 'rgba(214,140,0,0.12)',
  live: '#E0243A',
  liveSoft: 'rgba(224,36,58,0.10)',
  info: '#2470D6',
  infoSoft: 'rgba(36,112,214,0.10)',
  gold: '#B57A00',
  goldSoft: 'rgba(214,150,0,0.12)',
  bronze: '#A0612B',
  hot: '#E8590C',
  track: 'rgba(14,17,22,0.08)',
  overlay: 'rgba(14,17,22,0.05)',
  avgLine: 'rgba(14,17,22,0.55)',
  badgeEdge: 'rgba(0,0,0,0.08)',
};

const DARK: Record<Token, string> = {
  bg: '#07090D',
  bgRaised: '#0C1017',
  card: '#11161F',
  cardHi: '#171E2A',
  line: '#222B3A',
  lineSoft: '#19202C',
  text: '#F4F6FA',
  sub: '#A3ADBF',
  dim: '#6A7488',
  accent: '#C8FF3C',
  accentInk: '#0B1100',
  accentSoft: 'rgba(200,255,60,0.12)',
  heroFrom: '#1A2A0A',
  heroTo: '#0F1A12',
  win: '#2FE39A',
  winSoft: 'rgba(47,227,154,0.13)',
  loss: '#FF5D6E',
  lossSoft: 'rgba(255,93,110,0.13)',
  push: '#FFC24B',
  pushSoft: 'rgba(255,194,75,0.13)',
  live: '#FF3B4E',
  liveSoft: 'rgba(255,59,78,0.15)',
  info: '#62B4FF',
  infoSoft: 'rgba(98,180,255,0.13)',
  gold: '#FFCB52',
  goldSoft: 'rgba(255,203,82,0.13)',
  bronze: '#CD7F32',
  hot: '#FF8A3D',
  track: 'rgba(255,255,255,0.08)',
  overlay: 'rgba(255,255,255,0.06)',
  avgLine: 'rgba(255,255,255,0.55)',
  badgeEdge: 'rgba(255,255,255,0.12)',
};

export const C: Record<Token, string> = { ...LIGHT };

let current: Mode = 'light';
/** The mode currently applied */
export const themeMode = () => current;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const R = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;

/** Font families, loaded in the root layout. Set the family instead of fontWeight. */
export const F = {
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  black: 'Inter_800ExtraBold',
  /** Condensed scoreboard face for numbers, scores and big headings */
  display: 'BarlowCondensed_700Bold',
  displayHeavy: 'BarlowCondensed_800ExtraBold',
  displayMedium: 'BarlowCondensed_600SemiBold',
  /** The Laces Out wordmark */
  brand: 'SpaceGrotesk_700Bold',
} as const;

// ---------------------------------------------------------------- colour maths

/** Perceived brightness 0–255 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

/** Readable text colour on a colour. */
export function inkOn(hex: string): string {
  return luminance(hex) > 160 ? '#0B0D12' : '#FFFFFF';
}

/** Tint a hex colour with alpha, e.g. for a team-coloured glow. */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const hex = (r: number, g: number, b: number) => `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;

/** Mix a colour toward white (t = 0..1). */
export function lighten(c: string, t: number): string {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number) => Math.round(v + (255 - v) * t);
  return hex(ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255));
}

/** Mix a colour toward black (t = 0..1). */
export function darken(c: string, t: number): string {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number) => Math.round(v * (1 - t));
  return hex(ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255));
}

const saturation = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  const v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const max = Math.max(...v);
  return max ? (max - Math.min(...v)) / max : 0;
};

/** The team colour to use as the accent: vivid and readable on this mode's background. */
export function teamAccent(team: { color: string; accent: string }, m: Mode): string {
  const both = [team.color, team.accent];
  if (m === 'dark') {
    const usable = both.filter((c) => luminance(c) < 235);
    const vivid = usable.filter((c) => luminance(c) >= 60 && saturation(c) >= 0.25).sort((a, b) => saturation(b) - saturation(a));
    let a = vivid[0] ?? usable.sort((x, y) => saturation(y) - saturation(x))[0] ?? team.color;
    for (let i = 0; i < 8 && luminance(a) < 85; i++) a = lighten(a, 0.12);
    return a;
  }
  // Light: dark enough to read as text on white, and as vivid as possible.
  const score = (c: string) => saturation(c) * (1 - Math.abs(luminance(c) - 105) / 150);
  const usable = both.filter((c) => luminance(c) > 12 && luminance(c) < 165).sort((a, b) => score(b) - score(a));
  let best = usable[0];
  if (best && saturation(best) >= 0.15) {
    // Bright colours (Seahawks lime, Dolphins aqua) are darkened so white text reads on them.
    for (let i = 0; i < 8 && luminance(best) > 115; i++) best = darken(best, 0.08);
    return best;
  }
  // Greys and golds: the darkest of the two, or the brightest darkened until it reads.
  const darkest = [...both].sort((a, b) => luminance(a) - luminance(b))[0]!;
  if (luminance(darkest) < 60) return darkest;
  let a = [...both].sort((x, y) => saturation(y) - saturation(x))[0]!;
  for (let i = 0; i < 8 && luminance(a) > 140; i++) a = darken(a, 0.12);
  return a;
}

let version = 0;
let applied = '';

/**
 * Set the colours for a mode and (optionally) a favourite team. Cheap to call on every
 * render: it only does work when the mode or team changes.
 */
export function applyTheme(m: Mode, team: { code: string; color: string; accent: string } | null) {
  const key = `${m}:${team?.code ?? ''}`;
  if (key === applied) return;
  applied = key;
  current = m;
  Object.assign(C, m === 'dark' ? DARK : LIGHT);
  if (team) {
    const accent = teamAccent(team, m);
    Object.assign(C, {
      accent,
      accentInk: inkOn(accent),
      accentSoft: alpha(accent, m === 'dark' ? 0.13 : 0.1),
      heroFrom: m === 'dark' ? darken(team.color, luminance(team.color) > 120 ? 0.6 : 0.25) : lighten(accent, 0.86),
      heroTo: m === 'dark' ? darken(team.color, 0.82) : '#FFFFFF',
    });
  }
  version++;
}

/**
 * A stylesheet that is rebuilt with the current colours whenever the theme changes.
 * Use like StyleSheet.create: `const styles = themed(() => ({ ... }))`.
 */
export function themed<T extends Parameters<typeof StyleSheet.create>[0]>(make: () => T): Readonly<T> {
  let cache: Readonly<T> | null = null;
  let built = -1;
  return new Proxy({} as Readonly<T>, {
    get(_, key) {
      if (!cache || built !== version) {
        cache = StyleSheet.create(make());
        built = version;
      }
      return (cache as Readonly<T>)[key as keyof T];
    },
  });
}
