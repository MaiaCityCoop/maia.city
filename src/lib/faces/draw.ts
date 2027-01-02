// A face on the page's side: its program at the exact version the screen names, asked how it draws
// its data in a box so wide, and painted. The program only ever gets its data; what it answers is
// checked again here (readFace), because nobody vouches for it.
import {
	type Data,
	type Face,
	faceText,
	type Link,
	type Manifest,
	readFace
} from '../../../api/shared';
import { op } from '../data.svelte';
import { type Beside, type Layer, layered, play } from '../engine/drawing';
import { Programs, wasmOf } from '../engine/programs';

export type Drawn = Face & { wide: number; layers: Layer[] };
type Wasm = Awaited<ReturnType<typeof wasmOf>>;

/** One worker for all faces of the page, away from it: one that never ends is thrown away. */
const programs = new Programs();
const known = new Map<string, Promise<Wasm>>();

/** A version never changes, so it is asked for once; what failed may be asked again. */
function wasmAt({ doc, at }: Link): Promise<Wasm> {
	const key = `${doc}@${at}`;
	const have = known.get(key);
	if (have) return have;
	const coming = op<Manifest>('engine.load', { id: doc, at }).then((m) =>
		wasmOf(m.docs[m.root], () => {})
	);
	known.set(key, coming);
	coming.catch(() => known.delete(key));
	return coming;
}

const font = () => getComputedStyle(document.body).fontFamily;
let ruler: CanvasRenderingContext2D | null = null;
/** How wide a text runs in letters 1 high, in the page's own. */
async function measure() {
	// The letters must be here first: another font's are not as wide.
	await Promise.all([400, 600].map((weight) => document.fonts.load(`${weight} 16px ${font()}`)));
	ruler ??= document.createElement('canvas').getContext('2d');
	const pen = ruler;
	if (!pen) throw new Error('This browser gives no paper to draw on');
	pen.font = `500 100px ${font()}`;
	return (text: string) => pen.measureText(text).width / 100;
}

/** What it draws in a box so wide. */
export async function drawn(link: Link, data: Data, wide: number): Promise<Drawn> {
	const { key, wasm } = await wasmAt(link);
	const text = faceText(data, await measure());
	const ask = () => programs.run(key, wasm, { seed: 1, tick: 0, params: { wide }, text });
	// Stopped: another face never ended and took the worker with it. This one is asked once more.
	const { answer } = await ask().catch((e: Error) =>
		e.message === 'Stopped' ? ask() : Promise.reject(e)
	);
	if (!('drawing' in answer)) throw new Error('It draws nothing');
	return { ...readFace(answer.drawing, data, wide), wide, layers: layered([answer.drawing]) };
}

/** Its data's picture, as a drawing shows it; null when there is none. */
export async function pictureOf(data: Data): Promise<Beside['clip']> {
	if (typeof data.picture !== 'string' || !/^[0-9a-f]{64}$/.test(data.picture)) return null;
	const { url } = await op<{ url: string }>('blob.url', { hash: data.picture });
	const picture = Object.assign(new Image(), { src: url });
	await picture.decode();
	return { picture, size: [picture.naturalWidth, picture.naturalHeight] };
}

export function paint(
	canvas: HTMLCanvasElement,
	{ layers, wide, high }: Drawn,
	clip: Beside['clip']
) {
	const sharp = Math.min(devicePixelRatio || 1, 3);
	canvas.width = Math.round(wide * sharp);
	canvas.height = Math.round(high * sharp);
	const pen = canvas.getContext('2d');
	if (!pen) throw new Error('This browser gives no paper to draw on');
	pen.scale(sharp, sharp);
	play(pen, layers, { font: font(), clip });
}
