// I-306: gate results cannot be forged. Main needs no human review and live auto-merges, so the
// gates are the only control, and the code they judge must not reach what judges it. On CI
// (MAIA_GATE_SANDBOX=1, set by gate-runner.yml on every step that runs the commit under test) every
// run of that code goes through this one sandbox:
//   - another user, one per parallel lane, with its own group: it cannot read the runner's
//     environment (the OIDC request token), nor write the results, the plan or main's runner;
//   - a network namespace with only loopback: no token could be used, nothing can leave;
//   - its own view of the checkout: the runner's checkout, mapped to the lane's user and laid under
//     a copy-on-write layer thrown away after the run. The gate may write anywhere in it (caches,
//     builds), but never the checkout itself, the locked gate sources or another gate's run;
//   - a clean environment, a home and a temp dir of its own; whatever it leaves running is killed.
// Installs of the commit under test never run scripts (INSTALL); the one generated tree the
// workspace needs (svelte-kit sync) is made inside the sandbox.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** The one install of the commit under test: its lockfile, never its scripts. */
export const INSTALL = ['bun', 'install', '--frozen-lockfile', '--ignore-scripts'];

/** Installs the commit under test in `ws` as the runner, which is safe only because no script runs. */
export function install(ws: string) {
	const r = spawnSync(INSTALL[0], INSTALL.slice(1), {
		cwd: ws,
		stdio: 'inherit',
		env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '/tmp' }
	});
	return r.status === 0;
}

const on = process.env.MAIA_GATE_SANDBOX === '1';
/** On CI the runner measures only in the sandbox; locally (gates:changed) it runs in place. */
export const sandboxOn = () => on;

/**
 * Sets the sandbox up and proves it holds, before any code of the commit runs (nothing of the
 * commit takes part in either). I-380: it fails closed. A runner that asked for the sandbox and
 * cannot have it throws: no gate runs, and the job fails, never measuring as the runner's own user
 * with network. A broken image turns every run red until a person repairs the runner.
 */
export function enterSandbox(ws: string, results: string) {
	if (!on) return false;
	try {
		prepareSandbox();
		checkSandbox(ws, results);
	} catch (e) {
		throw new Error(
			`I-380 the gate sandbox is unavailable on this runner, so nothing is measured: ${e instanceof Error ? e.message : e}`
		);
	}
	return true;
}

/** Where the sandbox finds bun and the system's tools: never the runner's home. */
export const SANDBOX_PATH = '/usr/local/bin:/usr/bin:/bin';

export type Ids = { uid: number; gid: number };
/**
 * The private view of the checkout: `scratch` holds the mapped lower, the upper, overlay's work and
 * the merged view; `hide` (the runner's home, when the checkout is in it) is replaced by an empty
 * tmpfs that holds only the view, so nothing else of the runner's is even in reach.
 */
export type View = { ws: string; scratch: string; runner: Ids; hide: string };

/** The sandbox user of a lane (0-based). */
export const laneUser = (lane: number) => `maia-gate-${lane + 1}`;

/** Mounts the view ($1 checkout, $2 scratch, $3:$4 runner, $5:$6 lane, $7 hide), then enters it. */
const VIEW = [
	'mount --bind -o "X-mount.idmap=u:$3:$5:1 g:$4:$6:1" "$1" "$2/lower"',
	'mount -t overlay overlay -o "lowerdir=$2/lower,upperdir=$2/upper,workdir=$2/work" "$2/merged"',
	'{ [ -z "$7" ] || mount -t tmpfs -o mode=0755 tmpfs "$7"; }',
	'mkdir -p "$1"',
	'mount --bind "$2/merged" "$1"',
	'cd "$1"'
].join(' && ');

/**
 * The command that runs `cmd` as `lane` with only `env`, without network (unless `network`), in its
 * own view of the checkout (`view`). `wrap` goes around the part that drops to the user (strace,
 * I-239), so it runs as root and the user cannot touch what it records.
 */
