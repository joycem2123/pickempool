import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from '@expo-google-fonts/inter';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import '@/lib/teamTheme';

import { useApp } from '@/store/app';
import { C, F } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
  });
  const team = useApp((s) => s.favoriteTeam);

  // lib/teamTheme re-colours the app when this changes; the Stack key remounts it.

  const ready = fontsLoaded || !!fontError;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  const navTheme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.accent, text: C.text, border: C.lineSoft } };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="light" />
      <Stack
        key={team ?? 'default'}
        screenOptions={{
          headerStyle: { backgroundColor: C.bg },
          headerShadowVisible: false,
          headerTintColor: C.accent,
          headerTitleStyle: { color: C.text, fontFamily: F.bold },
          contentStyle: { backgroundColor: C.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="new-league" options={{ title: 'Create a league' }} />
        <Stack.Screen name="join-league" options={{ title: 'Join a league' }} />
        <Stack.Screen name="join/[token]" options={{ title: 'Join league' }} />
        <Stack.Screen name="commissioner" options={{ title: 'Commissioner centre' }} />
        <Stack.Screen name="team" options={{ title: 'Your team', presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}
