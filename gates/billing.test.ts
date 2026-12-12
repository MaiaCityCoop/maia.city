import { sampleRuntime } from '../test/helpers/deploy-host';
// I-133: products as code in each environment's Polar org; the webhook secret stays in that
// environment's database; citizenship. I-150: Polar on both, next the sandbox, live production.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { ada, useBrain } from '../test/helpers/brain';
import { claims } from '../test/helpers/fixtures';

const app = useBrain('billing');
const main = claims.main('a'.repeat(40), { runId: '1' });

/** A Polar that keeps what it is told, and counts the writes. */
function fake() {
	const state = { products: [] as any[], hooks: [] as any[], writes: 0 };
	const write = <T>(v: T) => (state.writes++, v);
	return {
		state,
		products: {
			list: async () => ({ items: state.products }),
			create: async (b: any) => {
				const p = { id: `prod-${state.products.length}`, is_archived: false, ...b };
				state.products.push(p);
				return write(p);
			},
			update: async (id: string, b: any) =>
				write(
					Object.assign(
						state.products.find((p) => p.id === id),
						b
					)
				)
		},
		webhooks: {
			listWebhookEndpoints: async () => ({ items: state.hooks }),
			createWebhookEndpoint: async (b: any) => {
				const h = { id: 'hook-1', enabled: true, secret: 'whsec_gate', ...b };
				state.hooks.push(h);
				return write(h);
			},
			updateWebhookEndpoint: async (_: string, b: any) => write(Object.assign(state.hooks[0], b))
		}
	};
}

test('a sync makes Polar match the products file; a second one changes nothing', async () => {
	const { runCiOp } = await import('../api/ops');
	const { setPolar } = await import('../api/billing/polar');
	const polar = fake();
	polar.state.products.push({
		id: 'old',
		name: 'Old',
		is_archived: false,
		metadata: { maia_key: 'gone' },
		prices: []
	});
	setPolar(polar as any);
	const sync = (runner?: string) => runCiOp('billing.sync', {}, { ...main, runner } as any);
	await expect(sync()).rejects.toThrow('forbidden');
	await expect(sync('ci')).rejects.toThrow('forbidden');
	const first = await sync('billing');
	expect(first).toEqual({ created: 1, updated: 0, archived: 1, webhook: 'created' });
	const made = polar.state.products[1];
	expect(made.metadata.maia_key).toBe('maia-citizen');
	expect(made.prices[0]).toMatchObject({ price_amount: 3000, tax_behavior: 'inclusive' });
	const writes = polar.state.writes;
	expect(await sync('billing')).toEqual({
		created: 0,
		updated: 0,
		archived: 0,
		webhook: 'unchanged'
	});
	expect(polar.state.writes).toBe(writes);
	const [hook] = await app.sql('SELECT url, secret FROM billing_webhook');
	expect([hook.url.endsWith('/webhooks/polar'), hook.secret]).toEqual([true, 'whsec_gate']);
	expect(JSON.stringify([first, await app.run('members.list')])).not.toContain('whsec_gate');
	setPolar(null);
	await expect(sync('billing')).rejects.toThrow('billing_unavailable');
});

test('a citizen is an active subscription, shown beside the role', async () => {
	await app.sql(`INSERT INTO member (user_id, name, live_role) VALUES
		('u-c', 'Cleo', 'traveler'), ('u-t', 'Tom', 'traveler')`);
	await app.sql(`INSERT INTO billing_citizen (user_id, status) VALUES
		('u-c', 'active'), ('u-t', 'canceled')`);
	const { members } = await app.run('members.list', {}, ada);
	const citizens = members.filter((m: any) => m.citizen).map((m: any) => m.id);
	expect(citizens).toEqual(['u-c']);
});

test('each environment gets its own key and org, and syncs itself once per deployed commit', async () => {
	for (const target of ['next', 'live'] as const) {
		const env = sampleRuntime(target);
		expect(env.POLAR_API_KEY).toBe(target + '-test-POLAR_API_KEY');
		expect(env.POLAR_SERVER).toBe(target === 'live' ? 'production' : 'sandbox');
	}
	// I-267: no workflow carries the sync: the billing actor's tick comes at once after a deploy.
	expect(existsSync('.github/workflows/billing-sync.yml')).toBe(false);
	const { billingActor } = await import('../api/ops/billing-actor');
	expect(billingActor.tick).toEqual({ every_s: 3600, deploy: true });
});
