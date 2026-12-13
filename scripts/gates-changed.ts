import { readFileSync } from 'node:fs';
import { judgeValue, parsePreview, plan } from '../api/gates';
import { checkout } from '../delivery/checkout';
import { collect, verifySources } from '../delivery/verify';
import { forProofs } from './lean';
import { execFileSync } from 'node:child_process';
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

async function main(args: string[]) {
	const [file, filter] = args;
	if (!file || args.length > 2 || (filter && !/^G-\d+(,G-\d+)*$/i.test(filter)))
		throw Error('usage: bun run gates:changed <preview.json> [G-1,G-2]');
	let head: string;
	try {
		head = previewHead(process.cwd());
	} catch {
		console.error(
			'Commit or remove local changes before preview. Check git status and hidden index flags.'
		);
		process.exit(4);
	}
	const preview = parsePreview(JSON.parse(readFileSync(file, 'utf8')));
	const results = await checkGates(
		process.cwd(),
		preview,
		filter ? new Set(filter.toUpperCase().split(',')) : undefined,
		head
	);
	const red = results.filter((r) => r.status === 'fail');
	const missing = results.filter((r) => r.status === 'unavailable');
	for (const r of [...red, ...missing])
		console.error(r.status, r.name, r.path, r.reason ?? r.value + ' against ' + r.limit);
	console.log(
		preview.intent,
		results.length -
			red.length -
			missing.length +
			' passed, ' +
			red.length +
			' failed, ' +
			missing.length +
			' not measured'
	);
	process.exit(red.length ? 1 : missing.length ? 3 : 0);
}
if (import.meta.main) await main(process.argv.slice(2));
