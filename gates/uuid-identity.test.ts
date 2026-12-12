// G (I-86) Gates, intents and skills are referenced by UUID only, never by identical content.
// 2026-12-07, found building I-73: gate_def was keyed by def_hash alone, so a second gate with a
// definition identical to the first reused the first gate's row and the judge left it active
// with no def_hash. Now every reference between gates, intents and skills is a UUID: a gate's
// version is (gate_id, def_hash), a gate's Skill is skill_id, and two identical definitions
// stay two gates, both active. Content hashes stay, but only to find duplicates (G dry-dupes).
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { b64, claims, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const { run, ci, sql } = useLocal('gate-uuid');

let pr = 500;
/** Gates take effect the way every gate change does (I-14): proposed on an intent, applied at its merge. */
async function landed(defs: object[]) {
	const n = ++pr;
	const i = await run('intent.create', { title: `carrier ${n}`, state: 'working' });
	await run('intent.update', { intent: i.id, pr_number: n });
	const ids: string[] = [];
	for (const d of defs) ids.push((await run('gate.define', { ...d, intent: i.id })).id);
	await ci(
		'gate.apply',
		{ pr: n },
		claims.main(n.toString(16).padStart(40, '0'), { runId: `m${n}` })
	);
	return ids;
}
const same = (title: string) =>
	gateDef('gates/same.test.ts', {
		title,
		scope: 'referenced',
		source: { base64: b64('// the very same test') }
	});

test('two gates with identical definitions stay two gates, both active with their own version', async () => {
	const [a, b] = await landed([same('first'), same('second')]);
	expect(a).not.toBe(b);
	const rows = await sql(
		`SELECT g.id, g.state, g.def_hash, d.gate_id AS def_gate FROM gate g
		 LEFT JOIN gate_def d ON d.gate_id = g.id AND d.def_hash = g.def_hash WHERE g.id = ANY($1::uuid[])`,
		[[a, b]]
	);
	expect(rows.length).toBe(2);
	for (const r of rows) {
		expect(r.state).toBe('active');
		expect(r.def_hash).toMatch(/^[0-9a-f]{64}$/);
		expect(r.def_gate).toBe(r.id);
	}
	const [ga, gb] = [await run('gate.get', { id: a }), await run('gate.get', { id: b })];
	expect(ga.defs.map((d: { gate_id: string }) => d.gate_id)).toEqual([a]);
	expect(gb.defs.map((d: { gate_id: string }) => d.gate_id)).toEqual([b]);
});

test("a gate's version is keyed by its UUID; its Skill is a UUID too", async () => {
	const pk = await sql(
		`SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
		 WHERE i.indrelid = 'gate_def'::regclass AND i.indisprimary ORDER BY a.attname`
	);
	expect(pk.map((r) => r.attname)).toEqual(['def_hash', 'gate_id']);
	const cols = await sql(
		`SELECT column_name, data_type FROM information_schema.columns
		 WHERE table_name = 'gate' AND column_name IN ('skill', 'skill_id')`
	);
	expect(cols).toEqual([{ column_name: 'skill_id', data_type: 'uuid' }]);
	const skills = await sql('SELECT id, name FROM skill ORDER BY position');
	expect(skills.map((s) => s.name)).toEqual([
		'Security',
		'Delivery',
		'Coding',
		'Intent',
		'Interface',
		'avenMAIA',
		'Brain',
		'Stories',
		'Billing'
	]);
	const fk = await sql(
		`SELECT ccu.table_name FROM information_schema.table_constraints tc
		 JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
		 JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name
		 WHERE tc.table_name = 'gate' AND tc.constraint_type = 'FOREIGN KEY' AND kcu.column_name = 'skill_id'`
	);
	expect(fk.map((r) => r.table_name)).toEqual(['skill']);
});

test('the Skill ops still speak names, stored as the Skill UUID', async () => {
	const [g] = await landed([same('skilled')]);
	await run('gate.skill', { gate: g, skill: 'Coding' });
	const [row] = await sql(
		'SELECT s.name FROM gate g JOIN skill s ON s.id = g.skill_id WHERE g.id = $1',
		[g]
	);
	expect(row.name).toBe('Coding');
	const lib = (await run('gate.library')) as { id: string; skill: string }[];
	expect(lib.find((x) => x.id === g)?.skill).toBe('Coding');
});

/** Every SQL join to a gate's version names the gate's UUID, not only the content hash. */
test('no query finds a gate version by its content hash alone', () => {
	const files = (dir: string): string[] =>
		readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
			e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []
		);
	const bad: string[] = [];
	for (const f of files('api')) {
		const src = readFileSync(f, 'utf8');
		for (const m of src.matchAll(
			/gate_def\s+(\w+\s+)?(ON|WHERE)\s+([^`]*?)(?=\bJOIN\b|\bWHERE\b|`|\bORDER\b|$)/gs
		)) {
			if (/def_hash/.test(m[3]) && !/gate_id/.test(m[3])) bad.push(`${f}: ${m[0].slice(0, 80)}`);
		}
	}
	expect(bad).toEqual([]);
});
