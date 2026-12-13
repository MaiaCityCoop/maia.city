import { sampleRuntime } from '../test/helpers/deploy-host';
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

test('automatic worker credentials cannot reach either deployment target', () => {
	const token = 'MAIA_CLOUD_WORKER_FIRE_TOKEN';
	expect(Object.values(SECRETS).some((s) => s.env.startsWith(token))).toBe(false);
	for (const source of [neon, deploy]) expect(source).not.toContain(token);
	for (const target of ['next', 'live'] as const)
		expect(Object.keys(sampleRuntime(target)).some((k) => k.startsWith(token))).toBe(false);
});

test('each API secret is bound by the trusted host or retained by the Live function', () => {
	const live = sampleRuntime('live'),
		next = sampleRuntime('next');
	for (const { env } of deployed) {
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
