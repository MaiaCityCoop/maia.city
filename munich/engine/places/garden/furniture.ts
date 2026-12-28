// Eight hundred and forty tables with their benches for a handful of draw calls: fine ones where
// one sits, plain ones among the trees, three boards from the drive.
import { type BufferGeometry, Group, type MeshStandardMaterial } from 'three';
import type { HeightAt } from '../../../city/height';
import { setSteel, setWood } from '../../lake/seehaus/furniture';
import { type Item, Lot } from '../../lake/seehaus/lots';
import { Mould } from '../../lake/seehaus/mould';
import { TABLE } from '../../lake/seehaus/plan';
import { also, boards, painted } from '../../lake/seehaus/skins';
import { chance } from '../../people/random';
import type { Frame } from '../../part';
import { made } from '../../render/queue';
import { dappled } from './dapple';
import type { TableSet } from './plan';

/** A top and two benches, nothing under them. */
export function plain(): Mould {
	const m = new Mould();
	m.box([0, TABLE.high - 0.02, 0], [TABLE.long, 0.04, TABLE.wide]);
	for (const side of [-1, 1])
		m.box([0, TABLE.seat - 0.02, side * TABLE.bench], [TABLE.long, 0.04, 0.25]);
	return m;
}

/** Out in all weathers for twenty summers: honey where new, brown later, grey in the end. */
const AGES = [
	[1.12, 0.94, 0.62],
	[1.02, 0.9, 0.68],
	[0.78, 0.64, 0.46],
	[0.86, 0.85, 0.8]
] as const;
function hue(seed: number): [number, number, number] {
	const [age, next] = [chance(seed, 31) * (AGES.length - 1), 0.8 + chance(seed, 32) * 0.34];
	const [a, b] = [AGES[Math.floor(age)]!, AGES[Math.ceil(age)]!];
	return [0, 1, 2].map((k) => (a[k]! + (b[k]! - a[k]!) * (age % 1)) * next) as [
		number,
		number,
		number
	];
}

/** Beer tables out of doors lose their red: rain and sun take the varnish towards grey. */
const greyed = (m: MeshStandardMaterial): MeshStandardMaterial =>
	also(m, 'greyed', (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <roughnessmap_fragment>',
			`{
				float pale = dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1));
				diffuseColor.rgb = mix(pale * vec3(1.1, 1.0, 0.72), diffuseColor.rgb, 0.5);
				// Old varnish is brown, never red, purple or olive.
				diffuseColor.g = clamp(diffuseColor.g, 0.76 * diffuseColor.r, 0.88 * diffuseColor.r);
				diffuseColor.b = min(diffuseColor.b, 0.88 * diffuseColor.g);
			}
			#include <roughnessmap_fragment>`
		);
	});

/** The middle of what stays out in winter, and how much that is: metres around it by the hundred. */
const KITCHEN = { x: 1262, z: -1700 };
const WINTER = 0.15;

/** A set of table and benches after the other, a few milliseconds at a time. */
export function* setTables(
	tables: readonly TableSet[],
	height: HeightAt
): Generator<void, readonly [Lot, Lot]> {
	const items: Item[] = tables.map((t) => ({
		...{ x: t.x, z: t.z, turn: t.turn, tint: hue(t.seed) },
		y: height(t.x, t.z),
		// In winter the garden is folded up from the far end, row by row.
		rank: Math.min(Math.hypot(t.x - KITCHEN.x, t.z - KITCHEN.z) / 100, 0.99)
	}));
	const [wood, steel] = [dappled(greyed(boards(0xb49c7c))), painted(0x2b4436, 0.5)];
	yield;
	const shapes: BufferGeometry[] = [];
	const moulds = [() => setWood(true), () => setWood(false), plain];
	for (const make of [...moulds, () => setSteel(true), () => setSteel(false)]) {
		shapes.push(make().geometry());
		yield;
	}
	const level = (k: number, until: number) => ({ shape: shapes[k]!, until });
	const tops = new Lot(items, [level(0, 12), level(1, 45), level(2, 420)], wood);
	yield;
	return [tops, new Lot(items, [level(3, 10), level(4, 36)], steel)];
}

export class Furniture {
	readonly object = new Group();

	constructor(
		tables: readonly TableSet[],
		height: HeightAt,
		readonly lots: readonly Lot[] = made(setTables(tables, height))
	) {
		// Far shadows are a tone in the gravel, not a shape, and thin legs lose theirs sooner.
		this.lots[0]!.meshes[2]!.castShadow = this.lots[1]!.meshes[1]!.castShadow = false;
		for (const lot of this.lots) this.object.add(...lot.meshes);
	}

	update(frame: Frame): void {
		const share = frame.air.season === 'winter' ? WINTER : 1;
		for (const lot of this.lots) lot.update(frame, share);
	}

	dispose(): void {
		for (const lot of this.lots) lot.dispose();
	}
}
