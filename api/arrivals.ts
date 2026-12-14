// I-466: a person counts as seen in this environment only once a door let them in. api/identity.ts
// says who a token is and leaves here what is to be written about them; the door that allowed
// something (runOp, /mcp) has it written. So a refused request leaves nothing behind.
import type { User } from './identity';

type Arrival = { write: () => Promise<void>; done?: Promise<void> };
const arrivals = new WeakMap<User, Arrival>();

/** Leaves what is to be written about this principal, once something is allowed to them. */
export function onceAllowed(user: User, write: () => Promise<void>): User {
	arrivals.set(user, { write });
	return user;
}

/** Something was allowed: written once for the request, and every caller waits for that one write. */
export async function allowed(user: User): Promise<void> {
	const arrival = arrivals.get(user);
	if (!arrival) return;
	arrival.done ??= arrival.write();
	await arrival.done;
}
