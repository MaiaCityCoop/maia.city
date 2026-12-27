// One house alone, laid out as the bake lays out the city's: an outline whose walls know what they
// face, and a roof that grew over it. The faces' own code then builds it from its running rows.
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { pitchedRoof, flatRoof, type Roof, type RoofPlan } from '../../bake/roof';
import { MM } from '../../bake/clip';
import { solid } from '../../engine/facades/blocks';
import { bodies } from '../../engine/facades/bodies';
import { crown } from '../../engine/facades/dormers';
import {
	type Baked,
	type Facing,
	type House,
	pick,
	type Stretch
} from '../../engine/facades/houses';
import { CROWN } from '../../engine/facades/layout';
import { facesMaterial } from '../../engine/facades/material';
import { Rooftop } from '../../engine/facades/rooftop';
import { Soup } from '../../engine/facades/soup';
import { type Cover, type Look, LOOKS, type Style } from '../../engine/facades/styles';
import { grain, signs } from '../../engine/facades/textures';
import { trim } from '../../engine/facades/trim';
import type { Shown } from '../families';
import { alone, free, once } from './alone';

type Rgb = readonly [number, number, number];
/** What a plot in the city would say about its house; its style's numbers are not part of it. */
export type Plot = {
	style: Style;
	/** Metres along the street, and from the street to the yard. */
	front: number;
	deep: number;
	/** Storeys over the ground floor. */
	storeys: number;
	/** What stands on both sides: a neighbour, whose side is a fire wall, or nothing. */
	row: boolean;
	shops: boolean;
	wall: Rgb;
	roof: Rgb;
	cover: Cover;
	/** How the roof climbs; without one it is flat behind a parapet. */
	plan?: RoofPlan;
	/** Whether a free house ends in gables or slopes on all four sides. */
	gables?: boolean;
};

/** A few tones of each kind from the bake's own list (bake/colours.ts), which reads files. */
const TONES: Record<Style, readonly Rgb[]> = {
	rich: [
		[232, 214, 172],
		[222, 194, 138],
		[226, 206, 168],
		[222, 184, 164],
		[186, 196, 174]
	],
	plain: [
		[238, 229, 206],
		[214, 184, 130],
		[230, 206, 188],
		[202, 208, 200],
		[206, 170, 112]
	],
	rebuilt: [
		[236, 222, 190],
		[214, 206, 190],
		[196, 192, 160],
		[240, 234, 220]
	],
	stone: [
		[204, 192, 168],
		[190, 180, 160],
		[190, 184, 172],
		[174, 170, 162]
	],
	glass: [
		[96, 102, 108],
		[70, 74, 80],
		[150, 154, 156]
	],
	brick: [
		[156, 92, 70],
		[142, 80, 62],
		[166, 104, 80]
	],
	solemn: [
		[204, 192, 168],
		[210, 202, 184],
		[178, 170, 156]
	],
	shed: [
		[66, 88, 70],
		[78, 98, 78],
		[116, 92, 70]
	]
};
export const COVER: Record<Cover, readonly Rgb[]> = {
	deck: [
		[142, 140, 134],
		[124, 122, 118],
		[158, 154, 146]
	],
	tile: [
		[152, 108, 88],
		[138, 98, 82],
		[162, 114, 90],
		[126, 94, 82]
	],
	slate: [
		[92, 94, 98],
		[108, 106, 104],
		[82, 84, 86]
	],
	copper: [[112, 152, 134]]
};
/** Metres of front, of depth, storeys over the ground floor: from, to. */
const SIZES: Record<Style, readonly [number, number, number, number, number, number]> = {
	rich: [14, 23, 12, 14, 3, 4],
	plain: [11, 18, 11, 13, 3, 4],
	rebuilt: [13, 22, 11, 13, 4, 5],
	stone: [18, 28, 13, 16, 4, 6],
	glass: [18, 28, 13, 16, 5, 7],
	brick: [14, 22, 12, 14, 3, 4],
	solemn: [17, 24, 13, 15, 0, 0],
	shed: [5, 8, 4, 5, 0, 0]
};

const of = <T>(list: readonly T[], share: number): T => list[Math.floor(share * list.length)]!;
/** 0 to 1 for a whole number, spread so that neighbours differ. */
export const shareOf = (seed: number) => (seed * 0.61803398875) % 1;

