// Pictures and shapes are made once, sent to the graphics card once and never read again. Keeping
// their numbers in main memory as well costs several hundred megabytes, which a phone does not have.
import {
	type BufferAttribute,
	type BufferGeometry,
	type DataTexture,
	DepthTexture,
	type Mesh,
	type Object3D,
	StaticDrawUsage,
	type Texture,
	type WebGLRenderTarget
} from 'three';
import { carry, FULL } from './carry';
import { shortNormal } from './slim';

/** Lets go of a texture's numbers as soon as they are on the graphics card. Only for textures that
 * nobody changes or reads later. */
export function once<T extends Texture>(texture: T): T {
	texture.onUpdate = () => {
		texture.onUpdate = null;
		const image = texture.image as { width: number; height: number; depth?: number };
		// A canvas keeps its pixels for as long as it has a size.
		if ('isCanvasTexture' in texture) image.width = image.height = 0;
		else texture.image = { ...image, data: null } as unknown as DataTexture['image'];
		texture.mipmaps = [];
		Object.defineProperty(texture, 'needsUpdate', {
			set() {
				throw new Error(`the numbers of texture "${texture.name}" were let go after the upload`);
			}
		});
	};
	return texture;
}

/** A picture that is painted once needs its depth only meanwhile, and for good that would lie on the
 * card at the size of the picture. Call this before it is painted, and what it returns when it is,
 * before anything else is painted: what still hangs on a picture that is put away stays there. */
export function depthOf(target: WebGLRenderTarget): () => void {
	const depth = target.depthTexture ?? new DepthTexture(target.width, target.height);
	target.depthTexture = depth;
	return () => depth.dispose();
}

/** The same for the corners of a shape, whose bounds have to be known before. */
export function letGo(a: BufferAttribute): void {
	a.onUpload(() => {
		a.array = new (a.array.constructor as typeof Float32Array)(0);
		Object.defineProperty(a, 'needsUpdate', {
			set() {
				throw new Error('the corners of this shape were let go after the upload');
			}
		});
	});
}

const SMALL = 16 * 1024;
type Any = BufferAttribute | BufferGeometry['attributes'][string];
/** Whether these numbers are many, stand still and belong to one shape. */
const mayGo = (a: Any): a is BufferAttribute =>
	!('isInterleavedBufferAttribute' in a) &&
	!('isInstancedBufferAttribute' in a) &&
	(a as BufferAttribute).usage === StaticDrawUsage &&
	a.array.byteLength >= SMALL;

/** One shape lets go of its corners once they are on the card, none of them made shorter before. */
export function onlyOnCard(geometry: BufferGeometry): BufferGeometry {
	geometry.computeBoundingSphere();
	for (const a of [...Object.values(geometry.attributes), geometry.index])
		if (a && mayGo(a)) letGo(a);
	return geometry;
}

/** Every large shape below `root` that stands still lets go of its corners once they are on the
 * card. What moves or is drawn many times over keeps them: its numbers change. */
export function settle(root: Object3D): void {
	const seen = new Set<BufferGeometry>();
	const shorter = new Map<BufferAttribute, BufferAttribute>();
	const shorten = (geometry: BufferGeometry) => {
		const { normal } = geometry.attributes as { normal?: BufferAttribute };
		if (!normal || !mayGo(normal) || geometry.morphAttributes.normal) return;
		const short = shorter.get(normal) ?? shortNormal(normal);
		if (!short) return;
		shorter.set(normal, short);
		geometry.setAttribute('normal', short);
	};
	root.traverse((o) => {
		const { geometry } = o as Mesh;
		if (!geometry || seen.has(geometry)) return;
		seen.add(geometry);
		if (carry.side < FULL.side) shorten(geometry);
		for (const a of [...Object.values(geometry.attributes), geometry.index]) {
			if (!a || !mayGo(a)) continue;
			// The renderer asks for the bounds only after the upload, when it would be too late.
			if (!geometry.boundingSphere) geometry.computeBoundingSphere();
			letGo(a);
		}
	});
}
