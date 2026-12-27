// The bodies of what stands along the Isar north of the Ludwigsbrücke, out of the very list the walk
// is drawn from (isar/north/furniture). Whoever swims climbs over a railing (guest/swim/moves.ts).
import { walkOf } from '../isar/north/opened';
import { type Mapped, stuffOf } from '../isar/north/furniture';
import { tablesIn } from '../isar/north/garden';
import { bodyOf } from '../isar/things/bodies';
import type { Ground } from '../part';
import type { Body } from '../body';
import { tableAt } from './parks';

export function northWalk({ height, baked }: Ground): Body[] {
	const walk = walkOf(height);
	if (!walk || !baked?.props || !baked.streets) return [];
	const asked = stuffOf(walk, baked as Mapped);
	let step = asked.next();
	while (!step.done) step = asked.next();
	const tables = tablesIn(walk).map((t) => tableAt(t, walk.land.at(t.x, t.z)));
	const things = step.value.things.flatMap((thing): Body[] => {
		const body = bodyOf(thing);
		// What people bring comes and goes with the sun; the walk itself tells of it.
		return body && thing.brought === undefined ? [body] : [];
	});
	return [...things, ...tables];
}
