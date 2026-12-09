import { useState } from 'react';
import { Text } from 'react-native';

import { api } from '@/lib/api';
import type { League } from '@/lib/model';
import { EntryForm, autoPickLabel, entryReady, type Entry } from '@/ui/EntryForm';
import { Button, Card, Label, Row, Spacer, Tap } from '@/ui/kit';
import { C, F, S, themed } from '@/ui/theme';

/** Your name in this league and your autopick, on the League tab. */
export function YourEntry({ league }: { league: League }) {
  const [edit, setEdit] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!edit?.autoPick) return;
    setBusy(true);
    setError(null);
    try {
      await api.setEntry(league.id, edit.name, edit.autoPick);
      setEdit(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ gap: S.md }}>
      <Row>
        <Label>Your entry</Label>
        <Spacer />
        {!edit && (
          <Tap onPress={() => setEdit({ name: league.myName ?? '', autoPick: league.myAutoPick })} accessibilityLabel="Edit your entry">
            <Text style={styles.link}>Edit</Text>
          </Tap>
        )}
      </Row>
      {edit ? (
        <>
          <EntryForm value={edit} onChange={setEdit} />
          {error && <Text style={{ color: C.loss, fontFamily: F.medium }}>{error}</Text>}
          <Button label="Save" onPress={save} disabled={busy || !entryReady(edit)} />
          <Button label="Cancel" kind="ghost" onPress={() => setEdit(null)} />
        </>
      ) : (
        <>
          <Row>
            <Text style={styles.key}>Name in this league</Text>
            <Spacer />
            <Text style={styles.value}>{league.myName ?? 'Not set'}</Text>
          </Row>
          <Row>
            <Text style={styles.key}>Autopick</Text>
            <Spacer />
            <Text style={styles.value}>{autoPickLabel(league.myAutoPick)}</Text>
          </Row>
        </>
      )}
    </Card>
  );
}

const styles = themed(() => ({
  link: { fontFamily: F.bold, fontSize: 13, color: C.accent },
  key: { fontFamily: F.medium, fontSize: 14, color: C.sub },
  value: { fontFamily: F.semi, fontSize: 14, color: C.text },
}));
