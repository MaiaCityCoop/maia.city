// The painted locks as one texture with a layer for each (strand-paint.ts paints them). three.js
// uploads smaller copies made by hand only for the kind of layered texture that may also come
// packed; ours is of that kind and is not packed.
import {
	ClampToEdgeWrapping,
	CompressedArrayTexture,
	type CompressedPixelFormat,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { LOCKS } from '../measured/hair-locks';
import { type Body, bodyShown } from '../measured/switch';
import { type Level, paintStrands } from './strand-paint';

const made = new Map<Body, CompressedArrayTexture>();
/** One clear point a lock: the older people carry none of them, and should not wait for them. */
const none = (): Level[] => [{ data: new Uint8Array(LOCKS.length * 4), width: 1, height: 1 }];

/** Per layer one lock: cover, lightness, height in the lock, and how far its shine is shifted. */
export function strandMaps(): CompressedArrayTexture {
	const body = bodyShown();
	const kept = made.get(body);
	if (kept) return kept;
	const levels = body === 'measured' ? paintStrands() : none();
	const { width, height } = levels[0]!;
	const plain = RGBAFormat as unknown as CompressedPixelFormat;
	const t = new CompressedArrayTexture(levels, width, height, LOCKS.length, plain);
	t.type = UnsignedByteType;
	// Only the ground goes round; the sides of all others are empty.
	t.wrapS = RepeatWrapping;
	t.wrapT = RepeatWrapping;
	t.wrapR = ClampToEdgeWrapping;
	t.minFilter = LinearMipmapLinearFilter;
	t.magFilter = LinearFilter;
	t.anisotropy = 4;
	t.name = 'strands';
	t.needsUpdate = true;
	made.set(body, t);
	return t;
}
