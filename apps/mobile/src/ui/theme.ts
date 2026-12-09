/** PickPool colors and spacing, matching the mockup package. */
export const C = {
  navy: '#0F1B2D',
  navyRaised: '#1E2D45',
  navyText: '#C7D2E0',
  ground: '#F5F6F3',
  surface: '#FFFFFF',
  segment: '#E9ECE6',
  ink: '#111827',
  muted: '#4B5563',
  border: '#E3E6EA',
  inputBorder: '#D1D5DB',
  green: '#166534',
  greenBright: '#22C55E',
  greenSoft: '#DCFCE7',
  greenLine: '#86EFAC',
  orange: '#C2410C',
  orangeText: '#9A3412',
  orangeSoft: '#FFEDD5',
  amber: '#FDBA74',
  creamSoft: '#FFF7ED',
  blueSoft: '#DBEAFE',
  blueText: '#1E40AF',
  redSoft: '#FEE2E2',
  redText: '#991B1B',
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
export const R = { sm: 8, md: 12, lg: 14, xl: 16 } as const;

/** Headline font: Space Grotesk when loaded, system font otherwise. */
export const HEADLINE = { fontWeight: '700' as const };
