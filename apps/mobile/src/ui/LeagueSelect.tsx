import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { League } from '@/lib/model';
import { Chip, Icon, Tap, tick, type IconName } from '@/ui/kit';
import { C, F, R, S, alpha, themed } from '@/ui/theme';

const roleLabel = (l: League) =>
  l.myRole === 'follower' ? 'Following' : l.myRole === 'member' ? 'Player' : l.myRole === 'co_commissioner' ? 'Co-commissioner' : 'Commissioner';

/** The current league as a dropdown: other leagues, plus Create league and Join with code. */
export function LeagueSelect({ list, current, onChange }: { list: League[]; current: League; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const go = (path: '/new-league' | '/join-league') => {
    setOpen(false);
    router.push(path);
  };
  return (
    <>
      <Tap
        haptic
        onPress={() => setOpen(true)}
        style={styles.button}
        accessibilityLabel={`League: ${current.name}. Choose a league.`}>
        <View style={styles.initial}>
          <Text style={styles.initialText}>{current.name.slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {current.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {current.rules.mode === 'ats' ? (current.rules.noPush ? 'ATS · no pushes' : 'Against the spread') : 'Straight-up'} · {current.memberCount} player{current.memberCount === 1 ? '' : 's'}
          </Text>
        </View>
        <Icon name="chevronDown" color={C.accent} size={18} />
      </Tap>

      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.title}>Your leagues</Text>
            <ScrollView style={{ maxHeight: 380 }}>
              {list.map((l) => {
                const on = l.id === current.id;
                return (
                  <Pressable
                    key={l.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setOpen(false);
                      if (!on) {
                        tick();
                        onChange(l.id);
                      }
                    }}
                    style={[styles.item, on && { backgroundColor: alpha(C.accent, 0.1) }]}>
                    <View style={[styles.initial, !on && { backgroundColor: C.cardHi }]}>
                      <Text style={[styles.initialText, !on && { color: C.sub }]}>{l.name.slice(0, 1).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {l.name}
                      </Text>
                      <Text style={styles.meta}>
                        {l.memberCount} player{l.memberCount === 1 ? '' : 's'} · {roleLabel(l)}
                      </Text>
                    </View>
                    {on ? <Icon name="check" color={C.accent} size={16} /> : l.myRole === 'follower' ? <Chip label="FOLLOWING" tone="info" /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.divider} />
            <Action icon="plus" label="Create a league" onPress={() => go('/new-league')} />
            <Action icon="link" label="Join with code" onPress={() => go('/join-league')} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.item}>
      <View style={[styles.initial, { backgroundColor: C.accentSoft }]}>
        <Icon name={icon} color={C.accent} size={18} />
      </View>
      <Text style={[styles.itemName, { color: C.accent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  button: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.lg, padding: S.md },
  initial: { width: 38, height: 38, borderRadius: 11, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  initialText: { fontFamily: F.displayHeavy, fontSize: 18, color: C.accentInk },
  name: { fontFamily: F.bold, fontSize: 16, color: C.text },
  meta: { fontFamily: F.medium, fontSize: 12, color: C.dim },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: S.xl },
  sheet: { width: '100%', maxWidth: 400, backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, gap: 4 },
  title: { fontFamily: F.bold, fontSize: 18, color: C.text, paddingHorizontal: S.sm, paddingBottom: S.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.sm, borderRadius: R.md },
  itemName: { fontFamily: F.semi, fontSize: 15, color: C.text },
  divider: { height: 1, backgroundColor: C.lineSoft, marginVertical: S.sm },
}));
