// The app on a local database for the gates: PGlite with every migration, ops run as an agent of
// Ada (an admin), and the tables in reach for setting up time.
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

type App = {
	provide: ReturnType<typeof useLocal>['provide'];
	run: (name: string, input?: object, user?: object) => Promise<any>;
	sql: (q: string, p?: unknown[]) => Promise<any[]>;
};

/** Starts a fresh local environment for this file (the one fixture, I-311) acting as Ada's agent. */
export function useApp(tag: string): App {
	const local = useLocal(`app-${tag}`, { as: ada });
	return {
		provide: local.provide,
		run: (name, input, user) => local.run(name, input, user as User),
		sql: local.sql
	};
}
