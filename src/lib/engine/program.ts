// A program's door on the page's side (engine/abi/program.wit): what it is given and what it
// answered, read out of its memory. Used by the worker that runs programs and by tests.

/** What a program may know: nothing else reaches it. */
export type Input = { seed: number; tick: number; params: Record<string, number>; text: string };
export type Part = { name: number; material: number; corners: Float32Array; faces: Uint32Array };
/** One text over the picture; what each number means is in program.wit. */
export type Said = {
	text: string;
	by: string;
	place: [number, number];
	anchor: [number, number];
	size: number;
	wide: number;
	color: [number, number, number, number];
	shade: number;
	weight: number;
	lean: number;
	spacing: number;
	face: number;
};
/** What a cut program adds to a film's timetable. */
export type CutAnswer = { rows: string; names: string[]; track: Float32Array };
/** Strokes, each its number and then its own numbers, and the texts they name (drawing.ts). */
export type Drawing = { strokes: Float32Array; texts: string[] };
export type Answer =
	| { parts: Part[] }
	| { places: Float32Array }
	| { says: Said[] }
	| { cut: CutAnswer }
	| { drawing: Drawing };

/** How many numbers a place has, for the kernel and the program alike. */
export const PLACE = 12;
/** The most memory a program may have grown to when it answers. */
const MOST_BYTES = 512 * 1024 * 1024;
/** How many numbers a text has, and the most texts and letters one picture is given. */
const SAID = 15;
const MOST_SAID = 64;
const MOST_LETTERS = 500;
/** The most numbers one picture may be drawn with. */
const MOST_STROKES = 4_000_000;

const inputText = (i: Input) =>
	[`seed ${i.seed}`, `tick ${i.tick}`, ...Object.entries(i.params).map(([k, v]) => `${k} ${v}`)]
		.join('\n')
		.concat('\n\n', i.text);

type Door = {
	memory: WebAssembly.Memory;
	door: (bytes: number) => number;
	run: (bytes: number) => number;
	why: () => number;
};
export type Program = (input: Input) => Answer;

/** The module as a function. It gets no imports, so it can reach nothing but its own memory. */
export async function open(wasm: BufferSource | Response): Promise<Program> {
	const module = await WebAssembly.compile(
		wasm instanceof Response ? await wasm.arrayBuffer() : wasm
	);
	if (WebAssembly.Module.imports(module).length)
		throw new Error('A program may not import anything');
	const start = () => new WebAssembly.Instance(module, {}).exports as Door;
	let program = start();
	return (input) => {
		const bytes = new TextEncoder().encode(inputText(input));
		const at = program.door(bytes.length);
		new Uint8Array(program.memory.buffer, at, bytes.length).set(bytes);
		let head: number;
		try {
			head = program.run(bytes.length);
		} catch (e) {
			// It panicked: its last words are in its memory.
			const why = said(program, program.why()) ?? String(e);
			program = start(); // what it left half done is not used again
			throw new Error(why);
		}
		try {
			return read(program, head);
		} catch (e) {
			throw e instanceof RangeError ? unread(program, head, e) : e;
		}
	};
}
/** It points out of its own memory: with where, or nobody can tell it from a GPU without room. */
function unread({ memory }: Door, head: number, cause: RangeError) {
	const bytes = memory.buffer.byteLength;
	const inside = head >= 0 && head + 12 <= bytes;
	const [kind, n, first] = inside ? new Uint32Array(memory.buffer, head, 3) : [];
	const what = inside ? `kind ${kind}, ${n} at ${first}` : `its head is at ${head}`;
	return new Error(
		`A program's answer cannot be read (${what}, ${bytes} bytes): ${cause.message}`,
		{
			cause
		}
	);
}

const words = (p: Door, at: number, n: number) => new Uint32Array(p.memory.buffer, at, n);
const textAt = (p: Door, at: number, length: number) =>
	new TextDecoder().decode(new Uint8Array(p.memory.buffer, at, length));
const said = (p: Door, head: number) => {
	const [kind, at, length] = words(p, head, 3);
	return kind === 2 ? textAt(p, at, length) : undefined;
};

function saysIn(p: Door, head: number, n: number, first: number): Said[] {
	if (n > MOST_SAID) throw new Error(`A picture has at most ${MOST_SAID} texts`);
	const numbers = new Float32Array(p.memory.buffer, first, n * SAID);
	if (!numbers.every(Number.isFinite)) throw new Error('A text has a number that is not a number');
	const where = words(p, head + 12, n * 4);
	return Array.from({ length: n }, (_, i): Said => {
		const [x, y, ax, ay, size, wide, r, g, b, a, ...more] = numbers.subarray(i * SAID);
		const [shade, weight, lean, spacing, face] = more;
		const [at, long, by, byLong] = where.subarray(i * 4);
		return {
			text: textAt(p, at, long).slice(0, MOST_LETTERS),
			by: textAt(p, by, byLong).slice(0, MOST_LETTERS),
			...{ place: [x, y], anchor: [ax, ay], size, wide, color: [r, g, b, a] },
			...{ shade, weight, lean, spacing, face }
		};
	});
}

function cutIn(p: Door, head: number): CutAnswer {
	const [, rows, rowsLong, names, namesLong, track, long] = words(p, head, 7);
	return {
		rows: textAt(p, rows, rowsLong),
		names: textAt(p, names, namesLong).split('\t').filter(Boolean),
		track: new Float32Array(p.memory.buffer, track, long).slice()
	};
}

function drawingIn(p: Door, head: number): Drawing {
	const [, long, first, texts, textsLong] = words(p, head, 5);
	if (long > MOST_STROKES) throw new Error(`A picture has at most ${MOST_STROKES} numbers`);
	const strokes = new Float32Array(p.memory.buffer, first, long).slice();
	if (!strokes.every(Number.isFinite))
		throw new Error('A stroke has a number that is not a number');
	return { strokes, texts: textAt(p, texts, textsLong).split('\n') };
}

function read(p: Door, head: number): Answer {
	if (p.memory.buffer.byteLength > MOST_BYTES) throw new Error('A program may use at most 512 MB');
	const wrong = said(p, head);
	if (wrong !== undefined) throw new Error(wrong);
	const [kind, n, first] = words(p, head, 3);
	// Copied out, because the next call writes over it.
	if (kind === 1) return { places: new Float32Array(p.memory.buffer, first, n * PLACE).slice() };
	if (kind === 4) return { says: saysIn(p, head, n, first) };
	if (kind === 5) return { cut: cutIn(p, head) };
	if (kind === 6) return { drawing: drawingIn(p, head) };
	const all = words(p, head + 8, n * 6);
	const parts = Array.from({ length: n }, (_, i): Part => {
		const [name, material, corners, cornersN, faces, facesN] = all.subarray(i * 6, i * 6 + 6);
		return {
			name,
			material,
			corners: new Float32Array(p.memory.buffer, corners, cornersN).slice(),
			faces: new Uint32Array(p.memory.buffer, faces, facesN).slice()
		};
	});
	return { parts };
}

/** A program's WASM. Its link works for some minutes only: a page that slept asks for a new one. */
export async function arrived(
	title: string,
	url: string,
	again: () => Promise<string | null | undefined>,
	get: (url: string) => Promise<Response> = fetch
) {
	let res = await get(url);
	const next = res.status === 403 && (await again());
	if (next) res = await get(next);
	if (!res.ok) throw new Error(`${title} did not arrive (${res.status})`);
	return res.arrayBuffer();
}
