// Who grows grass where. The city, the lake, the wave and the beer garden each own a piece of green;
// for every place exactly one of them may answer, and none on a road, on paving or in water.
import { WORLD } from '../../city/geo';
import { atWave } from '../../engine/eisbach/seam';
import { KINDS } from '../../engine/ground/kinds';
import { atWalk } from '../../engine/isar/north/plan';
import { inLake, lakeOnly } from '../../engine/lake/seam';
import { greenOf } from '../../engine/lake/shore/green';
import { heightsOf, planOf } from '../../engine/lake/shore/plan';
import { bare, type GreenAt, nothing } from '../../engine/meadow/contract';
import { withMap } from '../../engine/meadow/lake';
import { wideGreen } from '../../engine/meadow/wide';
import { trodden } from '../../engine/places/site';
import { asset } from '../read';
import type { Fault } from './faults';
import { kindAt } from './ground';
import { baked, joined, once } from './town';

/** Metres between the places asked; uneven, so that no row of slabs hides between them. */
const STEP = 7.87;
/** A border may waver by the width of a boot. */
const BOOT = 0.3;

const lakeGreen = once((): GreenAt => {
	const { arrays } = asset('lake');
	const plan = planOf(arrays.plan as Uint8Array, heightsOf(arrays.high as Int16Array));
	return lakeOnly(withMap(greenOf(plan), plan));
});
/** The city's own answer, as City.grow puts it together. */
const cityGreen = once((): GreenAt => {
	const wide = wideGreen(baked().ground.arrays);
	const garden = joined('trodden');
	return (x, z, out) =>
		inLake(x, z) || atWave(x, z) || (garden && trodden(x, z)) ? bare(out) : wide(x, z, out);
});

export type Greens = { twice: Fault[]; paved: Fault[]; trodden: Fault[]; none: Fault[] };
const LAWN = ['grass', 'tramgrass'];

/** Asks both owners all over the city, and the map what lies there. */
export function greens(): Greens {
	const out: Greens = { twice: [], paved: [], trodden: [], none: [] };
	const [lake, city] = [lakeGreen(), cityGreen()];
	const [a, b] = [nothing(), nothing()];
	for (let z = WORLD.minZ + 1; z < WORLD.maxZ; z += STEP)
		for (let x = WORLD.minX + 1; x < WORLD.maxX; x += STEP) {
			const grown = [city(x, z, a).edge > BOOT, lake(x, z, b).edge > BOOT];
			const here = { x, z, much: STEP * STEP };
			if (grown[0] && grown[1]) out.twice.push({ ...here, what: 'm2 of city and lake' });
			// The walk along the river draws its own ground and grows its own grass on it.
			if (inLake(x, z) || atWave(x, z) || atWalk(x, z)) continue;
			const name = KINDS[kindAt(x, z)]?.name ?? 'nothing';
			if ((grown[0] || grown[1]) && !LAWN.includes(name))
				out.paved.push({ ...here, what: `m2 on ${name}` });
			if ((grown[0] || grown[1]) && trodden(x, z))
				out.trodden.push({ ...here, what: 'm2 in the garden or on the hill' });
			if (name === 'grass' && a.edge <= -BOOT && !trodden(x, z))
				out.none.push({ ...here, what: 'm2 of lawn nobody grows' });
		}
	return out;
}
