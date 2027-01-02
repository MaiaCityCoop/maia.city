// Asks a gate program what it finds wrong with runs. It only says; who asks decides.
import type { Trace } from '../shared';
import { ask } from './ask';
import { numbersOf } from './trace';

/** For each run what is wrong with it; nothing: it passes. */
export async function judge(
	wasm: Uint8Array,
	settings: Record<string, number>,
	runs: readonly Trace[]
): Promise<string[][]> {
	if (!runs.length) return [];
	const said = await ask(
		wasm,
		runs.map((run) => ({ params: { ...settings, ...numbersOf(run) } }))
	);
	if (!said) return runs.map(() => ['The gate broke: it takes too long']);
	return said.map(
		({ found, wrong }) => found ?? [`The gate broke: ${wrong ?? 'it judges nothing'}`]
	);
}
