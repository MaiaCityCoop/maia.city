// G-39 (I-27, I-65, I-332): the API surface is read from the code, surface() in scripts/golden.ts,
// and nothing mirrors it in the repository: no test/golden/surface to regenerate on every op change.
// What the mirror's review caught stays checked here, on the code itself: every op has one name of
// the form area.verb, is a query or a mutation, needs a capability that access declares, and takes
// an object input schema (so MCP can describe it); every route is a method and a path, once.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';

const NAME = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const ROUTE = /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD|ALL) \/\S*$/;

test('the API surface comes from the code, well formed, with no committed mirror', async () => {
	expect(existsSync('test/golden/surface')).toBe(false);
	const { surface } = await import('../../scripts/golden');
	const { declared } = await import('../../api/access');
	const s = await surface();
	const capabilities = declared();
	expect(s.ops.length).toBeGreaterThan(50);
	expect(new Set(s.ops.map((o) => o.name)).size).toBe(s.ops.length);
	const bad = s.ops
		.filter(
			(o) =>
				!NAME.test(o.name) ||
				!['query', 'mutation'].includes(o.kind) ||
				!(o.capability in capabilities) ||
				(o.input as { type?: unknown }).type !== 'object'
		)
		.map((o) => `${o.name} (${o.kind}, ${o.capability})`);
	expect(bad).toEqual([]);
	expect(s.routes.length).toBeGreaterThan(0);
	expect(new Set(s.routes).size).toBe(s.routes.length);
	expect(s.routes.filter((r) => !ROUTE.test(r))).toEqual([]);
}, 30_000);
