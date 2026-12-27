// Unpacks and squeezes the grown surfaces beside the main thread. The worker is written from the text
// of the functions, because the city also ships as one single script that has no second file to
// load one from. Where no worker may run, the same work is done here, in small bites.
import { eac, etc } from './etc';
import { block1, block4, halve, squeeze, type Level, type Squeezed } from './squeeze';

export type Order = {
	/** Colour, lean to the right, lean up, roughness and depth of every material, as files. */
	files: Uint8Array[][];
	side: number;
	kind: Kind;
};
/** The blocks of desktop cards, those of phones, or plain pixels at half the size for the rest. */
export type Kind = 'blocks' | 'small' | 'plain';
type Send = (layer: number, done: Squeezed) => void;

/** Reads one material's picture files into two times four bytes per pixel. */
async function decode(files: Uint8Array[], side: number): Promise<Level> {
	const paper = new OffscreenCanvas(side, side).getContext('2d', { willReadFrequently: true })!;
	const pixels = async (file: Uint8Array) => {
		const image = await createImageBitmap(new Blob([file as BlobPart], { type: 'image/webp' }), {
			premultiplyAlpha: 'none',
			colorSpaceConversion: 'none'
		});
		paper.drawImage(image, 0, 0, side, side);
		image.close();
		return new Uint8Array(paper.getImageData(0, 0, side, side).data.buffer);
	};
	const [photo, lean] = [await pixels(files[0]!), await pixels(files[1]!)];
	const put = async (file: Uint8Array, to: Uint8Array, channel: number) => {
		const grey = await pixels(file);
		for (let i = 0; i < grey.length; i += 4) to[i + channel] = grey[i]!;
	};
	await put(files[2]!, lean, 1);
	await put(files[3]!, photo, 3);
	await put(files[4]!, lean, 2);
	return { side, photo, lean };
}

const tools = { halve, block1, block4, etc, eac, squeeze, decode };
type Tools = typeof tools;

async function work(order: Order, tools: Tools, send: Send): Promise<void> {
	// Both kinds of blocks hold the same things in the same places.
	const own = order.kind === 'small' ? { ...tools, block1: tools.etc, block4: tools.eac } : tools;
	for (let i = 0; i < order.files.length; i++) {
		const full = await tools.decode(order.files[i]!, order.side);
		if (order.kind !== 'plain') send(i, tools.squeeze(full, own));
		else {
			const half = tools.halve(full);
			send(i, { photo: [half.photo], relief: [half.lean], depth: [] });
		}
		await new Promise((next) => setTimeout(next));
	}
}

/** The whole worker as text. */
export const workerText = () => `const tools = { ${Object.entries(tools)
	.map(([name, f]) => `${name}: ${f}`)
	.join(',\n')} };
const work = ${work};
onmessage = ({ data }) => work(data, tools, (layer, done) =>
	postMessage({ layer, done }, Object.values(done).flat().map((a) => a.buffer))
).then(() => postMessage('done'), (error) => postMessage({ error: String(error) }));`;

/** Has all materials unpacked and hands each one over as soon as it is done. */
export function hire(order: Order, send: Send): Promise<void> {
	return new Promise<void>((done, fail) => {
		const url = URL.createObjectURL(new Blob([workerText()], { type: 'text/javascript' }));
		const worker = new Worker(url);
		const end = (after: () => void) => {
			worker.terminate();
			URL.revokeObjectURL(url);
			after();
		};
		worker.onerror = (e) => end(() => fail(new Error(e.message || 'no worker here')));
		worker.onmessage = ({ data }) => {
			if (data === 'done') end(done);
			else if (data.error) end(() => fail(new Error(data.error)));
			else send(data.layer, data.done);
		};
		worker.postMessage(order);
	}).catch(() => work(order, tools, send));
}
