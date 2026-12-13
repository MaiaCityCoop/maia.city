import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { judgeValue, parsePreview, plan, type Plan } from '../api/gates';
import { checkout } from '../delivery/checkout';
import { collect, verifySources } from '../delivery/verify';
import { forProofs } from './lean';
import { execFileSync, spawnSync } from 'node:child_process';
import { trustedCheckout } from '../delivery/actions';

type Held = { rule: string; baseline: number | null; tolerance: number; main?: number | null };
export function judgeLocal(g: Held, value: number) {
	return judgeValue(g.rule, value, g.baseline, g.tolerance);
}

export async function checkGates(
	ws: string,
	preview: ReturnType<typeof parsePreview>,
	only?: Set<string>,
	head?: string
) {
	const checks = preview.mapping.filter((g) => !only || only.has(g.name));
	for (const name of only ?? [])
		if (!checks.some((g) => g.name === name)) throw Error(name + ' is absent from the preview');
	const inventory = head ? checkout(ws, head, undefined, checks) : checks;
	if (!head) verifySources(ws, { checks });
	const { protected: required, candidate } = plan(checks, only ? checks : inventory);
	const ordered = [...required, ...candidate];
	const supported = process.platform === 'linux' && process.arch === 'x64';
	if (supported) await forProofs(ordered.map((g) => g.check));
	const runnable = ordered.filter((g) => supported || g.check.runner !== 'proof');
	const rows = runnable.length ? await collect(ws, { checks: runnable }, 2) : [];
	const results = [...checks, ...candidate.map((g) => ({ ...g, name: g.key }))];
	const values = new Map(rows.map((r) => [r.key, r.value]));
	return results.map(({ name, key, path, check }) => {
		const value = values.get(key);
		if (value === undefined || !Number.isFinite(value))
			return {
				name,
				path,
				status: 'unavailable',
				reason: value === undefined ? 'proof requires Linux x64' : 'no finite result'
			};
		const { pass, limit } = judgeLocal(check, value);
		return { name, path, value, limit, status: pass ? 'pass' : 'fail' };
	});
}

// Preview only. Live composes and measures a separate candidate with its own evidence.
export function previewHead(ws: string) {
	const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ws, encoding: 'utf8' }).trim();
	trustedCheckout(ws, head);
	return head;
}

// The file digest binds the intent and exact response. The independent policy pin
// prevents a shortened preview from dropping checks even if its file hash is recomputed.
export function assertReview(
	pins: string[],
	head: string,
	bytes: Buffer,
	checks: Plan['protected']
) {
	const hash = createHash('sha256').update(bytes).digest('hex');
	if (
		pins.length !== 3 ||
		pins[0] !== head ||
		pins[1] !== plan(checks, checks).policy ||
		pins[2] !== hash
	)
		throw Error('Review pins differ');
}

async function main(args: string[]) {
	const paired = args[0] === '--pre-push';
	const ws = process.cwd();
	if (
		paired &&
		(args.length !== 5 ||
			process.env.CI ||
			process.env.GITHUB_ACTIONS ||
			process.env.MAIA_SNAPSHOT_CANDIDATE)
	)
		throw Error(
			'Local pre-push requires reviewed HEAD, policy, preview SHA-256 and full preview file.'
		);
	const [file, filter] = paired ? [args[4]] : args;
	if (!file || (!paired && args.length > 2) || (filter && !/^G-\d+(,G-\d+)*$/i.test(filter)))
		throw Error('usage: bun run gates:changed <preview.json> [G-1,G-2]');
	let head: string;
	try {
		head = previewHead(ws);
	} catch {
		console.error(
			'Commit or remove local changes before preview. Check git status and hidden index flags.'
		);
		process.exit(4);
	}
	const bytes = readFileSync(file);
	const preview = parsePreview(JSON.parse(bytes.toString('utf8')));
	function recheck() {
		if (!paired) return;
		try {
			trustedCheckout(ws, head);
			if (!bytes.equals(readFileSync(file))) throw Error('Reviewed preview changed');
		} catch (error) {
			console.error(String(error));
			process.exit(4);
		}
	}
	if (paired) {
		assertReview(args.slice(1, 4), head, bytes, preview.mapping);
		if (realpathSync(file).startsWith(ws + '/')) throw Error('Save preview outside the checkout');
		console.log('Running ci:lanes with Bun suites assigned to the full preview on', head);
		const lanes = spawnSync(process.execPath, ['--no-env-file', 'run', 'ci:lanes'], {
			env: { ...process.env, MAIA_SNAPSHOT_CANDIDATE: head },
			stdio: 'inherit'
		});
		if (lanes.status !== 0) process.exit(lanes.status ?? 1);
		recheck();
	}
	const cache = paired ? mkdtempSync(join(tmpdir(), 'maia-lean-')) : undefined;
	let results: Awaited<ReturnType<typeof checkGates>>;
	try {
		if (cache) process.env.LEAN_CACHE = cache;
		results = await checkGates(
			ws,
			preview,
			filter ? new Set(filter.toUpperCase().split(',')) : undefined,
			head
		);
	} finally {
		if (cache) rmSync(cache, { recursive: true, force: true });
	}
	recheck();
	const red = results.filter((r) => r.status === 'fail');
	const missing = results.filter((r) => r.status === 'unavailable');
	for (const r of [...red, ...missing])
		console.error(r.status, r.name, r.path, r.reason ?? r.value + ' against ' + r.limit);
	const passed = results.length - red.length - missing.length;
	console.log(
		preview.intent,
		`${passed} passed, ${red.length} failed, ${missing.length} not measured`
	);
	process.exit(red.length ? 1 : missing.length ? 3 : 0);
}
if (import.meta.main) await main(process.argv.slice(2));