/** What the seed would find on a plot of this style. */
export function plotOf(style: Style, seed: number): Plot {
	const s = shareOf(seed);
	const [f0, f1, d0, d1, s0, s1] = SIZES[style];
	const between = (a: number, b: number, n: number) => a + (b - a) * pick(s, n);
	const flat = style === 'glass' || style === 'stone';
	const cover: Cover = flat
		? 'deck'
		: style === 'solemn'
			? 'copper'
			: of(['tile', 'tile', 'tile', 'slate'], pick(s, 71));
	const mansard = style === 'rich' && pick(s, 72) < 0.4;
	const steep = style === 'shed' ? 0.42 : 0.85 + pick(s, 73) * 0.25;
	return {
		style,
		front: between(f0, f1, 74),
		deep: between(d0, d1, 75),
		storeys: Math.round(between(s0, s1, 76)),
		row: !['glass', 'solemn', 'shed'].includes(style),
		shops: style !== 'solemn' && pick(s, 77) < 0.55,
		wall: of(TONES[style], pick(s, 78)),
		roof: of(COVER[cover], pick(s, 79)),
		cover,
		...(!flat && {
			plan: mansard
				? { slope: 1.9, maxHeight: 6.8, eaves: 0.5, bends: [{ at: 1.7, slope: 0.55 }] }
				: { slope: steep, maxHeight: 8.6, eaves: style === 'shed' ? 0.45 : 0.5 }
		})
	};
}

/** The street lies towards +z; walls run from left to right for whoever looks at them. */
function outline({ front, deep, row, shops }: Plot): Stretch[] {
	const [x, z] = [front / 2, deep / 2];
	const at = [
		[x, z],
		[-x, z],
		[-x, -z],
		[x, -z]
	] as const;
	const side: Facing = row ? 'joined' : 'yard';
	const facing: Facing[] = [shops ? 'shops' : 'street', side, 'yard', side];
	return at.map(([ax, az], i): Stretch => {
		const [bx, bz] = at[(i + 1) % 4]!;
		const length = Math.hypot(bx - ax, bz - az);
		return { ax, az, bx, bz, length, cover: 0, facing: facing[i]! };
	});
}

function roofOver(walls: readonly Stretch[], { plan, row, gables }: Plot): Roof {
	const ring = walls.map((s) => ({ X: Math.round(s.ax * MM), Y: Math.round(s.az * MM) }));
	if (!plan) return flatRoof([ring], 0.45);
	// A wall that stands still while the others walk inwards ends as a gable.
	return pitchedRoof([ring], [row || gables ? [1, 0, 1, 0] : [1, 1, 1, 1]], plan);
}

export type Raised = { body: BufferGeometry[]; triangles: number };

/** The house as the city's own code builds it from LOOKS, or from the look that is lent there. */
export function raise(plot: Plot, seed: number): Raised {
	const { style, storeys, wall, roof, cover } = plot;
	const look: Look = LOOKS[style];
	const walls = outline(plot);
	const { xz, h, index, top } = roofOver(walls, plot);
	const eaves = look.ground + storeys * look.storey + CROWN;
	const house: House = {
		...{ i: 0, base: 0, bottom: 0, eaves, top: eaves + top, core: true, seed: shareOf(seed) },
		...{ style, cover, modern: style === 'glass', wall, roof, rings: [walls] },
		at: { point: 0, from: 0, to: index.length }
	};
	const cm = (list: readonly number[]) => list.map((v) => Math.round(v * 100));
	const baked = {
		roofXZ: Int32Array.from(cm(xz)),
		roofY: Int16Array.from(cm(h)),
		roofIndex: Uint16Array.from(index)
	} as unknown as Baked;
	const soups = [...bodies([house], baked).values()];
	const [details, rooftop] = [new Soup(), new Rooftop(house, baked)];
	trim(details, house, rooftop);
	crown(details, house, rooftop, true);
	const body = [...soups, details].filter((s) => s.corners).map((s) => s.geometry());
	return { body, triangles: body.reduce((n, g) => n + g.index!.count / 3, 0) };
}

const pictures = once(() => ({ plaster: grain(), shops: signs() }));

/** The houses' one material, with a chance to change its text before it is compiled. */
export function faces(change: (m: MeshStandardMaterial) => MeshStandardMaterial = (m) => m) {
	const { plaster, shops } = pictures();
	const uHour = { value: 12 };
	const uniforms = {
		uGrain: { value: plaster },
		uSigns: { value: shops },
		uHour,
		uBloom: { value: 1 }
	};
	return { material: change(facesMaterial(uniforms)), uHour };
}

/** One house on its plot. `rows` are numbers that live in the shader, for whoever compares two. */
export function home(
	plot: Plot,
	seed: number,
	{ material, uHour } = faces(),
	rows: unknown = null
): Shown {
	const meshes = raise(plot, seed).body.map((geometry) => solid(geometry, material));
	return alone(
		meshes,
		{
			update({ air }) {
				uHour.value = air.hour;
			},
			dispose: () => free(meshes)
		},
		{ plot, rows }
	);
}
