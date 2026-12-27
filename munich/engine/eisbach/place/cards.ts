// Every spray of leaves in the gorge: crowns, saplings, boughs over the water, ivy, nettles, the
// fence's wire. Each is one card, all of them one draw call. A card knows where it grows, which way
// it lies, what it carries in every season and how much of the sky it sees.
import {
	BufferAttribute,
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	Sphere,
	Vector3
} from 'three';
import type { Season } from '../../../film/types';
import type { Frame } from '../../part';
import { clamp, type Dice, mix, stored, type V3 } from './dice';
import { foliageDepth, foliageMaterial, foliage } from './foliage';
import { layerOf, type Layer } from './sheet';

/** Colours of a plant: what its leaves are in the shade and in the light, then the autumn. */
export type Hue = {
	shade: number;
	light: number;
	autumn: readonly [number, number];
	/** Share of the leaves that still hang on the 19th of November, and in winter. */
	late: number;
	winter: number;
	spring: number;
};
const hue = (
	shade: number,
	light: number,
	autumn: readonly [number, number],
	late: number,
	winter = 0,
	spring = 0.55
): Hue => ({ shade, light, autumn, late, winter, spring });

export const HUES = {
	beech: hue(0x3f5a1c, 0x6f8f2c, [0x94702a, 0x865a22], 0.22, 0.03),
	hornbeam: hue(0x46631e, 0x7c9a30, [0x9a8032, 0x8c7630], 0.3),
	maple: hue(0x3c5a1f, 0x6d8f30, [0xa27a28, 0xa86a22], 0.16),
	ash: hue(0x4a6826, 0x7e9a3c, [0xa8a03c, 0xc0a838], 0.08),
	chestnut: hue(0x34501a, 0x5d7c28, [0xa8622a, 0x8c4a22], 0.12),
	shrub: hue(0x40601f, 0x769630, [0x7f7c34, 0xa8963e], 0.55, 0.03),
	hedge: hue(0x3a5220, 0x5d7a2c, [0x5a6128, 0x7a7a34], 0.8, 0.3),
	yew: hue(0x141d0a, 0x272f12, [0x141d0a, 0x272f12], 1, 1, 1),
	ivy: hue(0x18240c, 0x293a14, [0x18240c, 0x293a14], 1, 0.95, 1),
	herb: hue(0x2c4a1c, 0x4c7228, [0x5a6a28, 0x7a7430], 0.45, 0.05, 0.6),
	grass: hue(0x3c5620, 0x6f8a34, [0x5c6a2c, 0x80803a], 1, 0.6, 0.8),
	twigs: hue(0x4a3d30, 0x5a4b3b, [0x4a3d30, 0x5a4b3b], 1, 1, 1),
	wire: hue(0x1c2a20, 0x1c2a20, [0x1c2a20, 0x1c2a20], 1, 1, 1)
} as const;
export type HueName = keyof typeof HUES;

export type Card = {
	at: V3;
	/** Along the twig, and out of the leaves' upper side. */
	along: V3;
	face: V3;
	size: number;
	layer: Layer;
	hue: HueName;
	/** Share of the sky it sees under full crowns; filled in once all have grown. */
	light?: number;
	/** Below 1 where something hides the sky that is not a crown: the bridge, the wall. */
	dim?: number;
	/** Metres it falls, over and over, in autumn. */
	falls?: number;
	/** How much the wind moves it, 0 to 1. */
	loose?: number;
	/** 0 to 1: the order in which cards are left out for a far look; below 0 it is never left out. */
	rank: number;
	luck: number;
};

const WORDS = 4;
type Bytes = Uint8Array | Int8Array;

/** Which cards there are at all in a season: bare wood shows its twigs only when the leaves are gone,
 * and what has lost most leaves keeps them in clumps, on every second spray. */
export function worn(c: Card, season: Season): boolean {
	const h: Hue = HUES[c.hue];
	if (c.falls) return season === 'autumn';
	if (c.layer === 'twigs')
		return c.luck < { spring: 0.6, summer: 0.1, autumn: 1, winter: 1 }[season];
	if (season === 'spring') return h.spring === 1 || c.luck < 0.8;
	if (season === 'winter') return h.winter > 0.04 || c.luck < h.winter * 6;
	return season !== 'autumn' || h.late > 0.5 || c.luck < 0.5;
}
/** How many leaves a card then holds. */
function share(h: Hue, luck: number, season: Season): number {
	if (season === 'spring') return h.spring;
	if (season === 'summer') return 1;
	if (season === 'winter') return h.winter;
	// Some trees are bare weeks before their neighbour.
	return h.late > 0.5 ? h.late : h.late * 1.9 * (0.35 + 1.3 * ((luck * 5.1) % 1));
}

