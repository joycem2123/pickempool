import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { api, useLoad } from '@/lib/api';
import { useApp } from '@/store/app';
import { Body, Button, H1, Screen } from '@/ui/kit';

/** Invite email link: pickpool.app/app/join/<token>. Signs up first if needed, then joins. */
export default function JoinByInvite() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const me = useLoad(() => api.me(), [], 'me');
  const setLeague = useApp((s) => s.setLeague);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!me.data || !token) return;
    api.joinLeague({ token }).then(
      (id) => {
        setLeague(id);
        router.replace('/picks');
      },
      (e: Error) => setError(e.message),
    );
  }, [me.data, token, setLeague]);

  if (me.loading) return <Screen><Body>Opening your invite…</Body></Screen>;
  // Not signed in yet: create an account, then the link is opened again.
  if (!me.data) return <Redirect href={{ pathname: '/sign-in', params: { next: `/join/${token}` } }} />;
  return (
    <Screen>
      <H1>{error ? "That invite didn't work" : 'Joining…'}</H1>
      {error && (
        <>
          <Body>{error}</Body>
          <Button label="Enter a code instead" onPress={() => router.replace('/join-league')} />
        </>
      )}
    </Screen>
  );
}
