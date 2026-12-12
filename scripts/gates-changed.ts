// I-268: a PR's gates, measured and judged before the push. CI's plan needs its OIDC token, so the
// plan comes from live through the session's MCP: save `gate.preview { intent }`'s answer as JSON,
// then `bun run gates:changed <preview.json> [sources.json] [G-12,G-40]`. Each gate is measured in
// this workspace as CI's runner measures it (scripts/gate-measure.ts) and judged as the judge judges
// a PR (judgeChange: the looser of the baseline and main's value, never past the rule). Nothing is
// reported: a local value is evidence, not a verdict. Exits 1 when any gate is red.
// I-300: every gate runs with the source the PR will run, as CI writes it over the workspace copy:
// the workspace copy when it is that source, else the planned source from a saved
// `gate.preview { intent, sources }` answer, put in place for the run and the workspace put back
// after. A gate whose source is not at hand is not measured (never a FAIL); the summary names the
// one call that fetches them, and the exit code is 3 until it is run.
// I-323: and only in the PR's own tree (scripts/pr-tree.ts): a workspace with uncommitted files, or
// whose HEAD does not hold main's tip, is refused with exit 4 before anything is measured.
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { judgeChange } from '../api/gates';
import { measure, type Measurable } from './gate-measure';
import { forProofs } from './lean';
import { inParallel } from './pool';
import { prTree } from './pr-tree';

type Row = (string | number | null)[];
type Preview = { intent: string; columns: string[]; gates: Row[] };
type Sources = { intent: string; sources: Record<string, { path: string; base64: string }> };

export type Previewed = Measurable & {
	name: string;
	rule: string;
	tolerance: number;
	baseline: number | null;
	main: number | null;
	source: string;
};
type Held = Pick<Previewed, 'rule' | 'tolerance' | 'baseline' | 'main'>;

export type Checked = {
	name: string;
	path: string;
	status: 'pass' | 'fail' | 'unsourced' | 'unavailable';
	value: number;
	limit: number | null;
	rule: string;
	planned: boolean;
	log: string;
};

/** The judge's verdict for a PR's value (api/judge.ts judgeReport), from what the preview holds. */
export function judgeLocal(g: Held, value: number) {
	return judgeChange(g.rule, value, g.baseline, g.main, g.tolerance);
}

const hashOf = (bytes: Uint8Array) => bytesToHex(blake3(bytes));

/** gate.preview's rows as gates, by its own column names. */
function gatesOf(p: Preview): Previewed[] {
	const at = (c: string) => p.columns.indexOf(c);
	return p.gates.map((r) => {
		const test = r[at('test')] as string | null;
		return {
			name: r[at('name')] as string,
			runner: r[at('runner')] as Previewed['runner'],
			spec: { path: r[at('path')] as string, ...(test ? { name: test } : {}) },
			rule: r[at('rule')] as string,
			tolerance: Number(r[at('tolerance')] ?? 0),
			baseline: r[at('baseline')] as number | null,
			main: r[at('main')] as number | null,
			source: r[at('source')] as string
		};
	});
}

/** The answers in a saved file: gate.preview's own, or execute's whole answer as the MCP saved it. */
function answersOf(json: unknown): unknown[] {
	const wrapped = (json as { results?: { op?: string; result?: unknown }[] }).results;
	if (!wrapped) return [json];
	return wrapped.flatMap((r) => (Array.isArray(r.result) ? r.result : [r.result]));
}

type Older = {
	intent: string;
	gates: (Measurable & Held & { name: string; source_hash: string })[];
};
/** A live that does not serve I-300 yet answers one object per gate; read it as gates. */
function fromObjects(p: Older): Previewed[] {
	return p.gates.map((g) => ({ ...g, source: g.source_hash }));
}

/** One saved answer: a preview (rows, or live's older objects) or a sources answer. */
type Answer = Partial<Sources> & {
	intent: string;
	columns?: string[];
	gates?: Row[] | Older['gates'];
};

/** The preview and every planned source the saved answers hold. */
export function readAnswers(jsons: unknown[]) {
	let preview: { intent: string; gates: Previewed[] } | undefined;
	const sources = new Map<string, Uint8Array>();
	for (const a of jsons.flatMap(answersOf)) {
		const x = a as Answer | null;
		if (x?.gates && x.columns)
			preview = {
				intent: x.intent,
				gates: gatesOf({ intent: x.intent, columns: x.columns, gates: x.gates as Row[] })
			};
		else if (x?.gates)
			preview = {
				intent: x.intent,
				gates: fromObjects({ intent: x.intent, gates: x.gates as Older['gates'] })
			};
		else if (x && x.sources)
			for (const [name, s] of Object.entries(x.sources))
				sources.set(name, new Uint8Array(Buffer.from(s.base64, 'base64')));
	}
	if (!preview) throw new Error('no gate.preview { intent } answer among the files');
	return { preview, sources };
}

/** The pinned Lean archive targets Linux x64. Other hosts explicitly leave proofs for CI. */
async function prepareProofs(gates: Previewed[]) {
	if (!gates.some((g) => g.runner === 'proof')) return '';
	if (process.platform !== 'linux' || process.arch !== 'x64') return 'proof requires Linux x64';
	try {
		await forProofs(gates);
		return '';
	} catch {
		return 'pinned Lean toolchain unavailable';
	}
}

/**
 * Measures the preview's gates in `ws`, each with the source the PR will run, and puts every
 * workspace file it replaced back as it was.
 */
