import { afterEach, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';

const { forge } = recordingForge({
	openPulls: async () => (await import('../api/forge')).readOpenPulls('test/repo', 'stub')
});
const local = useLocal('forge-refresh', { forge });
afterEach(() => useNetwork(null));

function page(start: number, count: number, endCursor: string | null) {
	const nodes = Array.from({ length: count }, (_, i) => ({
		number: start + i,
		headRefOid: 'a'.repeat(40),
		mergeable: 'MERGEABLE',
		reviewDecision: null,
		isInMergeQueue: false,
		commits: { nodes: [] }
	}));
	const pageInfo = { hasNextPage: endCursor !== null, endCursor };
	return { data: { repository: { pullRequests: { nodes, pageInfo } } } };
}

test('PR refresh reads beyond 100, keeps the full set on errors, and prunes only on a complete response', async () => {
	const { refreshOpen } = await import('../api/ops/github-events');
	const cursors: (string | null)[] = [];
	let second: unknown = page(101, 1, null);
	useNetwork(async (url, init) => {
		expect(url.pathname).toBe('/graphql');
		const { variables, query } = JSON.parse(String(init.body));
		expect(query).toContain('after: $after');
		cursors.push(variables.after);
		if (cursors.length > 10) throw Error('pagination did not terminate');
		return Response.json(variables.after === null ? page(1, 100, 'next') : second);
	});
	const refresh = () => refreshOpen(local.ctx);
	const count = async () => (await local.sql('SELECT count(*)::int AS n FROM pr_facts'))[0].n;
	expect(await refresh()).toEqual({ open: 101, refreshed: 101 });
	expect(cursors).toEqual([null, 'next']);
	expect(await count()).toBe(101);
	for (const invalid of [
		{ ...page(101, 0, null), errors: [{ message: 'partial' }] },
		page(101, 0, 'next'),
		{}
	]) {
		second = invalid;
		expect(await refresh()).toEqual({ open: 0, refreshed: 0 });
		expect(await count()).toBe(101);
	}
	second = page(101, 0, null);
	expect(await refresh()).toEqual({ open: 100, refreshed: 100 });
	expect(await count()).toBe(100);
});
