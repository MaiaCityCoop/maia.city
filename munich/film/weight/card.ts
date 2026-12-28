// Counts what a page keeps on the graphics card: every picture, every drawing surface and every
// buffer it asks for, byte by byte, until it lets go of it. It stands between the page and WebGL
// and changes nothing.

export type Held = { textures: number; surfaces: number; buffers: number };
export type Piece = { bytes: number; what: string };
export type Book = {
	held: () => Held;
	most: () => number;
	/** What was asked for, by the object WebGL gave for it. */
	pieces: Map<object, Piece>;
	/** Bytes of a buffer, by the array it was filled from. */
	filled: WeakMap<object, number>;
};

/** Bytes of one pixel, a part of one in blocks; three bytes are kept as four by every card. */
export function pixel(format: number): number {
	const sizes: [number, number[]][] = [
		// Blocks of eight bytes: DXT1, RGTC1, R11 EAC, RGB ETC2
		[0.5, [0x83f0, 0x83f1, 0x8c4c, 0x8c4d, 0x8dbb, 0x9270, 0x9274, 0x9275]],
		// Blocks of sixteen: DXT5, RGTC2, RG11 EAC, RGBA ETC2, ASTC 4x4
		[1, [0x83f3, 0x8c4f, 0x8dbd, 0x9272, 0x9278, 0x9279, 0x93b0, 0x93d0]],
		// R8, R8I, R8UI, R8_SNORM, LUMINANCE, ALPHA, RED, STENCIL_INDEX8
		[1, [0x8229, 0x8231, 0x8232, 0x8f94, 0x1909, 0x1906, 0x1903, 0x8d48]],
		// RG8, R16F, R16I, R16UI, RGB565, RGBA4, RGB5_A1, DEPTH_COMPONENT16, RG
		[2, [0x822b, 0x822d, 0x8233, 0x8234, 0x8d62, 0x8056, 0x8057, 0x81a5, 0x8227]],
		// RGBA16F, RG32F, RGBA16I, RGBA16UI, RG32UI, RGB16F, DEPTH32F_STENCIL8
		[8, [0x881a, 0x8230, 0x8d88, 0x8d76, 0x823c, 0x881b, 0x8cad]],
		// RGBA32F, RGBA32I, RGBA32UI, RGB32F
		[16, [0x8814, 0x8d82, 0x8d70, 0x8815]]
	];
	return sizes.find(([, list]) => list.includes(format))?.[0] ?? 4;
}

/** The sums alone: what lies on the card, and how much of it there ever was at once. */
function ledger() {
	const pieces = new Map<object, Piece>();
	const filled = new WeakMap<object, number>();
	const now: Held = { textures: 0, surfaces: 0, buffers: 0 };
	const kinds = new WeakMap<object, keyof Held>();
	let peak = 0;
	const put = (it: object | null | undefined, kind: keyof Held, bytes: number, what: string) => {
		if (!it) return;
		now[kind] += bytes - (pieces.get(it)?.bytes ?? 0);
		kinds.set(it, kind);
		pieces.set(it, { bytes, what });
		peak = Math.max(peak, now.textures + now.surfaces + now.buffers);
	};
	const drop = (it: object | null) => {
		const piece = it && pieces.get(it);
		if (!piece) return;
		now[kinds.get(it)!] -= piece.bytes;
		pieces.delete(it);
	};
	return { put, drop, held: () => ({ ...now }), most: () => peak, pieces, filled };
}

/** Puts itself between a page and its card, or the one all cards are made after. To be called before
 * the page's own script. */
