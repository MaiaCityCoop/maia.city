// The surfaces on the graphics card: every material is one layer of the same few pictures, so
// a part binds two of them and has all. They load in the background once the first such surface
// is drawn; a worker unpacks and squeezes them, one material after the other.
import {
	CompressedArrayTexture,
	Color,
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RED_GREEN_RGTC2_Format,
	RED_RGTC1_Format,
	RepeatWrapping,
	RGBA_S3TC_DXT5_Format,
	RGBAFormat,
	SRGBColorSpace,
	Vector4,
	type CompressedPixelFormat,
	type WebGLRenderer
} from 'three';
import { unpack } from '../../city/pack';
import { DEPTH_SIDE, lookOf, NAMES, PICTURES, SIDE } from './names';
import type { Squeezed } from './squeeze';
import { hire, type Order } from './worker';

/** Blocks are what every desktop card reads; the rest gets plain pixels at half the size. */
export type Kind = 'blocks' | 'plain';

const empty = () => {
	const t = new DataArrayTexture(new Uint8Array(4).fill(128), 1, 1, 1);
	t.needsUpdate = true;
	return t;
};
type Pictures = DataArrayTexture | CompressedArrayTexture;

/** One set of uniforms for all these materials. */
export const photos = {
	uPhoto: { value: empty() as Pictures },
	uRelief: { value: empty() as Pictures },
	uDepth: { value: empty() as Pictures },
	/** Which channel of uDepth holds the depth. */
	uDepthIn: { value: new Vector4(1, 0, 0, 0) },
	/** Average colour as light, and average roughness. */
	uMean: {
		value: NAMES.map((n) => {
			const { r, g, b } = new Color(lookOf(n).colour);
			return new Vector4(r, g, b, lookOf(n).rough);
		})
	},
	/** 1 once a layer is on the card; until then its average stands in. */
	uShown: { value: NAMES.map(() => 0) }
};

const sizes = (side: number) => Array.from({ length: Math.log2(side) + 1 }, (_, i) => side >> i);
const blocks = (side: number) => Math.max(1, side >> 2) ** 2;

/** What all of them take on the card, in bytes. */
export function cardBytes(kind: Kind): number {
	const sum = (side: number, bytes: number, count: (s: number) => number) =>
		sizes(side).reduce((all, s) => all + count(s) * bytes, 0) * NAMES.length;
	if (kind === 'plain') return sum(SIDE / 2, 4, (s) => s * s) * 2;
	return sum(SIDE, 32, blocks) + sum(DEPTH_SIDE, 8, blocks);
}

function dress<T extends Pictures>(t: T, anisotropy: number): T {
	t.wrapS = t.wrapT = RepeatWrapping;
	t.magFilter = LinearFilter;
	t.minFilter = LinearMipmapLinearFilter;
	t.anisotropy = anisotropy;
	return t;
}

/** Room for every material in blocks; each is filled in when it arrives. */
function room(side: number, bytes: number, format: CompressedPixelFormat): CompressedArrayTexture {
	const levels = sizes(side).map((s) => ({
		data: new Uint8Array(blocks(s) * bytes * NAMES.length),
		width: s,
		height: s
	}));
	return new CompressedArrayTexture(levels as never, side, side, NAMES.length, format);
}

function rooms(kind: Kind, anisotropy: number): [Pictures, Pictures, Pictures] {
	if (kind === 'blocks') {
		const photo = room(SIDE, 16, RGBA_S3TC_DXT5_Format);
		photo.colorSpace = SRGBColorSpace;
		const relief = room(SIDE, 16, RED_GREEN_RGTC2_Format);
		const depth = room(DEPTH_SIDE, 8, RED_RGTC1_Format);
		return [dress(photo, anisotropy), dress(relief, anisotropy), dress(depth, 1)];
	}
	const [photo, relief] = [0, 1].map(() => {
		const side = SIDE / 2;
		const t = new DataArrayTexture(
			new Uint8Array(side * side * 4 * NAMES.length),
			side,
			side,
			NAMES.length
		);
		t.format = RGBAFormat;
		t.generateMipmaps = true;
		return dress(t, anisotropy);
	}) as [DataArrayTexture, DataArrayTexture];
	photo.colorSpace = SRGBColorSpace;
	photos.uDepthIn.value.set(0, 0, 1, 0);
	return [photo, relief, relief];
}

