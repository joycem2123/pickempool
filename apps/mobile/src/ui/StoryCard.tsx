import { useState } from 'react';
import { Text, View } from 'react-native';

import type { LeagueStory } from '@/lib/model';
import { Card, Icon, Label, Row, Spacer, Tap } from '@/ui/kit';
import { C, F, S, themed } from '@/ui/theme';

/** The weekly or season-to-date story, shown under the winner on the standings page. */
export function StoryCard({ title, story, loading }: { title: string; story: LeagueStory | null | undefined; loading?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!story && !loading) return null;
  const paragraphs = story ? story.body.split(/\n\s*\n/).filter(Boolean) : [];
  return (
    <Card style={{ gap: S.sm }}>
      <Row gap={6}>
        <Icon name="news" size={14} color={C.accent} />
        <Label color={C.accent}>{title}</Label>
        <Spacer />
        {story?.source === 'claude' && <Text style={styles.credit}>Written by Claude</Text>}
      </Row>
      {!story ? (
        <View style={{ gap: 8 }} accessibilityLabel="Writing the story">
          <View style={[styles.bar, { width: '70%', height: 16 }]} />
          <View style={[styles.bar, { width: '100%' }]} />
          <View style={[styles.bar, { width: '92%' }]} />
          <View style={[styles.bar, { width: '60%' }]} />
        </View>
      ) : (
        <Tap onPress={() => setOpen((o) => !o)} accessibilityLabel={open ? 'Show less' : 'Read the full story'}>
          <View style={{ gap: S.xs }}>
            <Text style={styles.headline}>{story.headline}</Text>
            {open ? (
              paragraphs.map((p, i) => (
                <Text key={i} style={styles.body}>
                  {p}
                </Text>
              ))
            ) : (
              <Text style={styles.body} numberOfLines={3}>
                {paragraphs.join(' ')}
              </Text>
            )}
            <Text style={styles.more}>{open ? 'Show less' : 'Read more'}</Text>
          </View>
        </Tap>
      )}
    </Card>
  );
}

const styles = themed(() => ({
  headline: { fontFamily: F.bold, fontSize: 17, lineHeight: 22, color: C.text },
  body: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.sub },
  more: { fontFamily: F.bold, fontSize: 12, color: C.accent, marginTop: 2 },
  credit: { fontFamily: F.medium, fontSize: 11, color: C.dim },
  bar: { height: 11, borderRadius: 6, backgroundColor: C.line },
}));
