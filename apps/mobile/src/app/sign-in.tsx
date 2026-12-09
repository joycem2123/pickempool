import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api } from '@/lib/api';
import { Body, Button, H1, Screen } from '@/ui/kit';
import { LogoBanner } from '@/ui/Logo';
import { C, F, R, S, themed } from '@/ui/theme';

const USERNAME = /^[a-zA-Z0-9_.]{3,20}$/;

export default function SignIn() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [mode, setMode] = useState<'up' | 'in'>('up');
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState<{ name: string; free: boolean } | null>(null);

  // Check the username shortly after typing stops.
  useEffect(() => {
    if (mode !== 'up' || !USERNAME.test(username)) return;
    let live = true;
    const t = setTimeout(() => {
      api.usernameAvailable(username).then((free) => live && setTaken({ name: username, free }), () => {});
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [username, mode]);

  const formatOk = USERNAME.test(username);
  const status = !username
    ? null
    : !formatOk
      ? { ok: false, text: '3–20 letters, numbers, dots or underscores' }
      : taken?.name === username
        ? taken.free
          ? { ok: true, text: `@${username} is available` }
          : { ok: false, text: `@${username} is taken` }
        : { ok: true, text: 'Checking…' };
  const canSignUp = firstName.trim() && lastName.trim() && formatOk && taken?.name === username && taken.free;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'up')
        await api.signUp({ firstName: firstName.trim(), lastName: lastName.trim(), username, email: email.trim(), password });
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
        <LogoBanner size={40} height={128} />
        <H1>Pick every game.{'\n'}Beat your friends.</H1>
        <Body style={{ color: C.sub }}>{mode === 'up' ? 'Create a free account to start or join a pool.' : 'Welcome back.'}</Body>
      </View>
      <View style={styles.sheet}>
        {mode === 'up' && (
          <>
            <View style={{ flexDirection: 'row', gap: S.md }}>
              <View style={{ flex: 1 }}>
                <Field label="First name" value={firstName} onChangeText={setFirst} autoComplete="given-name" textContentType="givenName" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Last name" value={lastName} onChangeText={setLast} autoComplete="family-name" textContentType="familyName" />
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Field
                label="Username"
                value={username}
                onChangeText={(t) => setUsername(t.replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 20))}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username-new"
                placeholder="How friends find you"
              />
              {status && <Text style={{ fontSize: 12, fontFamily: F.semi, color: status.ok ? C.win : C.loss }}>{status.text}</Text>}
            </View>
          </>
        )}
        <Field label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'password'} />
        {mode === 'up' && <Text style={styles.hint}>At least 8 characters.</Text>}
        {error && <Text style={{ color: C.loss }}>{error}</Text>}
        <Button
          label={mode === 'up' ? 'Create account' : 'Sign in'}
          onPress={submit}
          disabled={busy || !email || password.length < 8 || (mode === 'up' && !canSignUp)}
        />
        <Text style={styles.switch} onPress={() => setMode(mode === 'up' ? 'in' : 'up')} accessibilityRole="link">
          {mode === 'up' ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </Text>
      </View>
    </Screen>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} placeholderTextColor={C.dim} {...props} />
    </View>
  );
}

const styles = themed(() => ({
  sheet: { backgroundColor: C.card, borderRadius: 24, padding: S.xxl, gap: S.md, marginTop: S.lg },
  label: { fontSize: 13, fontFamily: F.semi, color: C.text },
  hint: { fontSize: 12, color: C.dim, marginTop: -6 },
  input: { height: 48, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 14, fontSize: 16, color: C.text },
  switch: { textAlign: 'center', color: C.accent, fontFamily: F.semi, paddingVertical: S.sm },
}));
