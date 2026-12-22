// The one level state machine. Levels are derived from what is true, never stored:
//   level 1 traveler: signed in with a passkey;
//   level 2 verified: the account carries a verified email;
//   level 3 invited:  an invite younger than 24 h (only with a verified email);
//           citizen:  a running subscription (billing_citizen), paid through that invite;
//           villager: a citizen who joined a village.
export type Stage = 'traveler' | 'verified' | 'invited' | 'citizen' | 'villager';
export type Next = 'email' | 'invite' | 'pay' | 'village' | null;
export type LevelInput = {
	emailVerified: boolean;
	invite: { expires_at: string } | null;
	citizen: boolean;
	village: string | null;
};

/** Whether an invite still holds at `now`. */
export const inviteValid = (invite: LevelInput['invite'], now: Date) =>
	!!invite && new Date(invite.expires_at).getTime() > now.getTime();

export function levelOf(s: LevelInput, now: Date): { level: 1 | 2 | 3; stage: Stage; next: Next } {
	if (!s.emailVerified && !s.citizen) return { level: 1, stage: 'traveler', next: 'email' };
	if (s.citizen && s.village) return { level: 3, stage: 'villager', next: null };
	if (s.citizen) return { level: 3, stage: 'citizen', next: 'village' };
	if (inviteValid(s.invite, now)) return { level: 3, stage: 'invited', next: 'pay' };
	return { level: 2, stage: 'verified', next: 'invite' };
}
