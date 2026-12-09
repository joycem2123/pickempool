import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { useDraft } from '@/store/draft';
import { Button, Icon } from '@/ui/kit';
import { C, F, R, S, themed } from '@/ui/theme';

/** "Submit your picks?" prompt shown when leaving the Picks screen with changes. */
export function LeaveGuard() {
  const { pending, complete, submit, discard, close } = useDraft();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!pending) return null;

  const go = () => {
    close();
    setError(null);
    pending();
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <Pressable style={styles.scrim} onPress={close} accessibilityLabel="Keep editing">
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.icon}>
            <Icon name="info" color={C.accent} size={22} />
          </View>
          <Text style={styles.title}>{complete ? 'Submit your picks?' : "Your picks aren't submitted"}</Text>
          <Text style={styles.body}>
            {complete
              ? "You've changed your picks. Submit them before you go, or they'll go back to what you last submitted."
              : 'Every game and the tiebreaker need a pick before you can submit. If you leave now, your changes are discarded.'}
          </Text>
          {error && <Text style={{ color: C.loss, fontFamily: F.medium }}>{error}</Text>}
          {complete && (
            <Button
              label={busy ? 'Submitting…' : 'Submit picks'}
              icon="check"
              disabled={busy}
              onPress={async () => {
                if (!submit) return;
                setBusy(true);
                setError(null);
                const ok = await submit().catch(() => false);
                setBusy(false);
                if (ok) go();
                else setError("Couldn't submit. Check your connection and try again.");
              }}
            />
          )}
          <Button
            label="Discard changes"
            kind="danger"
            disabled={busy}
            onPress={() => {
              discard?.();
              go();
            }}
          />
          <Button label="Keep editing" kind="ghost" disabled={busy} onPress={close} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themed(() => ({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: S.xl },
  sheet: { width: '100%', maxWidth: 400, backgroundColor: C.card, borderRadius: R.lg, padding: S.xl, gap: S.md },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.bold, fontSize: 20, color: C.text },
  body: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.sub },
}));
