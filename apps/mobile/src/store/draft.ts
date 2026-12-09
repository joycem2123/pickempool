import { create } from 'zustand';

/**
 * Unsubmitted picks on the Picks screen. Other screens ask before leaving it
 * (tab presses, week changes) so changes are never lost silently.
 */
interface DraftState {
  dirty: boolean;
  /** Every open game is picked and the tiebreaker is filled in. */
  complete: boolean;
  submit: (() => Promise<boolean>) | null;
  discard: (() => void) | null;
  /** Where to go once the user answers the prompt. */
  pending: (() => void) | null;
  set: (s: Partial<Pick<DraftState, 'dirty' | 'complete' | 'submit' | 'discard'>>) => void;
  /** Run `proceed` now if nothing is unsaved, otherwise ask first. */
  request: (proceed: () => void) => void;
  close: () => void;
}

export const useDraft = create<DraftState>()((set, get) => ({
  dirty: false,
  complete: false,
  submit: null,
  discard: null,
  pending: null,
  set: (s) => set(s),
  request: (proceed) => (get().dirty ? set({ pending: proceed }) : proceed()),
  close: () => set({ pending: null }),
}));
