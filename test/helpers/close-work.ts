// I-144: an intent moves past working only with nothing open. Tests that need a delivered intent
// as a fixture close its work first: every todo ticked, and a passing verdict for each gate it
// requires, recorded on a fixture PR ref so no main history, baseline or tree reuse sees it.
// Call after startLocal.
export async function closeWork(intent: string): Promise<void> {
	const { getAdapters } = await import('../../api/adapters');
	const { db } = getAdapters();
	await db.query(
		`UPDATE todo SET done = true WHERE id IN (SELECT to_id FROM ref WHERE from_id = $1 AND rel = 'todo')`,
		[intent]
	);
	await db.query(
		`INSERT INTO verdict (id, gate_id, def_hash, commit_sha, value, pass, judge, ref)
		 SELECT gen_random_uuid(), g.id, coalesce((select c.def_hash from gate_change c where c.intent_id=$1 and c.gate_id=g.id and c.applied_at is null),g.def_hash, ''), 'fixture', 1, true, 'fixture', 'refs/pull/0/merge'
		 FROM ref r JOIN gate g ON g.id = r.to_id WHERE r.from_id = $1 AND r.rel = 'requires'`,
		[intent]
	);
}
