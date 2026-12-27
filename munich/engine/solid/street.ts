// The bodies of what stands along the streets: lamps, signals and bollards, benches and bins, racks
// with their bicycles, tables with their chairs, stalls. The very list the street is furnished from
// (people/plan), so what is drawn and what stops somebody cannot differ. Trunks come from the map.
import { type Prop, PROPS } from '../../city/layers';
import type { HeightAt } from '../../city/height';
import { readStands } from '../lines';
import { uprights } from '../lines/stops/solid';
import type { Ground } from '../part';
import type { Kit } from '../parts';
import type { Thing, ThingKind } from '../people/catalog';
import { townOf } from '../people/plan/kept';
import { KNEE, SIZE, trunkOf, YARD_TRUNK } from '../people/plan/sizes';
import { readPlots } from '../plants/beds';
import { stemsIn } from '../yards/court/trees';
import { type Body, box, post } from '../body';

/** A word for a kind where its own name says too little. */
const WORD: Partial<Record<ThingKind, string>> = {
	mast: 'lamp',
	candelabra: 'lamp',
	cluster: 'lamp',
	signalArm: 'signal',
	signU: 'sign',
	signS: 'sign',
	signH: 'sign',
	bike: 'bicycle',
	hoop: 'rack',
	beerset: 'table',
	counter: 'stall'
};

/** The body of one thing of the streets' catalogue that stands at height `at`. */
export function bodyOfThing(thing: Thing, at: number): Body[] {
	const { kind, x, z, heading, summer } = thing;
	const size = SIZE[kind];
	if (!size) return [];
	const what = WORD[kind] ?? kind;
	const body =
		size.length === 2
			? post(what, x, at, z, ...size)
			: box(
					what,
					[x - Math.sin(heading) * size[3], at, z + Math.cos(heading) * size[3]],
					[size[0], size[1], size[2]],
					heading
				);
	return [summer ? { ...body, seasons: ['spring', 'summer', 'autumn'] } : body];
}

export function furniture({ baked, height, list }: Ground): Body[] {
	if (!baked?.ground || !baked.props || !baked.streets) return mapped(baked?.props?.arrays, height);
	const { things } = townOf({ baked: baked as Kit['baked'], height, list });
	return things.flatMap((thing) => bodyOfThing(thing, height(thing.x, thing.z) + thing.y));
}

/** What a map without its ground still knows: a test that loads three files walks into lamps too. */
function mapped(props: Record<string, ArrayLike<number>> | undefined, height: HeightAt): Body[] {
	const known: Partial<Record<Prop, readonly [number, number]>> = {
		lamp: [0.09, 5],
		signal: [0.07, 3.4],
		bollard: [0.08, 0.9]
	};
	const at = props?.at;
	const out: Body[] = [];
	for (let i = 0; at && i < at.length; i += 3) {
		const kind = PROPS[at[i]!]!;
		const size = known[kind];
		const [x, z] = [at[i + 1]! / 100, at[i + 2]! / 100];
		if (size) out.push(post(kind, x, height(x, z), z, ...size));
	}
	return out;
}

/** A lime of 20 m has a trunk of about 60 cm and carries its lowest branches at 4 m. */
const trunk = (x: number, z: number, height: HeightAt, tall: number): Body =>
	post('trunk', x, height(x, z), z, trunkOf(tall), Math.max(tall * 0.22, 1.5));

/** The mapped trees, and those behind the houses: chestnuts and limes, birches and cherries. */
export function trunks({ baked, height }: Ground): Body[] {
	const { at, trees } = (baked?.props?.arrays ?? {}) as Record<string, ArrayLike<number>>;
	const out: Body[] = [];
	for (let i = 0; at && trees && i < trees.length / 3; i++)
		out.push(trunk(at[i * 3 + 1]! / 100, at[i * 3 + 2]! / 100, height, trees[i * 3 + 1]! / 10));
	for (const { x, z } of stemsIn(baked?.buildings?.arrays ?? {}))
		out.push(post('trunk', x, height(x, z), z, YARD_TRUNK, 2.2));
	return out;
}

/** Posts, boards and shelters of the stops. */
export const stops = ({ baked, height }: Ground): Body[] =>
	(baked?.lines ? uprights(readStands(baked.lines)) : []).map(({ x, z, r, tall }) =>
		post('stop', x, height(x, z), z, r, tall)
	);

/** The hedges of the parks and gardens, each with the outline and the height it is drawn with. */
export function hedges({ baked, height }: Ground): Body[] {
	if (!baked?.props?.arrays.plots) return [];
	return readPlots(baked.props.arrays).flatMap(({ kind, tall, rings }): Body[] => {
		if (kind !== 'hedge' || tall < KNEE) return [];
		const ground = rings[0]!.map(([x, z]) => height(x, z));
		return [
			{ what: 'hedge', rings, low: Math.min(...ground) - 0.5, high: Math.max(...ground) + tall }
		];
	});
}
