import { rehearsal, sampleRuntime } from '../test/helpers/deploy-host';
import { deploymentRuntime } from '../delivery/target';
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { SECRETS, type Secret } from '../api/services/registry';

const neon = readFileSync('neon.ts', 'utf8');
const deploy = readFileSync('delivery/deploy-host.ts', 'utf8');
const deployed = (Object.values(SECRETS) as Secret[]).filter(
	(s) => s.owners.some((o) => o.startsWith('api/')) && s.deploy === undefined
);

test('every api secret is handed to the function by neon.ts', () => {
	expect(deployed.length).toBeGreaterThan(0);
	const missing = deployed
		.map((s) => s.env)
		.filter((env) => !new RegExp(`\\b${env}: \\{\\s*value: process\\.env\\.${env}\\b`).test(neon));
	expect(missing).toEqual([]);
});

// I-459: with them live starts a cloud worker on a person's decision. They are optional.
const WORKER = ['', '_2', '_3'].map((n) => 'MAIA_CLOUD_WORKER_FIRE_TOKEN' + n);

test('the cloud worker tokens reach Live only, and a missing one holds back no delivery', () => {
	expect(deployed.map((s) => s.env).filter((e) => e.startsWith(WORKER[0]!))).toEqual(WORKER);
	expect(deploy).not.toContain(WORKER[0]);
	const given = (target: 'next' | 'live', names: string[]) => {
		const { settings } = rehearsal('.', target, '', '', '', new Uint8Array()).host;
		const all = names.flatMap((n) =>
			['', 'MAIA_LIVE_', 'MAIA_NEXT_'].map((at) => [at + n, `${at}${n}-value`])
		);
		const runtime = deploymentRuntime({ ...settings, ...Object.fromEntries(all) }, target);
		return Object.fromEntries(Object.entries(runtime).filter(([k]) => WORKER.includes(k)));
	};
	expect(given('next', WORKER)).toEqual({});
	expect(given('live', WORKER)).toEqual(
		Object.fromEntries(WORKER.map((n) => [n, `MAIA_LIVE_${n}-value`]))
	);
	expect(given('live', [WORKER[1]!])).toEqual({ [WORKER[1]!]: `MAIA_LIVE_${WORKER[1]}-value` });
	expect(given('live', [])).toEqual({});
	for (const name of WORKER)
		expect(neon).toMatch(
			new RegExp(`\\b${name}: \\{\\s*value: process\\.env\\.${name},\\s*required: false\\s*\\}`)
		);
});

test('each API secret is bound by the trusted host or retained by the Live function', () => {
	const live = sampleRuntime('live'),
		next = sampleRuntime('next');
	for (const { env } of deployed.filter((s) => !WORKER.includes(s.env))) {
		if (env.startsWith('MAIA_BOT_') || env === 'REDPILL_API_KEY') {
			expect(deploy).toContain("key.startsWith('MAIA_BOT_')");
			expect(deploy).toContain("onUndefined:'skip'");
			expect(live[env]).toBeUndefined();
		} else expect(live[env]).toBe('live-test-' + env);
		if (!['POSTMARK_SERVER_TOKEN', 'POLAR_API_KEY'].includes(env))
			expect(next[env]).toBeUndefined();
	}
});
test("the webhook secret is among them: I-220's 401 cannot come back", () => {
	expect(deployed.map((s) => s.env)).toContain('MAIA_GITHUB_WEBHOOK_SECRET');
});

test('Redpill remains on Live and is never bound by a workflow or deployment host', () => {
	expect(deployed.map((s) => s.env)).toContain('REDPILL_API_KEY');
	expect(deploy).toContain("if(app.length!==2||!('REDPILL_API_KEY' in env))throw");
	expect(deploy).toContain(
		"for(const key of [...app,'REDPILL_API_KEY'])env[key]={value:undefined,required:false,onUndefined:'skip'}"
	);
	expect(deploy.match(/REDPILL_API_KEY/g)).toHaveLength(2);
	for (const path of readdirSync('.github/workflows').filter((name) => /\.ya?ml$/.test(name)))
		expect(readFileSync('.github/workflows/' + path, 'utf8'), path).not.toContain(
			'REDPILL_API_KEY'
		);
});