export async function checkGates(ws: string, jsons: unknown[], only?: Set<string>) {
	const { preview, sources } = readAnswers(jsons);
	const gates = preview.gates.filter((g) => !only || only.has(g.name));
	for (const name of only ?? []) {
		if (!gates.some((g) => g.name === name)) throw new Error(`${name} is absent from the preview`);
	}
	const kept = new Map<string, Uint8Array | null>();
	const placed = new Set<string>();
	const sourced = new Set<string>();
	const restore = () => {
		for (const [path, bytes] of kept) {
			if (bytes) writeFileSync(join(ws, path), bytes);
			else rmSync(join(ws, path), { force: true });
		}
		kept.clear();
	};
	const onSignal = () => {
		restore();
		process.exit(130);
	};
	process.once('SIGINT', onSignal);
	process.once('SIGTERM', onSignal);
	try {
		for (const g of gates) {
			const file = join(ws, g.spec.path);
			const here = existsSync(file) ? new Uint8Array(readFileSync(file)) : null;
			if (here && hashOf(here).startsWith(g.source)) {
				sourced.add(g.name);
				continue;
			}
			const planned = sources.get(g.name);
			if (!planned || !hashOf(planned).startsWith(g.source)) continue;
			if (!kept.has(g.spec.path)) kept.set(g.spec.path, here);
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, planned);
			placed.add(g.name);
			sourced.add(g.name);
		}
		const measured = gates.filter((g) => sourced.has(g.name));
		const proofError = await prepareProofs(measured);
		const runnable = measured.filter((g) => g.runner !== 'proof' || !proofError);
		const values = new Map(
			(
				await inParallel(runnable, Math.max(2, availableParallelism()), async (g) => {
					const m = await measure(ws, g).catch(() => ({ value: Number.NaN, log: 'error' }));
					return [g.name, m] as const;
				})
			).map(([n, m]) => [n, m])
		);
		return gates.map((g): Checked => {
			const base = { name: g.name, path: g.spec.path, rule: g.rule, planned: placed.has(g.name) };
			const m = values.get(g.name);
			if (!m || !Number.isFinite(m.value)) {
				const unavailable = sourced.has(g.name);
				return {
					...base,
					status: unavailable ? 'unavailable' : 'unsourced',
					value: Number.NaN,
					limit: null,
					log: m ? 'no finite result' : proofError
				};
			}
			const v = judgeLocal(g, m.value);
			return {
				...base,
				status: v.pass ? 'pass' : 'fail',
				value: m.value,
				limit: v.limit,
				log: m.log
			};
		});
	} finally {
		restore();
		process.off('SIGINT', onSignal);
		process.off('SIGTERM', onSignal);
	}
}

/** What the check prints: one line per real failure with its log's tail, then a summary. */
export function summary(results: Checked[], intent: string) {
	const red = results.filter((r) => r.status === 'fail');
	const missing = results.filter((r) => r.status === 'unsourced').map((r) => r.name);
	const lines = red.map(
		(r) => `FAIL ${r.name} ${r.path}: ${r.value} (${r.rule.split(' ')[0]} ${r.limit})`
	);
	for (const r of red) lines.push(`\n--- ${r.name} ${r.path}\n${r.log.slice(-4_000)}`);
	const planned = results.filter((r) => r.planned).length;
	if (planned)
		lines.push(`${planned} gates ran with their planned source (this workspace's copy differs).`);
	if (missing.length)
		lines.push(
			`Not measured, their planned source is not at hand: ${missing.join(', ')}. Save the answer of gate.preview { intent: "${intent}", sources: ${JSON.stringify(missing)} } and run again with that file too.`
		);
	const unavailable = results.filter((r) => r.status === 'unavailable');
	for (const r of unavailable) lines.push(`Not measured: ${r.name} ${r.path} (${r.log})`);
	const omitted = missing.length + unavailable.length;
	const passed = results.filter((r) => r.status === 'pass').length;
	lines.push(
		`${passed} passed, ${red.length} failed${red.length ? `: ${red.map((r) => r.name).join(', ')}` : ''}${omitted ? `, ${omitted} not measured` : ''}`
	);
	return lines;
}

async function main(args: string[]) {
	const only = args.find((a) => /^G-\d+(,G-\d+)*$/i.test(a));
	const files = args.filter((a) => a !== only);
	if (!files.length) {
		console.error(
			'usage: bun run gates:changed <preview.json> [sources.json] [G-1,G-2]  (gate.preview { intent })'
		);
		process.exit(2);
	}
	const jsons = files.map((f) => JSON.parse(readFileSync(f, 'utf8')) as unknown);
	const wanted = only ? new Set(only.split(',').map((n) => n.trim().toUpperCase())) : undefined;
	const { preview } = readAnswers(jsons);
	const tree = prTree(process.cwd());
	if (tree.problems.length) {
		console.log(
			`Not the PR's tree, so nothing is measured (the judge measures HEAD merged into main):`
		);
		for (const p of tree.problems) console.log(`- ${p}`);
		process.exit(4);
	}
	console.log(`PR tree ${tree.head.slice(0, 7)}, holding main ${tree.main?.slice(0, 7)}`);
	console.log(`Measuring ${preview.gates.length} planned gates of ${preview.intent}'s PR here`);
	const results = await checkGates(process.cwd(), jsons, wanted);
	for (const line of summary(results, preview.intent)) console.log(line);
	const failed = results.some((r) => r.status === 'fail');
	process.exit(
		failed ? 1 : results.some((r) => r.status === 'unsourced' || r.status === 'unavailable') ? 3 : 0
	);
}

if (import.meta.main) await main(process.argv.slice(2));