export function keepBook(at: object): Book {
	type Card = WebGL2RenderingContext;
	const card = at as Record<string, unknown>;
	const bytesOf = pixel;
	const { put, drop, ...book } = ledger();
	const { pieces, filled } = book;
	const layers = new WeakMap<object, Map<string, number>>();
	const bound = new Map<string, object | null>();
	let unit = 0;
	/** Lets `also` look at a call before the card gets it. */
	const watch = (name: string, also: (...given: never[]) => void) => {
		const real = card[name] as (...given: unknown[]) => unknown;
		card[name] = function (this: Card, ...given: unknown[]) {
			also(...(given as never[]));
			return real.apply(this, given);
		};
	};
	const CUBE = 0x8513;
	const side = (target: number) => (target >= 0x8515 && target <= 0x851a ? CUBE : target);
	const picture = (target: number) => bound.get(`${unit}:${side(target)}`);
	watch('activeTexture', (to: number) => void (unit = to));
	watch('bindTexture', (t: number, it: object) => void bound.set(`${unit}:${t}`, it));
	for (const name of ['Buffer', 'Renderbuffer'])
		watch(`bind${name}`, (t: number, it: object) => void bound.set(`${name}:${t}`, it));
	for (const name of ['Texture', 'Buffer', 'Renderbuffer']) watch(`delete${name}`, drop);
	const store = (target: number, levels: number, format: number, w: number, h: number, d = 1) => {
		let bytes = 0;
		for (let i = 0; i < levels; i++) {
			const deep = target === 0x806f ? Math.max(1, d >> i) : d;
			bytes += Math.max(1, w >> i) * Math.max(1, h >> i) * deep;
		}
		const all = bytes * bytesOf(format) * (target === CUBE ? 6 : 1);
		const what = `${w}x${h}${d > 1 ? `x${d}` : ''} ${bytesOf(format)}B ${levels} levels`;
		put(picture(target), 'textures', all, what);
	};
	watch('texStorage2D', store);
	watch('texStorage3D', store);
	const lay = (target: number, level: number, format: number, w = 0, h = 0, d = 1) => {
		const it = picture(target);
		if (!it) return;
		const all = layers.get(it) ?? new Map<string, number>();
		layers.set(it, all.set(`${target}:${level}`, w * h * d * bytesOf(format)));
		const sum = [...all.values()].reduce((a, b) => a + b, 0);
		put(it, 'textures', sum, `${w}x${h}${d > 1 ? `x${d}` : ''} ${bytesOf(format)}B`);
	};
	watch('texImage2D', (target: number, level: number, format: number, ...rest: never[]) => {
		const from = rest[2] as { width: number; height: number } | undefined;
		const [w, h] = rest.length > 3 ? [rest[0], rest[1]] : [from?.width, from?.height];
		lay(target, level, format, w, h);
	});
	// Pictures in layers that the card paints itself.
	watch('texImage3D', lay);
	watch('generateMipmap', (target: number) => {
		const it = picture(target);
		const all = it && layers.get(it);
		// Smaller copies of a picture that was not laid out with room for them.
		if (it && all?.size === 1)
			put(it, 'textures', ([...all.values()][0]! * 4) / 3, `${pieces.get(it)?.what} and copies`);
	});
	const surface = (samples: number, format: number, w: number, h: number) => {
		const bytes = w * h * bytesOf(format) * Math.max(1, samples);
		put(bound.get('Renderbuffer:36161'), 'surfaces', bytes, `${w}x${h} ${samples} samples`);
	};
	watch('renderbufferStorage', (_: number, format: number, w: number, h: number) =>
		surface(1, format, w, h)
	);
	watch(
		'renderbufferStorageMultisample',
		(_: number, samples: number, format: number, w: number, h: number) =>
			surface(samples, format, w, h)
	);
	watch('bufferData', (target: number, from: number | ArrayBufferView) => {
		const bytes = typeof from === 'number' ? from : (from?.byteLength ?? 0);
		if (from && typeof from === 'object') filled.set(from, bytes);
		put(bound.get(`Buffer:${target}`), 'buffers', bytes, 'buffer');
	});
	return book;
}

/** Phones know other blocks than desktop cards: what a page would squeeze there it cannot here. */
export function forgetBlocks(): void {
	const card = WebGL2RenderingContext.prototype;
	const { getExtension, getSupportedExtensions } = card;
	const gone = (name: string) => /s3tc|rgtc|bptc/i.test(name);
	card.getExtension = function (this: WebGL2RenderingContext, name: string) {
		return gone(name) ? null : (getExtension as (what: string) => unknown).call(this, name);
	} as typeof getExtension;
	card.getSupportedExtensions = function (this: WebGL2RenderingContext) {
		return getSupportedExtensions.call(this)?.filter((name) => !gone(name)) ?? null;
	};
}
