// G (I-98) Recall hit rate on the fixed set: the share of the set's queries whose expected memory
// is in recall's top 5 (test/brain/recall-set.json). Meaning comes from the recorded vectors of
// the brain's embedding model (test/brain/recall-vectors.json), replayed: no network. Without a
// recording it measures words alone. Every memory is indexed before the first query (recall
// itself catches up 8 a call). A ratchet: it may only rise.

import type { User } from '../../api/identity';
import { loadRecording, replay, score } from '../../test/brain/recall-set';
import { startTestLocal } from '../../test/helpers/local';

const agent: User = {
	id: 'u-set',
	name: 'Set',
	role: 'admin',
	liveRole: 'admin',
	agent: true,
	client: 'recall-set',
	session: 's-set'
};
// Use the same strict invariants as Bun tests. Only the score belongs on stdout.
const local = await startTestLocal('recall-set', {
	as: agent,
	env: { NODE_ENV: 'test' },
	log: () => {}
});
const recording = loadRecording();
const embedder = recording ? replay(recording) : null;
local.provide('embedder', embedder);
const { indexPending } = await import('../../api/ops/brain-recall');
const indexAll = async () => {
	const client = await local.ctx.db.pool.connect();
	const q = async (sql: string, p?: unknown[]) => (await client.query(sql, p)).rows;
	await client.query('BEGIN');
	while ((await indexPending(embedder, q as never, 64)) > 0);
	await client.query('COMMIT');
	client.release();
};
const { rate, misses } = await score((op, input) => local.run(op, input), indexAll);
for (const m of misses) console.error(`miss: ${m}`);
await local.stop();
console.log(Math.round(rate * 1000) / 1000);
process.exit(0);
