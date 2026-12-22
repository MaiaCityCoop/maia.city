// G (I-149) Automations: every mail flow, drawn from the registry the mail module sends from.
// Decided with Samuel 2026-12-08: flows are code (api/mail/flows.ts: trigger, conditions, delay,
// template, stream, sample values) and the mail module sends only through them, so the admin
// Automations view can never drift from what runs. Every template is reached by a flow and
// renders with its flow's sample values; each flow shows its numbers from mail_message (I-148);
// only admins read it; the view is read-only and its own chunk; since I-154 it is an admins' app
// in src/lib/apps.ts; since I-263 the mail flows are in the Flows view. Since I-262 each flow is an
// actor and its numbers come from its instances' states; since I-317 it is drawn on the flow canvas
// like every actor, and its inspector shows the mail.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ada, useApp } from '../test/helpers/app';
import { FLOWS } from '../api/mail/flows';
import { templates } from '../api/mail/templates';

const { run, sql } = useApp('mail-flows');
const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, 'utf8');
const sam = { ...ada, id: 'u-sam', agent: false, client: undefined };
const tom = { ...sam, id: 'u-tom', role: 'traveler', liveRole: 'traveler' };

test('every template is reached by a flow and renders with its sample values', () => {
	const used: string[] = [...new Set(Object.values(FLOWS).map((f) => f.template))];
	expect(used.sort()).toEqual(Object.keys(templates).sort());
	for (const [name, f] of Object.entries(FLOWS)) {
		const r = (templates[f.template] as (v: unknown) => { subject: string; text: string })(
			f.sample
		);
		expect(r.subject.trim(), name).not.toBe('');
		expect(r.text.trim(), name).not.toBe('');
		expect(r.subject + r.text, name).not.toMatch(/undefined|null|\[object/);
		for (const v of Object.values(f.sample)) expect(r.subject + r.text, name).toContain(v);
		expect(f.trigger.trim(), name).not.toBe('');
		expect(f.delay, name).toBeGreaterThanOrEqual(0);
	}
	// The one sender reads the same registry: a flow name is all a caller gives.
	expect(read('api/mail/index.ts')).toMatch(/const flow = FLOWS\[flowName\]/);
});

test('mail.flows shows every flow with its mail and its numbers; only admins read it', async () => {
	await expect(run('mail.flows', {}, tom)).rejects.toMatchObject({ status: 403 });
	// I-262: a mail's state lives in its flow's actor (kind mail.<flow>, one instance per mail).
	const out = (flow: string, state: string, at: string) =>
		sql(
			`INSERT INTO actor (kind, key, state, created_at) VALUES ('mail.' || $1, gen_random_uuid()::text, $2, $3)`,
			[flow, state, at]
		);
	await out('invite', 'delivered', '2026-12-08T10:00:00Z');
	await out('invite', 'opened', '2026-12-08T11:00:00Z');
	await out('invite', 'bounced', '2026-12-08T12:00:00Z');
	await out('invite', 'failed', '2026-12-08T13:00:00Z');

	const { flows } = await run('mail.flows', {}, sam);
	expect(flows.map((f: { name: string }) => f.name)).toEqual(Object.keys(FLOWS));
	const invite = flows.find((f: { name: string }) => f.name === 'invite');
	expect(invite).toMatchObject({
		trigger: FLOWS.invite.trigger,
		conditions: [...FLOWS.invite.conditions],
		delay: 0,
		template: 'invite',
		stream: 'outbound',
		mail: templates.invite(FLOWS.invite.sample)
	});
	expect(invite.numbers).toEqual({
		total: 4,
		delivered: 2,
		opened: 1,
		bounced: 1,
		failed: 1,
		last_sent: '2026-12-08T13:00:00.000Z'
	});
	const quiet = flows.find((f: { name: string }) => f.name === 'level-2');
	expect(quiet.numbers).toMatchObject({ total: 0, last_sent: null });
});

test('the mail flows are drawn in the Flows view, the admins’, read-only, its own chunk', async () => {
	const page = read('src/routes/+page.svelte');
	// I-154: no tab bar; Flows is an admins' app in the registry, opened from its Dashboard tile.
	// I-263: the Flows view replaced Automations. I-317: a mail flow is an actor on its canvas.
	const { appsFor } = await import('../src/lib/apps');
	expect(appsFor('admin').find((a) => a.view === 'flows')?.title).toBe('Flows');
	expect(appsFor('traveler').map((a) => a.view)).not.toContain('flows');
	const traveler = page.slice(
		page.indexOf('{:else if me && !isAdmin}'),
		page.indexOf('{:else if me}')
	);
	expect(traveler).not.toMatch(/flows/i);
	expect(page).toMatch(/import\('#lib\/Flows\.svelte'\)/);
	expect(page).not.toMatch(/import \w+ from '#lib\/Flows\.svelte'/);
	const view = read('src/lib/Flows.svelte');
	const ops = [...view.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)].map((m) => m[1]);
	expect(ops).toContain('mail.flows');
	// I-317: each mail flow is an actor on the flow canvas; its inspector shows the mail.
	const inspector = read('src/lib/flow/Inspector.svelte');
	expect(view).toMatch(/mail=\{mailOf\(node\)\}/);
	expect(inspector).toContain('{mail.mail.subject}');
	expect(inspector).toContain('{mail.mail.text}');
	for (const v of [view, inspector])
		expect(v).not.toMatch(/<(input|textarea|select|form)\b|contenteditable|\{@html/);
});
