// The surfaces on the graphics card: every material is one layer of the same few pictures, so
// a part binds two of them and has all. They load in the background once the first such surface
// is drawn; a worker unpacks and squeezes them, one material after the other.
import {
	CompressedArrayTexture,
	Color,
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	R11_EAC_Format,
	RED_GREEN_RGTC2_Format,
	RED_RGTC1_Format,
	RepeatWrapping,
	RG11_EAC_Format,
	RGBA_ETC2_EAC_Format,
	RGBA_S3TC_DXT5_Format,
	RGBAFormat,
	SRGBColorSpace,
	Vector4,
	type CompressedPixelFormat,
	type WebGLRenderer
} from 'three';
import { unpack } from '../../city/pack';
import { carry } from '../render/carry';
import { DEPTH_SIDE, lookOf, NAMES, PICTURES, SIDE } from './names';
import type { Squeezed } from './squeeze';
import { hire, type Kind, type Order } from './worker';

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
export function cardBytes(kind: Kind, side: number = SIDE): number {
	const sum = (wide: number, bytes: number, count: (s: number) => number) =>
		sizes(wide).reduce((all, s) => all + count(s) * bytes, 0) * NAMES.length;
	if (kind === 'plain') return sum(side / 2, 4, (s) => s * s) * 2;
	return sum(side, 32, blocks) + sum(depthOf(side), 8, blocks);
}
const depthOf = (side: number) => (side * DEPTH_SIDE) / SIDE;

function dress<T extends Pictures>(t: T, anisotropy: number): T {
	t.wrapS = t.wrapT = RepeatWrapping;
	t.magFilter = LinearFilter;
	t.minFilter = LinearMipmapLinearFilter;
	t.anisotropy = anisotropy;
	return t;
}

/** One size of all materials, for a card that has room for all of them while the page holds only
 * those on their way there. Three asks for a layer as for a part of one long list. */
export class Layers {
	readonly BYTES_PER_ELEMENT = 1;
	private readonly here = new Map<number, Uint8Array>();
	/** `each`: bytes of one layer. */
	constructor(private readonly each: number) {}

	put(layer: number, data: Uint8Array): void {
		this.here.set(layer, data);
	}
	subarray(from: number): Uint8Array {
		return this.here.get(from / this.each)!;
	}
	/** The card has them. */
	clear(): void {
		this.here.clear();
	}
	get bytes(): number {
		return this.here.size * this.each;
	}
}

/** Room for every material in blocks; each is filled in when it arrives. */
function room(side: number, bytes: number, format: CompressedPixelFormat): CompressedArrayTexture {
	const levels = sizes(side).map((s) => ({
		data: new Layers(blocks(s) * bytes),
		width: s,
		height: s
	}));
	return waiting(
		new CompressedArrayTexture(levels as never, side, side, NAMES.length, format),
		levels.map(({ data }) => data)
	);
}
/** Lets go of each layer once it is on the card. */
function waiting<T extends CompressedArrayTexture>(texture: T, levels: Layers[]): T {
	texture.onUpdate = () => {
		for (const level of levels) level.clear();
	};
	return texture;
}

/** What the blocks of each kind are called: colour and roughness, the two leans, the depth. */
const BLOCKS = {
	blocks: [RGBA_S3TC_DXT5_Format, RED_GREEN_RGTC2_Format, RED_RGTC1_Format],
	small: [RGBA_ETC2_EAC_Format, RG11_EAC_Format, R11_EAC_Format]
} as const;

/** Desktop cards read one kind of blocks and phones another; three asks for the same extensions. */
export function kindFor(has: (name: string) => boolean): Kind {
	if (has('WEBGL_compressed_texture_s3tc_srgb') && has('EXT_texture_compression_rgtc'))
		return 'blocks';
	return has('WEBGL_compressed_texture_etc') ? 'small' : 'plain';
}

function rooms(kind: Kind, full: number, anisotropy: number): [Pictures, Pictures, Pictures] {
	if (kind !== 'plain') {
		const photo = room(full, 16, BLOCKS[kind][0]);
		photo.colorSpace = SRGBColorSpace;
		const relief = room(full, 16, BLOCKS[kind][1]);
		const depth = room(depthOf(full), 8, BLOCKS[kind][2]);
		return [dress(photo, anisotropy), dress(relief, anisotropy), dress(depth, 1)];
	}
	const [photo, relief] = [0, 1].map(() => {
		const side = full / 2;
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
	if ((to as CompressedArrayTexture).isCompressedArrayTexture)
		(to.mipmaps as unknown as { data: Layers }[]).forEach((m, i) => m.data.put(layer, sizes[i]!));
	else ((to as DataArrayTexture).image.data as Uint8Array).set(sizes[0]!, sizes[0]!.length * layer);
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

/** Once the card holds the pictures, their numbers in memory may go; blocks have gone already. */
function release(t: Pictures): void {
	if ((t as CompressedArrayTexture).isCompressedArrayTexture) return;
	t.onUpdate = () => {
		t.onUpdate = null;
		(t as DataArrayTexture).image.data = new Uint8Array(0) as never;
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

/** The pictures at the size this page is built to; both are named in full for the bundler. */
const fileOf = () =>
	carry.stone < SIDE
		? new URL('../../assets/materials/grown-small.bin', import.meta.url).href
		: new URL('../../assets/materials/grown.bin', import.meta.url).href;

let loading: Promise<void> | undefined;
/** Starts the loading once; whoever wants to wait for the pictures may await it. Without the file
 * the city keeps its average colours. */
export function loadPhotos(renderer: WebGLRenderer, url = fileOf()): Promise<void> {
	loading ??= (async () => {
		const kind = kindFor((name) => renderer.extensions.has(name));
		const files = await fetched(url);
		const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
		const side = Math.min(SIDE, carry.stone);
		const { uPhoto, uRelief, uDepth } = photos;
		[uPhoto.value, uRelief.value, uDepth.value] = rooms(kind, side, anisotropy);
		await hire({ files, side, kind }, arrive);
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