function fill(to: Pictures, layer: number, sizes: Uint8Array[]): void {
	const levels = (to as CompressedArrayTexture).isCompressedArrayTexture
		? (to.mipmaps as unknown as { data: Uint8Array }[]).map((m) => m.data)
		: [(to as DataArrayTexture).image.data as Uint8Array];
	levels.forEach((all, i) => all.set(sizes[i]!, sizes[i]!.length * layer));
	to.addLayerUpdate(layer);
	to.needsUpdate = true;
}

/** Puts one unpacked material on the card and shows it from the next picture on. */
function arrive(layer: number, done: Squeezed): void {
	fill(photos.uPhoto.value, layer, done.photo);
	fill(photos.uRelief.value, layer, done.relief);
	if (photos.uDepth.value !== photos.uRelief.value) fill(photos.uDepth.value, layer, done.depth);
	photos.uShown.value[layer] = 1;
}

/** Once the card holds the pictures, their 86 MB in memory may go. */
function release(t: Pictures): void {
	t.onUpdate = () => {
		t.onUpdate = null;
		const none = new Uint8Array(0);
		if ((t as CompressedArrayTexture).isCompressedArrayTexture)
			for (const m of t.mipmaps as unknown as { data: Uint8Array }[]) m.data = none;
		else (t as DataArrayTexture).image.data = none as never;
	};
	// The last layer may be up already; sent once more, it brings the call that frees the rest.
	t.addLayerUpdate(NAMES.length - 1);
	t.needsUpdate = true;
}

async function fetched(url: string): Promise<Order['files']> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url} answered ${res.status}`);
	// Many servers answer a wrong address with their start page and call it a success.
	if (res.headers.get('content-type')?.includes('text/html'))
		throw new Error(`${url} is not there`);
	const { arrays } = unpack(await res.arrayBuffer());
	return NAMES.map((n) => PICTURES.map((p) => arrays[`${n}.${p}`] as Uint8Array));
}

let loading: Promise<void> | undefined;
/** Starts the loading once; whoever wants to wait for the pictures may await it. Without the file
 * the city keeps its average colours. */
export function loadPhotos(
	renderer: WebGLRenderer,
	url = new URL('../../assets/materials/grown.bin', import.meta.url).href
): Promise<void> {
	loading ??= (async () => {
		const has = (name: string) => renderer.extensions.has(name);
		const kind: Kind =
			has('WEBGL_compressed_texture_s3tc_srgb') && has('EXT_texture_compression_rgtc')
				? 'blocks'
				: 'plain';
		const files = await fetched(url);
		const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
		[photos.uPhoto.value, photos.uRelief.value, photos.uDepth.value] = rooms(kind, anisotropy);
		await hire({ files, side: SIDE, blocks: kind === 'blocks' }, arrive);
		for (const t of new Set([photos.uPhoto, photos.uRelief, photos.uDepth].map((u) => u.value)))
			release(t);
		renderer.domElement.addEventListener('webglcontextrestored', () => again(renderer, url), {
			once: true
		});
	})().catch((error) => {
		console.warn('the materials stay plain:', error);
		// Whoever asks next may try again: a train's tunnel must not cost the city its stones.
		loading = undefined;
	});
	return loading;
}

/** A card that was taken away and came back is empty: everything is fetched again. */
function again(renderer: WebGLRenderer, url: string): void {
	photos.uShown.value.fill(0);
	loading = undefined;
	void loadPhotos(renderer, url);
}
