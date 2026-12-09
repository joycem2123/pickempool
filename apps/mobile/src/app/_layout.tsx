import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { C } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: C.green,
          headerTitleStyle: { color: C.ink, fontWeight: '700' },
          contentStyle: { backgroundColor: C.ground },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="new-league" options={{ title: 'Create a league' }} />
        <Stack.Screen name="join-league" options={{ title: 'Join a league' }} />
        <Stack.Screen name="join/[token]" options={{ title: 'Join league' }} />
        <Stack.Screen name="commissioner" options={{ title: 'Commissioner centre' }} />
      </Stack>
    </>
  );
}
