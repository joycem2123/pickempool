import { useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { useLeagues } from '@/lib/useLeague';
import { EntryForm, entryReady, type Entry } from '@/ui/EntryForm';
import { Button } from '@/ui/kit';
import { C, F, R, S, themed } from '@/ui/theme';

/**
 * Finishing joining is required: a member of the selected league without a league name or
 * autopick (joined by invite link, approved request, or before this existed) is asked first.
 */
export function EntryGate() {
  const { current } = useLeagues();
  const me = useLoad(() => api.me(), [], 'me');
  const needed = !!current && current.myRole !== 'follower' && (!current.myAutoPick || !current.myName);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!needed || !current) return null;
  const value = entry ?? { name: current.myName ?? me.data?.name ?? '', autoPick: current.myAutoPick };

  async function save() {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      await api.setEntry(current.id, value.name, value.autoPick!);
      setEntry(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal transparent animationType="fade" visible>
      <View style={styles.scrim}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={{ gap: S.md }}>
            <Text style={styles.title}>Finish joining {current.name}</Text>
            <Text style={styles.body}>Two quick things before you play.</Text>
            <EntryForm value={value} onChange={setEntry} />
            {error && <Text style={{ color: C.loss, fontFamily: F.medium }}>{error}</Text>}
            <Button label="Save and continue" onPress={save} disabled={busy || !entryReady(value)} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: S.lg },
  sheet: { width: '100%', maxWidth: 420, maxHeight: '90%', backgroundColor: C.card, borderRadius: R.lg, padding: S.lg },
  title: { fontFamily: F.bold, fontSize: 20, color: C.text },
  body: { fontFamily: F.medium, fontSize: 14, color: C.sub },
}));
