// ladder family 5: invariants that must hold while the API serves. A broken one never
// fails the caller's request in production: it is written as one 'invariant' event through
// api/log.ts and counted, so a run on next can be read for any that broke. Under bun test it throws,
// so every test that runs an op also checks its invariants.
import { config } from './config';
import { log } from './log';

const broken = new Map<string, number>();

/** Says that cond holds; when it does not, logs and counts name (and throws in tests). */
export function invariant(cond: unknown, name: string, fields: Record<string, unknown> = {}) {
	if (cond) return;
	broken.set(name, (broken.get(name) ?? 0) + 1);
	log('error', 'invariant', { name, ...fields });
	if (config.strictInvariants) throw new Error(`invariant broken: ${name}`);
}

/** How many times each invariant broke since this process started, and the total. */
export function invariantStats() {
	const byName = Object.fromEntries(broken);
	return { total: [...broken.values()].reduce((a, b) => a + b, 0), byName };
}
