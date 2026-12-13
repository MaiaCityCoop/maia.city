// I-97: a local brain for the brain gates. Boots PGlite with every migration, runs ops as two
// different agents of the one shared brain, and reaches the tables for setting up time.
import type { User } from '../../api/identity';
import { useLocal } from './local';

export const ada = {
	id: 'u-ada',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: true,
	client: 'Claude Code',
	session: 's-ada'
} satisfies User;
export const bob = { ...ada, id: 'u-bob', name: 'Bob', client: 'Codex', session: 's-bob' };

export type Brain = {
	provide: ReturnType<typeof useLocal>['provide'];
	run: (name: string, input?: object, user?: object) => Promise<any>;
	sql: (q: string, p?: unknown[]) => Promise<any[]>;
};

/** Starts a fresh local environment for this file (the one fixture, I-311) acting as Ada's agent. */
export function useBrain(tag: string): Brain {
	const local = useLocal(`brain-${tag}`, { as: ada });
	return {
		provide: local.provide,
		run: (name, input, user) => local.run(name, input, user as User),
		sql: local.sql
	};
}

/** Today and the n days before it, as YYYY-MM-DD, oldest first. */
export const days = (n: number, end = new Date()) =>
	Array.from({ length: n + 1 }, (_, i) =>
		new Date(end.getTime() - (n - i) * 86_400_000).toISOString().slice(0, 10)
	);
