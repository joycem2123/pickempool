import { teamInfo } from '@pickpool/engine';

import { useApp } from '@/store/app';
import { applyTeamTheme } from '@/ui/theme';

// The theme lives outside React: re-colour as soon as the favourite team is set or
// loaded from storage, before the root layout remounts the app with the new colours.
const apply = (team: string | null) => applyTeamTheme(team ? teamInfo(team) : null);
apply(useApp.getState().favoriteTeam);
useApp.subscribe((s, prev) => {
  if (s.favoriteTeam !== prev.favoriteTeam) apply(s.favoriteTeam);
});
