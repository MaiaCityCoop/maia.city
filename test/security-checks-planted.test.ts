// I-482: a security check nobody has seen fail proves nothing. Each security test that reads the
// repository's own files is run here unchanged, on a throwaway copy of this checkout: clean, it must
// pass; with one real fault planted, it must fail on that fault, by the test that names it. The
// other security checks already plant their faults themselves (the list on I-482's trace).
import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const TRACKED = spawnSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
	.stdout.split('\0')
	.filter((path) => path && existsSync(join(ROOT, path)));
type Edit = string | null | ((text: string) => string);
// The user's own git settings (an excludes file, hooks) must not decide what the copy holds.
const GIT_ENV = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

const git = (dir: string, ...args: string[]) => {
	const r = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
		cwd: dir,
		env: { ...process.env, ...GIT_ENV }
	});
	if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};

/** Runs a gate test of this checkout in a copy of it, with `edits` planted in the copy. */
function run(gate: string, edits: Record<string, Edit> = {}, only?: string) {
	const dir = mkdtempSync(join(tmpdir(), 'maia-planted-'));
	try {
		for (const path of TRACKED) {
			mkdirSync(dirname(join(dir, path)), { recursive: true });
			copyFileSync(join(ROOT, path), join(dir, path));
		}
		symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
		for (const [path, edit] of Object.entries(edits)) {
			const at = join(dir, path);
			if (edit === null) {
				if (!existsSync(at)) throw new Error(`nothing to remove at ${path}`);
				rmSync(at, { recursive: true });
				continue;
			}
			const before = existsSync(at) ? readFileSync(at, 'utf8') : '';
			const after = typeof edit === 'string' ? edit : edit(before);
			// A plant that changes nothing would make the check look sharper than it is.
			if (after === before) throw new Error(`the fault was not planted in ${path}`);
			mkdirSync(dirname(at), { recursive: true });
			writeFileSync(at, after);
		}
		// Scanners list what git tracks (gates/arch/lib.ts): the planted files are tracked too.
		git(dir, 'init', '-q');
		git(dir, 'add', '-A', '-f', '--', '.', ':!node_modules');
		// A planted run keeps what it caches (a database migrated with the plant) inside the copy.
		const tmp = Object.keys(edits).length ? join(dir, '.tmp') : process.env.TMPDIR;
		if (tmp) mkdirSync(tmp, { recursive: true });
		const args = ['--no-env-file', 'test', '--timeout', '60000', gate];
		const r = spawnSync(process.execPath, only ? [...args, '-t', only] : args, {
			cwd: dir,
			encoding: 'utf8',
			env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: tmp, ...GIT_ENV },
			timeout: 60_000
		});
		const out = `${r.stdout}${r.stderr}`;
		const failed = [...out.matchAll(/^\(fail\) (.+?)(?: \[[\d.]+m?s\])?$/gm)].map((m) => m[1]);
		const passed = Number(/^\s*(\d+) pass$/m.exec(out)?.[1] ?? 0);
		return { status: r.status, failed, passed, out };
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/** One gate: its clean copy passes, and every planted fault fails exactly the test named for it. */
function check(
	gate: string,
	faults: [what: string, edits: Record<string, Edit>, fails: string | string[]][],
	only?: string
) {
	describe(gate, () => {
		let clean = 0;
		test('passes on a clean copy', () => {
			const r = run(gate, {}, only);
			expect(r.failed, r.out).toEqual([]);
			expect(r.passed, r.out).toBeGreaterThan(0);
			expect(r.status, r.out).toBe(0);
			clean = r.passed;
		});
		test.each(faults)('catches %s', (_, edits, fails) => {
			const r = run(gate, edits, only);
			expect(r.failed, r.out).toEqual([fails].flat());
			// Every other test still ran and passed: a broken copy cannot stand in for the fault.
			expect(clean).toBeGreaterThan(0);
			expect(r.passed + r.failed.length, r.out).toBe(clean);
			expect(r.status).not.toBe(0);
		});
	});
}

const swap = (from: string, to: string) => (text: string) => text.replace(from, to);

// G-47: avenMAIA's chat is the admins' alone and reaches her only through maia.chat.
check('gates/maia-chat.test.ts', [
	[
		'a star handed to every person',
		{
			'src/routes/+page.svelte': swap(
				'onMaia={isAdmin ? () => (chatOpen = !chatOpen) : undefined}',
				'onMaia={() => (chatOpen = !chatOpen)}'
			)
		},
		'the star is in every pill, disabled unless the page hands it an onMaia; only admins get one'
	],
	[
		'the chat rendered for everyone',
		{ 'src/routes/+page.svelte': swap('{#if isAdmin && chatOpen}', '{#if chatOpen}') },
		'the chat renders only for admins'
	],
	[
		'the chat calling a model past the op',
		{
			'src/lib/MaiaChat.svelte': swap(
				'</script>',
				"\tconst ask = (q: string) => fetch('https://model.example', { body: q });\n</script>"
			)
		},
		'the chat reaches avenMAIA only through the maia.chat op'
	],
	[
		'the chat opening its own socket',
		{
			'src/lib/MaiaChat.svelte': swap(
				'</script>',
				"\tconst socket = () => new WebSocket('wss://model.example');\n</script>"
			)
		},
		'the chat reaches avenMAIA only through the maia.chat op'
	],
	[
		'a model chosen in the browser',
		{
			'src/lib/MaiaChat.svelte': swap(
				'</script>',
				"\tconst options = { model: 'any-model' };\n</script>"
			)
		},
		'the chat reaches avenMAIA only through the maia.chat op'
	],
	[
		'a star enabled without onMaia',
		{ 'src/lib/NavPill.svelte': swap('disabled={!onMaia}', '') },
		'the star is in every pill, disabled unless the page hands it an onMaia; only admins get one'
	]
]);

// G-382: a capability lives in its area's file, with the groups that hold it, and nowhere else.
check('gates/access-per-file.test.ts', [
	[
		// The shared golden matrix: it is also one file too many beside the per-capability ones.
		'a shared registry brought back',
		{ 'test/golden/access/matrix.json': '{}\n' },
		['the shared registries are gone', 'the golden matrix is one file per capability']
	],
	[
		'an area file the index does not load',
		{ 'api/access/capabilities/planted.json': '{ "planted.op": { "groups": ["admin"] } }\n' },
		'each capability is declared in its area file, with the groups that hold it'
	],
	[
		'a group in groups.json that grants everything',
		{
			'api/access/groups.json': (text) => {
				const json = JSON.parse(text);
				json.groups.traveler.grants = ['*'];
				return JSON.stringify(json, null, '\t');
			}
		},
		'groups.json and the index grant nothing: no capability is named there'
	],
	[
		'a capability granted in groups.json under another name',
		{
			'api/access/groups.json': (text) => {
				const json = JSON.parse(text);
				json.groups.traveler.may = ['members.set_role'];
				return JSON.stringify(json, null, '\t');
			}
		},
		'groups.json and the index grant nothing: no capability is named there'
	],
	[
		'a capability named in the index',
		{
			'api/access/capabilities/index.ts': (text) =>
				`${text}export const granted = ['members.set_role'];\n`
		},
		'groups.json and the index grant nothing: no capability is named there'
	],
	[
		'a capability with no golden file',
		{ 'test/golden/access/actor.get.json': null },
		'the golden matrix is one file per capability'
	]
]);

// G-283: a secret the API reads but neon.ts does not hand to the function never reaches live.
check(
	'gates/secrets-reach-live.test.ts',
	[
		[
			'a secret neon.ts leaves out',
			{
				'neon.ts': swap(
					'ZERNIO_WEBHOOK_SECRET: { value: process.env.ZERNIO_WEBHOOK_SECRET, required: false },',
					''
				)
			},
			'every api secret is handed to the function by neon.ts'
		]
	],
	'every api secret is handed to the function by neon.ts'
);

// G-116: a gate's version is found by its UUID, never by its content hash alone.
check(
	'gates/uuid-identity.test.ts',
	[
		[
			'a join on the content hash alone',
			{
				'api/ops/planted.ts':
					'export const Q = `SELECT g.id FROM gate g JOIN gate_def gd ON gd.def_hash = g.def_hash`;\n'
			},
			'no query finds a gate version by its content hash alone'
		],
		[
			'a lookup by the content hash alone',
			{
				'api/ops/planted.ts':
					'export const Q = `SELECT gd.rule FROM gate_def gd WHERE gd.def_hash = $1`;\n'
			},
			'no query finds a gate version by its content hash alone'
		]
	],
	'no query finds a gate version by its content hash alone'
);

// G-41: every table has a primary key, the board's live SQL reads no clock or chance, and only the
// account system's migrations create auth tables.
check('gates/arch/data-invariants.test.ts', [
	[
		'a table without a primary key',
		{
			'db/migrations/env/29991231235959_planted.sql': 'create table planted_no_key (note text);\n'
		},
		'every table has a primary key'
	],
	[
		'a live query that reads the clock',
		{
			'api/ops/boot.ts': swap(
				"'intent.live': BOARD_SQL,",
				"'intent.live': BOARD_SQL + ' ORDER BY now()',"
			)
		},
		'live queries are deterministic'
	],
	[
		'a live query the board does not open',
		{
			'api/ops/boot.ts': swap(
				"'intent.live': BOARD_SQL,",
				"'intent.live': BOARD_SQL,\n\t'intent.planted': BOARD_SQL,"
			)
		},
		'live queries are deterministic'
	],
	[
		'an auth table created by an environment migration',
		{
			'db/migrations/env/29991231235959_planted.sql':
				'create table if not exists "session" (id text primary key);\n'
		},
		'auth tables only in account-system migrations'
	],
	[
		'a user table created by an environment migration',
		{
			'db/migrations/env/29991231235959_planted.sql':
				'create table if not exists "user" (id text primary key);\n'
		},
		'auth tables only in account-system migrations'
	]
]);
