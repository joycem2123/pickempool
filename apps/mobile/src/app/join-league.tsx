import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';

import { api } from '@/lib/api';
import { useApp } from '@/store/app';
import { Body, Button, Screen } from '@/ui/kit';
import { C, R } from '@/ui/theme';

export default function JoinLeague() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const setLeague = useApp((s) => s.setLeague);

  async function join() {
    setError(null);
    try {
      const id = await api.joinLeague({ code: code.trim() });
      setLeague(id);
      router.replace('/picks');
    } catch (e) {
      setError((e as Error).message);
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
        placeholderTextColor={C.inputBorder}
      />
      {error && <Text style={{ color: C.redText }}>{error}</Text>}
      <Button label="Join league" onPress={join} disabled={code.length !== 6} />
      <Body style={{ fontSize: 13 }}>Joining mid-season? You start from the current week.</Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: {
    height: 64,
    borderWidth: 2,
    borderColor: C.green,
    borderRadius: R.md,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 8,
    backgroundColor: C.surface,
    color: C.ink,
  },
});
