import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from '@expo-google-fonts/inter';
import { teamInfo } from '@pickpool/engine';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import Head from 'expo-router/head';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useApp } from '@/store/app';
import { SiteHeader, useWide } from '@/ui/SiteNav';
import { C, F, applyTheme } from '@/ui/theme';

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
    SpaceGrotesk_700Bold,
  });
  const team = useApp((s) => s.favoriteTeam);
  const wide = useWide();
  const appearance = useApp((s) => s.appearance);
  const system = useColorScheme();
  const mode = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;

  // Re-colour for the mode and favourite team (no-op unless one changed); the Stack key
  // below remounts the app so every screen picks up the new colours.
  applyTheme(mode, team ? teamInfo(team) : null);

  const ready = fontsLoaded || !!fontError;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: C.bg, card: C.bg, primary: C.accent, text: C.text, border: C.lineSoft } };

  return (
    <ThemeProvider value={navTheme}>
      <Head>
        <title>Laces Out · NFL pick&apos;em pools</title>
        <meta name="theme-color" content="#7A3B1C" />
      </Head>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        key={`${mode}-${team ?? 'pickpool'}`}
        screenOptions={{
          // On a wide web screen every page gets the website's navigation and a page title.
          ...(wide ? { header: ({ options, back }) => <SiteHeader title={typeof options.title === 'string' ? options.title : undefined} canGoBack={!!back} /> } : null),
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
        <Stack.Screen name="team" options={{ title: 'Your team', presentation: wide ? 'card' : 'modal' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="person/[id]" options={{ title: 'Profile' }} />
      </Stack>
    </ThemeProvider>
  );
}
