import type { Database } from '../adapters';
import type { User } from '../identity';
import { ensureMemberIdentity } from './identities';

/** Notes that a person used this environment; their first time makes them an identity too (I-189). */
export async function seen(db: Database, p: Pick<User, 'id' | 'name' | 'liveRole' | 'email'>) {
	const [row] = await db.query<{ inserted: boolean }>(
		`INSERT INTO member (user_id, name, live_role, email) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (user_id) DO UPDATE SET name = excluded.name, live_role = excluded.live_role,
		   email = COALESCE(excluded.email, member.email), last_seen = now()
		 RETURNING (xmax = 0) AS inserted`,
		[p.id, p.name, p.liveRole, p.email]
	);
	if (row?.inserted) await ensureMemberIdentity(db, p);
}
