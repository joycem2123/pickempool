import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { C, F } from '@/ui/theme';

/** Laces Out brand colours: football leather and white laces. */
export const BRAND = { leather: '#7A3B1C', lace: '#FFFFFF' };

/** The laces mark: four stitches over one seam. */
export function LacesMark({ size = 40, color = BRAND.lace }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={(size * 48) / 70} viewBox="0 0 70 48" aria-hidden>
      <Rect x={4} y={20} width={62} height={7} rx={3.5} fill={color} />
      {[10, 24, 38, 52].map((x) => (
        <Rect key={x} x={x} y={8} width={7} height={31} rx={3.5} fill={color} />
      ))}
    </Svg>
  );
}

/** The app icon look: white laces on a leather tile. */
export function LacesIcon({ size = 44 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: BRAND.leather, alignItems: 'center', justifyContent: 'center' }}>
      <LacesMark size={size * 0.62} />
    </View>
  );
}

/** Icon plus the "laces out" wordmark. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <View accessibilityRole="image" accessibilityLabel="Laces Out" style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }}>
      <LacesIcon size={size} />
      <Text style={{ fontFamily: F.display, fontSize: size * 0.72, color: C.text, letterSpacing: 0.3 }}>LACES OUT</Text>
    </View>
  );
}
