// I-325 (slice of I-309): no outbox registry that every intent edits. Each adapter is one file
// under api/outbox/ that owns its kinds (key and delivery) and its budget; the engine
// (api/ops/forge-outbox.ts) and the actor core (api/actors/index.ts) name no kind and no adapter,
// and the schema keeps no CHECK list of either. So two intents that each add a kind to an adapter
// touch no file in common with one that adds a kind to another, and neither writes a migration.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readdirSync, readFileSync } from 'node:fs';

const read = (f: string) => readFileSync(f, 'utf8');
const fixture = useLocal('outbox-per-adapter');
let sql: (q: string) => Promise<{ name: string; def: string }[]>;

beforeAll(async () => {
	sql = (q) => fixture.ctx.db.query(q);
}, 60_000);

const quoted = (s: string) => new RegExp(`['"\`]${s}['"\`]`);

test('every outbox kind is declared by exactly one adapter file', async () => {
	const { OUTBOX } = await import('../api/outbox');
	const { ADAPTERS, adapterOf } = await import('../api/actors');
	const files = readdirSync('api/outbox').filter((f) => f.endsWith('.ts'));
	const seen = new Map<string, string>();
	for (const [name, a] of Object.entries(OUTBOX)) {
		expect(Object.keys(a.kinds).length, name).toBeGreaterThan(0);
		for (const kind of Object.keys(a.kinds)) {
			expect(seen.get(kind), `${kind} in ${name}`).toBeUndefined();
			seen.set(kind, name);
			expect(adapterOf(kind as never)).toBe(name as never);
			// Its declaration is in its adapter's own file and in no other.
			const declaring = files.filter((f) =>
				new RegExp(`^\\s*${kind}: \\{`, 'm').test(read(`api/outbox/${f}`))
			);
			expect(declaring, kind).toHaveLength(1);
		}
		const derived: string[] = [...ADAPTERS[name as keyof typeof ADAPTERS]];
		expect(derived.sort()).toEqual(Object.keys(a.kinds).sort());
	}
	expect(Object.keys(ADAPTERS).sort()).toEqual(Object.keys(OUTBOX).sort());
});

test('the engine and the actor core name no kind and no adapter', async () => {
	const { OUTBOX } = await import('../api/outbox');
	const names = Object.entries(OUTBOX).flatMap(([a, d]) => [a, ...Object.keys(d.kinds)]);
	for (const f of ['api/ops/forge-outbox.ts', 'api/actors/index.ts']) {
		const src = read(f);
		for (const n of names) expect(src, `${f} names ${n}`).not.toMatch(quoted(n));
		expect(src, f).not.toMatch(/\bw\.kind === /);
	}
});

test('the schema keeps no CHECK list of outbox kinds or adapters', async () => {
	const checks = await sql(
		`SELECT conname AS name, pg_get_constraintdef(oid) AS def FROM pg_constraint
		 WHERE conrelid = 'forge_outbox'::regclass AND contype = 'c'`
	);
	for (const c of checks) expect(c.def, c.name).not.toMatch(/\b(kind|adapter)\b/);
	// Every migration after the drop names neither list again.
	const dir = 'db/migrations/env';
	const after = readdirSync(dir)
		.sort()
		.filter((f) => f > '20261210160000_outbox_no_kind_list.sql');
	for (const f of after)
		expect(read(`${dir}/${f}`), f).not.toMatch(/forge_outbox_(kind|adapter)_check/);
});
