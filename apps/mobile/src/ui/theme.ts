/**
 * PickPool design tokens. Dark, high-contrast "stadium at night" look: near-black
 * ground, raised slate cards, one electric accent, and team colours for identity.
 */
export const C: Record<
  | 'bg' | 'bgRaised' | 'card' | 'cardHi' | 'line' | 'lineSoft' | 'text' | 'sub' | 'dim'
  | 'accent' | 'accentInk' | 'accentSoft' | 'heroFrom' | 'heroTo'
  | 'win' | 'winSoft' | 'loss' | 'lossSoft' | 'push' | 'pushSoft' | 'live' | 'info' | 'infoSoft' | 'gold',
  string
> = {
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
  /** Home hero gradient, tinted by the accent */
  heroFrom: '#1A2A0A',
  heroTo: '#0F1A12',

  win: '#2FE39A',
  winSoft: 'rgba(47,227,154,0.13)',
  loss: '#FF5D6E',
  lossSoft: 'rgba(255,93,110,0.13)',
  push: '#FFC24B',
  pushSoft: 'rgba(255,194,75,0.13)',
  live: '#FF3B4E',
  info: '#62B4FF',
  infoSoft: 'rgba(98,180,255,0.13)',
  gold: '#FFCB52',
};

const DEFAULT_ACCENT = C.accent;

/** Mix a colour toward white (t = 0..1). */
function lighten(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v + (255 - v) * t);
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}

/** Mix a colour toward black (t = 0..1). */
function darken(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v * (1 - t));
  return `#${((1 << 24) | (ch((n >> 16) & 255) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255)).toString(16).slice(1).toUpperCase()}`;
}

const saturation = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const max = Math.max(...v);
  return max ? (max - Math.min(...v)) / max : 0;
};

/**
 * Re-colour the app for a favourite team: the accent becomes the team's most vivid
 * colour, lifted until it stands out on the dark background. Null restores the default.
 * Call before rendering (the root layout remounts the app when the team changes).
 */
export function applyTeamTheme(team: { color: string; accent: string } | null) {
  if (!team) {
    Object.assign(C, { accent: DEFAULT_ACCENT, accentInk: '#0B1100', accentSoft: 'rgba(200,255,60,0.12)', heroFrom: '#1A2A0A', heroTo: '#0F1A12' });
    return;
  }
  // Prefer a team colour that is already bright and vivid enough to read on the dark
  // background (Seahawks green over navy); otherwise lift the most vivid one.
  const both = [team.color, team.accent].filter((c) => luminance(c) < 235);
  const vivid = both.filter((c) => luminance(c) >= 60 && saturation(c) >= 0.25).sort((a, b) => saturation(b) - saturation(a));
  let accent = vivid[0] ?? both.sort((a, b) => saturation(b) - saturation(a))[0] ?? team.color;
  for (let i = 0; i < 8 && luminance(accent) < 85; i++) accent = lighten(accent, 0.12);
  Object.assign(C, {
    accent,
    accentInk: inkOn(accent),
    accentSoft: alpha(accent, 0.13),
    heroFrom: darken(team.color, luminance(team.color) > 120 ? 0.6 : 0.25),
    heroTo: darken(team.color, 0.82),
  });
}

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
} as const;

/** Perceived brightness 0–255 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

/** Readable text colour on a team colour. */
export function inkOn(hex: string): string {
  return luminance(hex) > 160 ? '#0B0D12' : '#FFFFFF';
}

/** Tint a hex colour with alpha, e.g. for a team-coloured glow. */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