/** The colour of one card, as the material wants it: roots of the light, three bytes. */
function tone(c: Card, season: Season): number[] {
	const h: Hue = HUES[c.hue];
	const [a, b] = season === 'autumn' ? h.autumn : [h.shade, h.light];
	const [dark, pale] = [stored(a), stored(b)];
	const t = clamp((c.light ?? 1) * 0.55 + 0.08 + (c.luck - 0.5) * 0.55);
	// Every plant and every spray differs a little: rather yellow, rather blue.
	const [warm, bright] = [(c.luck * 7.3) % 1, 0.93 + 0.14 * ((c.luck * 3.7) % 1)];
	const own = [1 + 0.07 * (warm - 0.5), 1, 1 - 0.16 * (warm - 0.5)];
	const young = season === 'spring' && h.spring < 1 ? [1.12, 1.1, 0.95] : [1, 1, 1];
	return [0, 1, 2].map((k) =>
		Math.min(mix(dark[k]!, pale[k]!, t) * own[k]! * young[k]! * bright, 255)
	);
}

const signed = (v: number) => Math.round(clamp(v, -1, 1) * 127);
const byte = (v: number) => Math.round(clamp(v) * 255);

export class Cards {
	readonly list: Card[] = [];
	mesh!: Mesh<InstancedBufferGeometry>;
	private readonly depth = foliageDepth();
	private readonly material = foliageMaterial();
	/** Cards there are in this season. */
	private all = 0;

	put(card: Omit<Card, 'rank' | 'luck'>, dice: Dice): void {
		this.list.push({ ...card, rank: dice.next(), luck: dice.next() });
	}

	/** Makes the mesh. Nothing can be added afterwards; `season` then fills it. */
	seal(): Mesh {
		this.list.sort((a, b) => a.rank - b.rank);
		const n = this.list.length;
		const geometry = new InstancedBufferGeometry();
		// One square: across the twig, and along it from its foot.
		const square = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0];
		geometry.setAttribute('position', new BufferAttribute(new Float32Array(square), 3));
		geometry.setIndex([0, 1, 2, 0, 2, 3]);
		const add = (name: string, array: Float32Array | Bytes, normalized: boolean) =>
			geometry.setAttribute(
				name,
				new InstancedBufferAttribute(array, WORDS, normalized).setUsage(DynamicDrawUsage)
			);
		add('iPlace', new Float32Array(n * WORDS), false);
		add('iLie', new Int8Array(n * WORDS), true);
		add('iFace', new Int8Array(n * WORDS), true);
		add('iLook', new Uint8Array(n * WORDS), false);
		add('iTint', new Uint8Array(n * WORDS), true);
		const middle = new Vector3();
		for (const c of this.list) middle.add(new Vector3(...c.at));
		geometry.boundingSphere = new Sphere(middle.divideScalar(n), 75);
		this.mesh = new Mesh(geometry, this.material);
		this.mesh.name = 'leaves';
		this.mesh.castShadow = this.mesh.receiveShadow = true;
		this.mesh.customDepthMaterial = this.depth;
		this.mesh.matrixAutoUpdate = false;
		// Shadows make do with fewer and larger cards.
		let seen = n;
		this.mesh.onBeforeShadow = () => {
			seen = geometry.instanceCount;
			geometry.instanceCount = Math.ceil(this.all * foliage.uFew.value);
		};
		this.mesh.onAfterShadow = () => {
			geometry.instanceCount = seen;
		};
		return this.mesh;
	}

	/** Puts the cards of a season on the graphics card: what is there, its colour, its leaves. */
	season(season: Season): void {
		const now = this.list.filter((c) => worn(c, season));
		this.all = now.length;
		const { attributes } = this.mesh.geometry;
		const [place, lie, face, look, tint] = ['iPlace', 'iLie', 'iFace', 'iLook', 'iTint'].map(
			(name) => attributes[name]!.array
		) as [Float32Array, Int8Array, Int8Array, Uint8Array, Uint8Array];
		now.forEach((c, i) => {
			const rank = i / now.length;
			place.set([...c.at, c.size], i * WORDS);
			lie.set([...c.along.map(signed), signed(c.loose ?? 0.5)], i * WORDS);
			face.set([...c.face.map(signed), signed((c.falls ?? 0) / 14)], i * WORDS);
			look.set([layerOf(c.layer), byte(c.light ?? 1), byte(rank), byte(c.luck)], i * WORDS);
			tint.set(
				[...tone(c, season), byte(c.falls ? 1 : share(HUES[c.hue], c.luck, season))],
				i * WORDS
			);
		});
		for (const name of ['iPlace', 'iLie', 'iFace', 'iLook', 'iTint'])
			(attributes[name] as InstancedBufferAttribute).needsUpdate = true;
		foliage.uLeafy.value = season === 'winter' ? 0 : season === 'autumn' ? 0.35 : 1;
	}

	/** Near by all cards; from afar fewer and larger ones. */
	update({ camera, quality }: Frame, middle: Vector3): void {
		const far = clamp((camera.position.distanceTo(middle) - 60) / 60);
		const loss = quality === 'low' ? Math.max(far, 0.7) : far;
		foliage.uLoss.value = loss;
		const part = mix(1, foliage.uFew.value, loss) + 0.02;
		this.mesh.geometry.instanceCount = Math.min(Math.ceil(this.all * part), this.all);
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.material.dispose();
		this.depth.dispose();
	}
}
