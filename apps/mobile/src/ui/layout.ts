import { Platform, useWindowDimensions } from 'react-native';

/** Screens at least this wide get the website layout (web only). */
export const WIDE = 1024;
/** Width of the content area on the website. */
export const SITE_WIDTH = 1180;

/** True on a desktop-sized web browser, where the app lays out as a website. */
export function useWide() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= WIDE;
}
