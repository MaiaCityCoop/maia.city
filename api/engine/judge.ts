// Asks a gate program what it finds wrong with runs. The gate is anybody's WASM, so it runs in a
// process of its own, with little memory and little time. It only says; who asks decides.
import * as z from 'zod';
import type { Trace } from '../shared';
import { judgeProcess } from './judge-process';
import { framed, inOwnProcess, unframed } from './own-process';
import { numbersOf } from './trace';

const LONGEST_MS = 5_000;
/** 64 MB, in WASM's pages. */
const MOST_PAGES = 1024;
const Found = z.array(z.array(z.string().max(500)).max(50));

/** For each run what is wrong with it; nothing: it passes. */
export async function judge(
	wasm: Uint8Array,
	settings: Record<string, number>,
	runs: readonly Trace[]
): Promise<string[][]> {
	if (!runs.length) return [];
	const asked = runs.map((run) =>
		['seed 1', 'tick 0']
			.concat(Object.entries({ ...settings, ...numbersOf(run) }).map(([k, v]) => `${k} ${v}`))
			.join('\n')
			.concat('\n\n')
	);
	const limits = { ms: LONGEST_MS, flags: [`--wasm-max-mem-pages=${MOST_PAGES}`] };
	const out = await inOwnProcess(judgeProcess, framed(asked, [wasm]), limits);
	if (!out) return runs.map(() => ['The gate broke: it takes too long']);
	return Found.parse(unframed(out).head);
}
