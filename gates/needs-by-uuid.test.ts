// G (I-348) intent.needs accepts every list its schema allows, however the needs are named.
// 2026-12-10: I-313's worker set six needs given by UUID and got 'internal': the trace record of
// intent.needs repeated each key as given (36 characters for a UUID), and six of them passed the
// trace's 280-character description; ten given as I-<n> went through. The needs were checked and
// written, then the derived record failed the op. Now:
//   - intent.needs names its needs by intent name (I-<n>) on its record, never the key as given;
//   - a trace record a server writes is cut to the trace's limits (title 200, description 280) in
//     the one place every record goes through, so a derived write never fails an op.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { User } from '../api/identity';

const admin: User = { id: 'u-needs', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
let run: (name: string, input: object) => Promise<any>;
useLocal('gate-needs-uuid');

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input) => ops.runOp(name, input, admin);
});

const idea = async (title: string) =>
	((await run('intent.create', { title })) as { id: string }).id;
const newest = async (id: string) =>
	((await run('intent.get', { intent: id })) as { trace: { title: string; description: string }[] })
		.trace[0];

test('twenty needs given by UUID, at level live, are set and named I-<n>', async () => {
	const owner = await idea('Needs twenty');
	const ids: string[] = [];
	for (let k = 0; k < 20; k++) ids.push(await idea(`Needed ${k}`));
	await run('intent.needs', {
		intent: owner,
		needs: ids.map((intent) => ({ intent, level: 'live' }))
	});
	const waits = (await run('intent.waits', {})) as Record<string, string>;
	expect(waits[owner].split(', ')).toHaveLength(20);
	const record = await newest(owner);
	expect(record.title.length).toBeLessThanOrEqual(200);
	expect(record.description.length).toBeLessThanOrEqual(280);
	expect(record.description).toMatch(/^Its needs: I-\d+ \(live\)/);
	for (const id of ids) expect(record.description).not.toContain(id);
});

test('six needs given by UUID go through, as six given by name do', async () => {
	const owner = await idea('Needs six');
	const ids: string[] = [];
	for (let k = 0; k < 6; k++) ids.push(await idea(`Six ${k}`));
	await run('intent.needs', { intent: owner, needs: ids.map((intent) => ({ intent })) });
	const record = await newest(owner);
	expect(record.description.match(/I-\d+ \(merged\)/g)).toHaveLength(6);
});
