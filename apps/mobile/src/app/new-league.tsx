import { DEFAULT_RULES, type LeagueRules } from '@pickpool/engine';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { useApp } from '@/store/app';
import { DuesField } from '@/ui/DuesField';
import { EntryForm, entryReady, type Entry } from '@/ui/EntryForm';
import { Body, Button, Label, Screen } from '@/ui/kit';
import { RulesForm } from '@/ui/RulesForm';
import { C, F, R, S, themed } from '@/ui/theme';

export default function CreateLeague() {
  const [name, setName] = useState('');
  const [rules, setRules] = useState<LeagueRules>({ ...DEFAULT_RULES });
  const [dues, setDues] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setLeague = useApp((s) => s.setLeague);
  const me = useLoad(() => api.me(), [], 'me');
  const [entry, setEntry] = useState<Entry | null>(null);
  const mine = entry ?? { name: me.data?.name ?? '', autoPick: null };

  async function create() {
    setBusy(true);
    try {
      const l = await api.createLeague({ name: name.trim(), rules, duesAmountCents: dues });
      await api.setEntry(l.id, mine.name, mine.autoPick!);
      setLeague(l.id);
      router.replace('/commissioner');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>League name</Text>
        <TextInput accessibilityLabel="League name" value={name} onChangeText={setName} placeholder="Office Sunday Pool" style={styles.input} placeholderTextColor={C.sub} />
      </View>
      <RulesForm rules={rules} onChange={setRules} />
      <DuesField value={dues} onChange={setDues} />
      <Label>You, as a player</Label>
      <EntryForm value={mine} onChange={setEntry} />
      <Body style={{ fontSize: 13 }}>You can change these later in the commissioner centre. Changes apply from the next week.</Body>
      {error && <Text style={{ color: C.loss }}>{error}</Text>}
      <Button label="Create league & invite friends" onPress={create} disabled={busy || !name.trim() || !entryReady(mine)} />
    </Screen>
  );
}

const styles = themed(() => ({
  label: { fontSize: 13, fontFamily: F.semi, color: C.text },
  input: { height: 48, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 14, fontSize: 16, backgroundColor: C.card, color: C.text, marginTop: S.xs },
}));