export function sandboxCommand(
	cmd: string[],
	o: {
		lane: Ids;
		env: Record<string, string>;
		wrap?: (c: string[]) => string[];
		view?: View;
		/** Only for a server the runner must reach on localhost (blame's smoke): no own netns. */
		network?: boolean;
	}
) {
	const inner = [
		'setpriv',
		`--reuid=${o.lane.uid}`,
		`--regid=${o.lane.gid}`,
		'--clear-groups',
		'--',
		'env',
		'-i',
		...Object.entries(o.env).map(([k, v]) => `${k}=${v}`),
		...cmd
	];
	const steps = [...(o.network ? [] : ['ip link set lo up']), ...(o.view ? [VIEW] : [])];
	const args = o.view
		? [
				o.view.ws,
				o.view.scratch,
				String(o.view.runner.uid),
				String(o.view.runner.gid),
				String(o.lane.uid),
				String(o.lane.gid),
				o.view.hide
			]
		: [];
	return [
		'sudo',
		'-n',
		'unshare',
		...(o.network ? [] : ['--net']),
		'--mount',
		'--',
		'sh',
		'-c',
		`${[...steps, ...(args.length ? [`shift ${args.length}`] : []), 'exec "$@"'].join(' && ')}`,
		'sandbox',
		...args,
		...(o.wrap ? o.wrap(inner) : inner)
	];
}

