// Gates of people share one process. Every model is made once there, from the body that is shown
// at that moment, so a file could find what another one had left behind. Whoever names a body has
// to get models of its own, whatever ran before it, and whoever comes after has to find the shown
// one again. The files are the real ones: each passes alone, so what fails here is the mixing.
import { expect, test } from 'bun:test';
import { namesBody } from './folk/own';

const CITY = new URL('../../', import.meta.url).pathname;
/** Runs gates one after the other in one process, in this order; says what failed. */
function run(names: readonly string[], PEOPLE: string): { ran: string; failed: string[] } {
	const files = names.map((name) => `./munich/gates/${name}.test.ts`);
	const preload = './munich/gates/folk/shown.ts';
	const { stderr } = Bun.spawnSync({
		cmd: [
			...[process.execPath, '--no-env-file', 'test', '--preload', preload],
			...['--timeout', '100000', ...files]
		],
		cwd: CITY,
		env: { ...process.env, PEOPLE },
		stdout: 'ignore',
		stderr: 'pipe'
	});
	const said = stderr.toString();
	return {
		ran: /across (\d+) files?/.exec(said)?.[1] ?? said,
		failed: said.split('\n').filter((line) => /^\(fail\)|^error:|^# Unhandled/.test(line))
	};
}

test('a file says which body it asks about by what it imports, not by what it writes', () => {
	expect(namesBody("import './folk/measured';\nimport { test } from 'bun:test';")).toBe(true);
	expect(namesBody("import './folk/grown';")).toBe(true);
	expect(namesBody("// import './folk/grown';\nimport { made } from './folk/look';")).toBe(false);
});

for (const [body, order] of [
	['grown', ['made', 'heads', 'look']],
	['grown', ['look', 'clothes', 'heads', 'heads-measured', 'cloth']],
	['measured', ['heads', 'cloth', 'made', 'bodies', 'faces', 'look']]
] as const)
	test(`${order.join(', ')} pass in one process that shows ${body} people`, () => {
		const names = order.map((name) => `people-${name}`);
		expect(run(names, body)).toEqual({ ran: `${new Set(order).size}`, failed: [] });
	}, 100_000);

// Bun forgets how to run a macro as soon as a plugin may answer for a file, and the page asks one
// which stations have their light baked (page/files.ts). It broke every gate that builds the page.
test('a gate that builds the page still finds its files after the same preload', () => {
	expect(run(['stay'], 'grown')).toEqual({ ran: '1', failed: [] });
}, 100_000);
