// The first ground one sees: the heights as they are, and on them a small picture of what lies
// where, one point for every four metres. It is there before the map is, and goes in the very frame
// that shows the real ground. Whoever has a better first ground (tiles of it, say) gives another
// function of the same kind to the page's opening (index.ts).
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DataTexture,
	LinearFilter,
	Mesh,
	MeshLambertMaterial,
	type Object3D,
	RGBAFormat,
	SRGBColorSpace
} from 'three';
import { WORLD } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Surface } from '../../../city/layers';
import type { Arrays } from '../../../city/pack';
import { KINDS, type Kind } from '../../ground/kinds';
import { once } from '../../render/once';

/** What lies under one until the map's own ground is there. */
export type FirstGround = { object: Object3D; dispose(): void };
export type LaysFirst = (
	file: { arrays: Arrays },
	height: HeightAt
) => Generator<void, FirstGround>;

/** Metres a point of the picture covers, and metres between two corners of the land. */
const POINT = 4;
const STEP = 16;
const WIDE = (WORLD.maxX - WORLD.minX) / POINT;
const HIGH = (WORLD.maxZ - WORLD.minZ) / POINT;
/** What the picture tells apart; whatever else there is looks like the first of its family. */
const TOLD: readonly Kind[] = [
	...(['pavement', 'road', 'grass', 'wood', 'river', 'pond', 'gravel', 'slabs'] as const),
	...(['sand', 'yard', 'lane', 'rail', 'trambed'] as const)
];
/** The city's families of ground, for the kinds that are not told apart. */
const LIKE: Partial<Record<Surface, Kind>> = {
	...{ asphalt: 'road', cycle: 'road', tram: 'trambed', pavement: 'pavement', path: 'gravel' },
	...{ plaza: 'slabs', water: 'river', grass: 'grass', wood: 'wood', rail: 'rail' }
};
const familyOf = (kind: number): number => {
	const { name, surface } = KINDS[kind]!;
	const own = TOLD.indexOf(name as Kind);
	return own >= 0 ? own : TOLD.indexOf(LIKE[surface] ?? 'pavement');
};

/** What lies at a place, as the first picture tells it. */
export const kindAt = ({ land }: Arrays, x: number, z: number): Kind =>
	TOLD[land![Math.floor((z - WORLD.minZ) / POINT) * WIDE + Math.floor((x - WORLD.minX) / POINT)]!]!;

type Spot = readonly [number, number];
function fill(out: Uint8Array, [a, b, c]: readonly [Spot, Spot, Spot], kind: number): void {
	const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
	if (!area) return;
	const low = (k: 0 | 1) => Math.max(Math.ceil(Math.min(a[k], b[k], c[k])), 0);
	const top = (k: 0 | 1, most: number) => Math.min(Math.floor(Math.max(a[k], b[k], c[k])), most);
	for (let y = low(1); y <= top(1, HIGH - 1); y++)
		for (let x = low(0); x <= top(0, WIDE - 1); x++) {
			const side = (p: Spot, q: Spot) =>
				((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / area;
			if (side(a, b) >= 0 && side(b, c) >= 0 && side(c, a) >= 0) out[y * WIDE + x] = kind;
		}
}

/** Paints the picture from the map's own pieces: for the bake, for it takes some seconds. */
export function paint(ground: Arrays): Uint8Array {
	const { pieces, xz, index, kinds } = ground as Record<string, Uint8Array>;
	const family = KINDS.map((_, kind) => familyOf(kind));
	const out = new Uint8Array(WIDE * HIGH);
	for (let p = 0, k = 0; p < pieces!.length; p += 9, k++) {
		const [x0, z0, size, v0, , i0, n] = pieces!.subarray(p + 2, p + 9) as unknown as number[];
		const spot = (i: number): Spot => {
			const v = (v0! + index![i]!) * 2;
			const x = x0! + (xz![v]! / 65535) * size!;
			const z = z0! + (xz![v + 1]! / 65535) * size!;
			return [(x - WORLD.minX) / POINT - 0.5, (z - WORLD.minZ) / POINT - 0.5];
		};
		for (let i = i0!; i < i0! + n!; i += 3)
			fill(out, [spot(i), spot(i + 1), spot(i + 2)], family[kinds![k]!]!);
	}
	return out;
}

/** The picture in colours. */
function* coloured(picture: Uint8Array): Generator<void, DataTexture> {
	const colours = new Uint8Array(picture.length * 4);
	const words = new Uint32Array(colours.buffer);
	const tones = TOLD.map((name) => {
		const tone = new Color(KINDS.find((k) => k.name === name)!.colour).getHex();
		const [r, g, b] = [tone >> 16, (tone >> 8) & 255, tone & 255];
		return new Uint32Array(new Uint8Array([r, g, b, 255]).buffer)[0]!;
	});
	for (let i = 0; i < picture.length; i++) {
		words[i] = tones[picture[i]!]!;
		if (i % 400_000 === 0) yield;
	}
	const map = new DataTexture(colours, WIDE, HIGH, RGBAFormat);
	map.name = 'first ground';
	map.colorSpace = SRGBColorSpace;
	map.minFilter = map.magFilter = LinearFilter;
	map.needsUpdate = true;
	return once(map);
}

/** The land itself, a corner every `STEP` metres. */
function* shaped(height: HeightAt): Generator<void, BufferGeometry> {
	const [cols, rows] = [(WIDE * POINT) / STEP + 1, (HIGH * POINT) / STEP + 1];
	const [spots, uv] = [new Float32Array(cols * rows * 3), new Float32Array(cols * rows * 2)];
	const list = new Uint32Array((cols - 1) * (rows - 1) * 6);
	for (let j = 0, v = 0, n = 0; j < rows; j++) {
		for (let i = 0; i < cols; i++, v++) {
			const [x, z] = [WORLD.minX + i * STEP, WORLD.minZ + j * STEP];
			spots.set([x, height(x, z) - 0.06, z], v * 3);
			uv.set([i / (cols - 1), j / (rows - 1)], v * 2);
			if (i === cols - 1 || j === rows - 1) continue;
			list.set([v, v + cols, v + 1, v + 1, v + cols, v + cols + 1], n);
			n += 6;
		}
		if (j % 16 === 0) yield;
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(spots, 3));
	g.setAttribute('uv', new BufferAttribute(uv, 2));
	g.setIndex(new BufferAttribute(list, 1));
	yield;
	g.computeVertexNormals();
	return g;
}

export function* layFirst({ arrays }: { arrays: Arrays }, height: HeightAt) {
	const map = yield* coloured(arrays.land as Uint8Array);
	const geometry = yield* shaped(height);
	const material = new MeshLambertMaterial({ map });
	const object = new Mesh(geometry, material);
	object.name = 'first ground';
	object.receiveShadow = true;
	object.matrixAutoUpdate = false;
	const dispose = () => {
		object.removeFromParent();
		for (const it of [geometry, material, map]) it.dispose();
	};
	return { object, dispose };
}
layFirst satisfies LaysFirst;