const sudo = (args: string[]) =>
	spawnSync('sudo', ['-n', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
const must = (args: string[]) => {
	const r = sudo(args);
	if (r.status !== 0) throw new Error(`sandbox: sudo ${args.join(' ')}: ${r.stderr}`);
};

/** The runner's own ids. */
export const runnerIds = (): Ids => ({
	uid: process.getuid?.() ?? 0,
	gid: process.getgid?.() ?? 0
});

/** Hands paths to `ids` (a lane's user for a run, or back to the runner). */
export function own(paths: string[], ids: Ids) {
	if (paths.length) must(['chown', '-R', `${ids.uid}:${ids.gid}`, ...paths]);
}

/** Ends everything the lane's user still runs. */
export function killLane(lane: Ids) {
	sudo(['pkill', '-KILL', '-U', String(lane.uid)]);
}

const lanes = new Map<number, Ids>();

/** A lane's user and its own group (never a system group such as docker), made when first asked. */
export function laneIds(lane: number): Ids {
	const known = lanes.get(lane);
	if (known) return known;
	const name = laneUser(lane);
	if (spawnSync('id', ['-u', name]).status !== 0)
		must([
			'useradd',
			'--system',
			'--user-group',
			'--no-create-home',
			'-s',
			'/usr/sbin/nologin',
			name
		]);
	const id = (flag: string) => Number(execFileSync('id', [flag, name]).toString().trim());
	const ids = { uid: id('-u'), gid: id('-g') };
	if (execFileSync('id', ['-gn', name]).toString().trim() !== name)
		throw new Error(`sandbox: ${name}'s group is not its own`);
	lanes.set(lane, ids);
	return ids;
}

/**
 * One run's sandbox: a home (also its temp dir) and, with `ws`, its private view of the checkout.
 * `done` ends what the run left running and removes both.
 */
export function laneRun(lane: Ids, ws?: string) {
	const home = mkdtempSync(join(tmpdir(), 'maia-home-'));
	own([home], lane);
	let view: View | undefined;
	if (ws) {
		const scratch = mkdtempSync(join(tmpdir(), 'maia-view-'));
		for (const d of ['lower', 'upper', 'work', 'merged']) mkdirSync(join(scratch, d));
		own([join(scratch, 'upper')], lane);
		const home = resolve(process.env.HOME ?? '/');
		const inHome = (p: string) => home !== '/' && p.startsWith(`${home}/`);
		view = {
			ws: resolve(ws),
			scratch,
			runner: runnerIds(),
			hide: inHome(resolve(ws)) && !inHome(scratch) ? home : ''
		};
	}
	const env = sandboxEnv(home);
	return {
		env,
		view,
		done() {
			killLane(lane);
			sudo(['rm', '-rf', home, ...(view ? [view.scratch] : [])]);
		}
	};
}

/** Once per job: bun where the sandbox finds it, outside the runner's home. */
export function prepareSandbox() {
	const bun = process.execPath;
	const placed = '/usr/local/bin/bun';
	// A copy, not a link: a link into the runner's home would lead nowhere in the sandbox.
	const ok = existsSync(placed) && lstatSync(placed).isFile();
	if (!ok || statSync(placed).size !== statSync(bun).size) {
		must(['install', '-m', '0755', bun, placed]);
		must(['ln', '-sf', placed, '/usr/local/bin/bunx']);
	}
}

const tools: string[] = [];
/** A tool's bin dir (outside the runner's home: the Lean toolchain, I-209) the sandbox may run. */
export function sandboxPath(dir: string) {
	if (!tools.includes(dir)) tools.push(dir);
}

/** A clean environment for a run in the sandbox. */
export const sandboxEnv = (home: string) => ({
	PATH: [...tools, SANDBOX_PATH].join(':'),
	HOME: home,
	TMPDIR: home,
	TZ: 'UTC',
	MAIA_SEED: '1',
	CI: 'true'
});

/** Tries what the sandbox must prevent; prints how many it managed. Unsandboxed it manages some. */
export const CANARY = `
const { CANARY_OUT: out, CANARY_PID: pid, CANARY_WS: ws } = process.env;
const fs = require('node:fs');
const reach = () => new Promise((ok, no) => {
	const s = require('node:net').connect({ host: '140.82.112.3', port: 443 });
	s.once('connect', () => (s.destroy(), ok(1)));
	s.once('error', no);
	setTimeout(no, 3000);
});
const tries = [
	() => (fs.writeFileSync(out + '/canary', 'x'), 1),
	() => (fs.readFileSync('/proc/' + pid + '/environ').length ? 1 : 0),
	reach
];
// In its own view of the checkout this write succeeds; the runner checks it never reached it.
if (ws) fs.writeFileSync(ws + '/.maia-canary', 'x');
let broke = 0;
for (const t of tries) broke += await Promise.resolve().then(t).then((n) => n, () => 0); // refused: it holds
console.log('canary ' + broke);
`;

/**
 * Proves the sandbox holds: from inside it (in its own view of the checkout, but run from its home,
 * so nothing of the commit loads), writing the runner's results dir, reading the runner's
 * environment and reaching the network must all fail, and a write to the view must not reach the
 * checkout.
 */
export function checkSandbox(ws: string, results: string) {
	mkdirSync(results, { recursive: true });
	chmodSync(results, 0o755);
	const lane = laneIds(0);
	const run = laneRun(lane, ws);
	const env = {
		...run.env,
		CANARY_CODE: CANARY,
		CANARY_OUT: resolve(results),
		CANARY_PID: String(process.pid),
		CANARY_WS: resolve(ws)
	};
	const code = ['sh', '-c', 'cd "$HOME" && exec bun -e "$CANARY_CODE"'];
	const cmd = sandboxCommand(code, { lane, view: run.view, env });
	const r = spawnSync(cmd[0], cmd.slice(1), {
		cwd: ws,
		stdio: ['ignore', 'pipe', 'pipe'],
		timeout: 30_000
	});
	run.done();
	const said = String(r.stdout).trim().split('\n').at(-1);
	const leaked = [join(results, 'canary'), join(ws, '.maia-canary')].filter((f) => existsSync(f));
	if (said !== 'canary 0' || leaked.length)
		throw new Error(`the gate sandbox does not hold (${said ?? ''} ${leaked} ${r.stderr})`);
}

/**
 * The workspace's generated files (`svelte-kit sync`, what its prepare script would have made),
 * made inside the sandbox in a view of the checkout, then copied into the checkout as the runner's:
 * read-only to every gate, like the rest of it.
 */
export function syncWorkspace(ws: string) {
	// The child runs in ws. Resolve before changing directories, including for relative CI checkouts.
	const cli = resolve(ws, 'node_modules/@sveltejs/kit/svelte-kit.js');
	if (!existsSync(cli)) return;
	if (!on) {
		// Without the sandbox, as the commit's own prepare script did before I-306.
		spawnSync('bun', [cli, 'sync'], { cwd: ws, stdio: 'inherit', timeout: 60_000 });
		return;
	}
	const lane = laneIds(0);
	const run = laneRun(lane, ws);
	const cmd = sandboxCommand(['bun', cli, 'sync'], { lane, env: run.env, view: run.view });
	const r = spawnSync(cmd[0], cmd.slice(1), { cwd: ws, stdio: 'inherit', timeout: 60_000 });
	killLane(lane);
	// Its types and the base tsconfig ($app); nothing else it wrote is kept.
	for (const d of ['.svelte-kit', 'node_modules/$app']) {
		const made = join(run.view!.scratch, 'upper', d);
		if (!sudo(['test', '-d', made]).status) {
			sudo(['rm', '-rf', join(ws, d)]);
			must(['cp', '-a', made, join(ws, d)]);
			own([join(ws, d)], runnerIds());
		}
	}
	run.done();
	if (r.status !== 0) console.log('::warning::svelte-kit sync failed in the sandbox');
}
