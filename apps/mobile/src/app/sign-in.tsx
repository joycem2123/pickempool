import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '@/lib/api';
import { Body, Button, H1, Screen } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';

export default function SignIn() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [mode, setMode] = useState<'up' | 'in'>('up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'up') await api.signUp(name.trim(), email.trim(), password);
      else await api.signIn(email.trim(), password);
      // New accounts choose a team first; it themes the app.
      router.replace((next as '/') ?? (mode === 'up' ? '/team' : '/'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ paddingTop: S.xxl, gap: S.md }}>
        <H1>Pick every game.{'\n'}Beat your friends.</H1>
        <Body style={{ color: C.sub }}>
          {mode === 'up' ? 'Create a free account to start or join a pool.' : 'Welcome back.'}
        </Body>
      </View>
      <View style={styles.sheet}>
        {mode === 'up' && (
          <Field label="Display name" value={name} onChangeText={setName} autoComplete="name" />
        )}
        <Field label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        {error && <Text style={{ color: C.loss }}>{error}</Text>}
        <Button
          label={mode === 'up' ? 'Create account' : 'Sign in'}
          onPress={submit}
          disabled={busy || !email || password.length < 8 || (mode === 'up' && !name.trim())}
        />
        <Text style={styles.switch} onPress={() => setMode(mode === 'up' ? 'in' : 'up')} accessibilityRole="link">
          {mode === 'up' ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </Text>
        {/* Sign in with Apple / Google: add with expo-apple-authentication and Supabase OAuth. */}
      </View>
    </Screen>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} placeholderTextColor={C.sub} {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: C.card, borderRadius: 24, padding: S.xxl, gap: S.md, marginTop: S.lg },
  label: { fontSize: 13, fontFamily: F.semi, color: C.text },
  input: { height: 48, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 14, fontSize: 16, color: C.text },
  switch: { textAlign: 'center', color: C.accent, fontFamily: F.semi, paddingVertical: S.sm },
});
