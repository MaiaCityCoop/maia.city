// I-160: the live stage waits for Neon, not for a stuck request. 2026-12-08: the live stage took
// 46-133 s (median 80). Up to the point Neon reports the deploy completed it took 17-37 s; after
// that, Neon kept the old function version answering for 10-115 s (measured on live, on next and
// on a throwaway branch with three probe styles; Neon documents up to about a minute). Polling
// cannot shorten that, so G-127 was retired for a 90 s gate (Samuel, 2026-12-08). What we control:
// the deploy's curl had no time limit and probed one request after another, so a request held by
// the draining old version delayed every later probe (5-25 s lost per deploy), and the runner's
// fetch of /health had no limit either. Now every probe has a 3 s limit, the deploy's probes run
// side by side every 2 s, and the runner reads /health through one helper.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** The run script of the deploy's Health check step, with the workflow expressions filled in. */
function healthScript(api: string, sha: string) {
	const action = read('.github/actions/deploy-env/action.yml');
	const from = action.indexOf('- name: Health check');
	const step = action.slice(from, action.indexOf('\n    - name:', from + 1));
	const run = step.slice(step.indexOf('run: |') + 'run: |'.length);
	return run
		.split('\n')
		.map((l) => l.replace(/^ {8}/, ''))
		.join('\n')
		.replaceAll('${{ steps.env.outputs.api }}', api)
		.replaceAll('${{ github.sha }}', sha);
}

test('a probe held by the old version does not hold back the next one', async () => {
	const NEW = 'b'.repeat(40);
	const started = Date.now();
	// The draining old version holds its first requests for 20 s; from the third second on the
	// new version answers.
	const server = Bun.serve({
		port: 0,
		idleTimeout: 60,
		async fetch() {
			if (Date.now() - started < 3_000) {
				await Bun.sleep(20_000);
				return Response.json({ commit: 'a'.repeat(40) });
			}
			return Response.json({ commit: NEW });
		}
	});
	try {
		const p = Bun.spawn(
			['bash', '-e', '-c', healthScript(`http://localhost:${server.port}`, NEW)],
			{
				stdout: 'pipe',
				stderr: 'pipe'
			}
		);
		const code = await p.exited;
		const out = await new Response(p.stdout).text();
		expect(code, await new Response(p.stderr).text()).toBe(0);
		expect(out).toContain(`serves ${NEW}`);
	} finally {
		server.stop(true);
	}
	// Sequential probes without a limit would have waited out the 20 s hold.
	expect(Date.now() - started).toBeLessThan(12_000);
}, 30_000);

test('every deploy probe has a time limit and runs in the background, 2 s apart', () => {
	const script = healthScript('API', 'SHA');
	expect(script).toMatch(/curl [^\n]*-m 3/);
	expect(script).toMatch(/\) &\n/);
	expect(script).toMatch(/sleep 2\b/);
	// The log names the real elapsed seconds, not a loop counter.
	expect(script).toContain('${SECONDS}');
});

test('the runner reads /health through one helper with a 3 s limit', () => {
	const runner = read('scripts/gate-runner.ts');
	const helper = runner.slice(runner.indexOf('const servedCommit'));
	expect(helper.slice(0, helper.indexOf('\n\n'))).toMatch(/AbortSignal\.timeout\(3_000\)/);
	expect(runner.match(/fetch\(`\$\{ENV_API\[/g)?.length).toBe(1);
	const wait = runner.slice(runner.indexOf('async function waitServed'));
	expect(wait.slice(0, wait.indexOf('\n}\n'))).toMatch(/servedCommit\(branch\)/);
	const observer = read('delivery/observe.ts');
	expect(observer).toContain(
		"AbortSignal.timeout(url.endsWith('/health?ready=1') ? 3_000 : 15_000)"
	);
	expect(observer).toContain("cache: 'no-store'");
	expect(observer).toContain("redirect: 'error'");
	expect(observer.indexOf('await verifyDeployment(')).toBeGreaterThan(0);
	expect(observer.indexOf('await verifyDeployment(')).toBeLessThan(
		observer.indexOf('await oidcToken(')
	);
});
