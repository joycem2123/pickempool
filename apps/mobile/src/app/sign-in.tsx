import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api } from '@/lib/api';
import { setStatusBarStyle } from 'expo-status-bar';

import { Button, Display, Screen } from '@/ui/kit';
import { useWide } from '@/ui/layout';
import { BRAND, Lockup } from '@/ui/Logo';
import { F, R, S, themeMode, themed } from '@/ui/theme';

const USERNAME = /^[a-zA-Z0-9_.]{3,20}$/;

export default function SignIn() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const desktop = useWide();
  const [mode, setMode] = useState<'up' | 'in'>('up');
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Light status bar text on the leather background.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle(themeMode() === 'dark' ? 'light' : 'dark');
    }, []),
  );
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

  const form = (
      <View style={[styles.sheet, desktop && styles.sheetDesk]}>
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
              {status && <Text style={{ fontSize: 12, fontFamily: F.semi, color: status.ok ? '#B9F3C9' : '#FFCABF' }}>{status.text}</Text>}
            </View>
          </>
        )}
        <Field label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'password'} />
        {mode === 'up' && <Text style={styles.hint}>At least 8 characters.</Text>}
        {error && <Text style={{ color: '#FFCABF', fontFamily: F.semi }}>{error}</Text>}
        <Button
          kind="lace"
          label={mode === 'up' ? 'Create account' : 'Sign in'}
          onPress={submit}
          disabled={busy || !email || password.length < 8 || (mode === 'up' && !canSignUp)}
        />
        <Text style={styles.switch} onPress={() => setMode(mode === 'up' ? 'in' : 'up')} accessibilityRole="link">
          {mode === 'up' ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </Text>
      </View>
  );

  if (desktop)
    return (
      <Screen bg={BRAND.leather} wide>
        <View style={styles.desk}>
          <View style={styles.deskHero}>
            <View accessibilityRole="image" accessibilityLabel="Laces Out">
              <Lockup size={56} />
            </View>
            <Display size={64} style={{ color: BRAND.lace }}>Pick every game.{'\n'}Beat your friends.</Display>
            <Text style={[styles.tagline, { textAlign: 'left', fontSize: 18 }]}>NFL pick&apos;em pools that are easy to run and fun to play. Free for players.</Text>
            <View style={{ gap: S.md, marginTop: S.md }}>
              {[
                'Lines lock every Tuesday, no pushes if you want them',
                'Weekly, season and what-if standings, live on game day',
                'A commissioner centre for invites, rules and dues',
              ].map((t) => (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                  <View style={styles.dot} />
                  <Text style={styles.point}>{t}</Text>
                </View>
              ))}
            </View>
          </View>
          <View style={styles.deskForm}>
            <Text style={styles.formTitle}>{mode === 'up' ? 'Create your free account' : 'Welcome back'}</Text>
            {form}
          </View>
        </View>
      </Screen>
    );

  return (
    <Screen bg={BRAND.leather}>
      <View style={{ paddingTop: S.xxl * 1.5, paddingBottom: S.sm, gap: S.lg, alignItems: 'center' }}>
        <View accessibilityRole="image" accessibilityLabel="Laces Out">
          <Lockup size={44} />
        </View>
        <Display size={30} style={{ color: BRAND.lace, textAlign: 'center' }}>Pick every game.{'\n'}Beat your friends.</Display>
        <Text style={styles.tagline}>{mode === 'up' ? 'Create a free account to start or join a pool.' : 'Welcome back.'}</Text>
      </View>
      {form}
    </Screen>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} placeholderTextColor="rgba(255,255,255,0.45)" {...props} />
    </View>
  );
}

const styles = themed(() => ({
  sheet: { gap: S.md, marginTop: S.lg },
  sheetDesk: { marginTop: S.sm },
  desk: { flexDirection: 'row', alignItems: 'center', gap: 80, minHeight: 760, paddingVertical: 48 },
  deskHero: { flex: 1, gap: S.xl },
  deskForm: { width: 440, backgroundColor: 'rgba(0,0,0,0.16)', borderRadius: 24, padding: 36, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  formTitle: { fontFamily: F.bold, fontSize: 22, color: BRAND.lace },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: BRAND.lace },
  point: { fontFamily: F.medium, fontSize: 16, color: 'rgba(255,255,255,0.88)' },
  tagline: { fontSize: 15, fontFamily: F.body, color: 'rgba(255,255,255,0.78)', textAlign: 'center' },
  label: { fontSize: 13, fontFamily: F.semi, color: 'rgba(255,255,255,0.85)' },
  hint: { fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: -6 },
  input: { height: 50, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: R.md, paddingHorizontal: 14, fontSize: 16, color: BRAND.lace },
  switch: { textAlign: 'center', color: BRAND.lace, fontFamily: F.semi, paddingVertical: S.sm, textDecorationLine: 'underline' },
}));
