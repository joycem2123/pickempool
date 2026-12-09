import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { useApp } from '@/store/app';
import { EntryForm, entryReady, type Entry } from '@/ui/EntryForm';
import { Body, Button, Screen } from '@/ui/kit';
import { C, F, R, themed } from '@/ui/theme';

export default function JoinLeague() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState((params.code ?? '').toUpperCase().slice(0, 6));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const me = useLoad(() => api.me(), [], 'me');
  const [entry, setEntry] = useState<Entry | null>(null);
  const value = entry ?? { name: me.data?.name ?? '', autoPick: null };
  const setLeague = useApp((s) => s.setLeague);

  async function join() {
    setError(null);
    setBusy(true);
    try {
      const id = await api.joinLeague({ code: code.trim() });
      await api.setEntry(id, value.name, value.autoPick!);
      setLeague(id);
      router.replace('/picks');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Body>Enter the 6-letter code from your commissioner, or open the invite link from your email.</Body>
      <TextInput
        accessibilityLabel="League code"
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
        placeholder="SUNPL7"
        autoCapitalize="characters"
        style={styles.code}
        placeholderTextColor={C.line}
      />
      <EntryForm value={value} onChange={setEntry} />
      {error && <Text style={{ color: C.loss }}>{error}</Text>}
      <Button label="Join league" onPress={join} disabled={busy || code.length !== 6 || !entryReady(value)} />
      <Body style={{ fontSize: 13 }}>Joining mid-season? You start from the current week.</Body>
    </Screen>
  );
}

const styles = themed(() => ({
  code: {
    height: 64,
    borderWidth: 2,
    borderColor: C.accent,
    borderRadius: R.md,
    textAlign: 'center',
    fontSize: 28,
    fontFamily: F.bold,
    letterSpacing: 8,
    backgroundColor: C.card,
    color: C.text,
  },
}));
