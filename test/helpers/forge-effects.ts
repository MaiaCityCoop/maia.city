import { expect } from 'bun:test';
import type { SnapshotTarget } from '../../api/forge';
import type { recordingForge } from './fixtures';
import type { Local } from './local';

// A refused PR never reaches posted. Check attempts, actual dispatches and
// persisted effects independently, including sent rows and retired check runs.
export async function expectOnlyVerifiers(
	sql: Local['sql'],
	recorder: ReturnType<typeof recordingForge>,
	...expected: SnapshotTarget[]
) {
	expect('check' in recorder.forge).toBe(false);
	expect(recorder.attempted).toEqual([]);
	expect(recorder.posted).toEqual([]);
	expect(recorder.dispatched).toEqual(expected);
	expect(
		await sql(`select key,kind,body from forge_outbox
 where adapter='github' or kind='check' or body->>'kind'='check' order by seq`)
	).toEqual(
		expected.map(({ snapshot }) => ({
			key: `snapshot:${snapshot}`,
			kind: 'dispatch',
			body: { kind: 'dispatch', snapshot }
		}))
	);
}
