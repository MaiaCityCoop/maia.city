// Asks a program something on the server: a gate what is wrong with runs, a face how it draws what
// it is filled with. The program is anybody's WASM, so it runs in a process of its own, with little
// memory and little time.
import * as z from 'zod';
import { type Data, type Face, FACE_WIDTHS, faceText, readFace } from '../shared';
import { askProcess } from './ask-process';
import { framed, inOwnProcess, unframed } from './own-process';

const LONGEST_MS = 5_000;
/** 64 MB, in WASM's pages. */
const MOST_PAGES = 1024;
const Said = z.array(
	z.object({
		wrong: z.string().optional(),
		found: z.array(z.string().max(500)).max(50).optional(),
		drawing: z.object({ strokes: z.array(z.number()), texts: z.array(z.string()) }).optional()
	})
);
type Asked = { params: Record<string, number>; text?: string };

/** What a program answers to each; null: it took too long. */
export async function ask(wasm: Uint8Array, asked: readonly Asked[]) {
	const inputs = asked.map(({ params, text = '' }) =>
		['seed 1', 'tick 0']
			.concat(Object.entries(params).map(([k, v]) => `${k} ${v}`))
			.join('\n')
			.concat('\n\n', text)
	);
	const limits = { ms: LONGEST_MS, flags: [`--wasm-max-mem-pages=${MOST_PAGES}`] };
	const out = await inOwnProcess(askProcess, framed(inputs, [wasm]), limits);
	return out && Said.parse(unframed(out).head);
}

/** A letter's width where nothing can measure one: about that of the page's own. */
const ROUGH_EM = 0.55;

/** Has a face draw this data as wide as a phone's box and as the chat's. Throws what is wrong. */
export async function tryFace(wasm: Uint8Array, data: Data): Promise<Face[]> {
	const text = faceText(data, (t) => t.length * ROUGH_EM);
	const said = await ask(
		wasm,
		FACE_WIDTHS.map((wide) => ({ params: { wide }, text }))
	);
	if (!said) throw new Error('it takes too long');
	return said.map(({ wrong, drawing }, i) => {
		if (wrong) throw new Error(wrong);
		if (!drawing) throw new Error('it draws nothing');
		return readFace(drawing, data, FACE_WIDTHS[i]);
	});
}
