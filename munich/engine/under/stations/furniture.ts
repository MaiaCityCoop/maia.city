// What a platform needs before anybody waits on it: benches with their backs to the wall or in the
// middle of an island, and a bin beside every second one. They stand where the baked floor leaves
// room, never in a stair and never in the way of the doors.
import { type BufferGeometry, Mesh } from 'three';
import { within } from '../../../city/outlines';
import type { RoomKit, V2, V3 } from '../../rooms/contract';
import { block, joined } from '../../rooms/shapes';
import type { Ways } from '../data';
import { EDGE } from '../places';
import type { Area } from '../plan';
import type { Built } from './plain';

/** Metres between two benches, along the platform. */
const EVERY = 15;
const LONG = 2.1;
/** Free metres between the platform's edge and a bench, so that doors stay reachable. */
const CLEAR = 1.9;

export type Place = { at: V2; facing: V2; bin: boolean };

const on = (areas: readonly Area[], p: readonly [number, number]) =>
	areas.some((a) => within(a.ring, ...p) && !a.holes.some((h) => within(h, ...p)));

/** Places for benches in the room, each with the way its sitter looks: at the nearest track. */
export function places(b: Built, ways: Ways): Place[] {
	const out: Place[] = [];
	for (const rail of b.rails) {
		const { system } = ways.tracks.find((t) => t.name === rail.track)!;
		for (const side of ['left', 'right'] as const) {
			if (!rail[side]) continue;
			const edge = b.edge(rail, side, EDGE[system], EVERY);
			const next = b.edge(rail, side, EDGE[system] + 1, EVERY);
			for (let i = 1; i < edge.length - 1; i++) {
				const found = placeAt(b, edge[i]!, next[i]!);
				if (!found || out.some((o) => far(o.at, found.at) < 6)) continue;
				out.push({ ...found, bin: out.length % 2 === 0 });
			}
		}
	}
	return out;
}
const far = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function placeAt({ floor, turn }: Built, edge: V2, next: V2): Omit<Place, 'bin'> | null {
	const [ux, uz] = [next[0] - edge[0], next[1] - edge[1]];
	const at = (off: number, along = 0): V2 => [
		edge[0] + ux * off - uz * along,
		edge[1] + uz * off + ux * along
	];
	const cells = floor.cells.filter((c) => c.kind === 'hall');
	const floors = cells.flatMap((c) => c.floor);
	let wide = 0.3;
	while (wide < 14 && on(floors, turn.back(at(wide)))) wide += 0.2;
	// Another track behind the platform makes it an island: then one sits in its middle.
	const pits = cells.flatMap((c) => c.pits);
	const island = on(pits, turn.back(at(wide + 0.3)));
	const off = island ? wide / 2 : wide - 0.62;
	if (off < CLEAR) return null;
	for (const along of [-LONG / 2 - 0.7, 0, LONG / 2 + 0.7])
		for (const deep of [-0.35, 0.35])
			if (!on(floors, turn.back(at(off + deep, along)))) return null;
	return { at: at(off), facing: [-ux, -uz] };
}

/** Told by its middle; block() stands on its foot. */
const box = ([x, y, z]: V3, size: V3) => block([x, y - size[1] / 2, z], size);

/** Steel legs and wooden slats; whoever sits looks along +z. */
function bench(): { steel: BufferGeometry[]; wood: BufferGeometry[] } {
	const steel = [-0.75, 0.75].flatMap((x) => [
		box([x, 0.2, 0], [0.05, 0.4, 0.05]),
		box([x, 0.012, 0], [0.09, 0.024, 0.42]),
		box([x, 0.405, 0.02], [0.05, 0.03, 0.44]),
		box([x, 0.63, -0.225], [0.05, 0.44, 0.03])
	]);
	const wood = [
		...[-0.13, -0.03, 0.07, 0.17].map((z) => box([0, 0.44, z], [LONG, 0.035, 0.085])),
		...[0.62, 0.73, 0.84].map((y) => box([0, y, -0.195], [LONG, 0.085, 0.03]))
	];
	return { steel, wood };
}

function bin(): BufferGeometry[] {
	const x = LONG / 2 + 0.42;
	return [
		box([x, 0.46, 0], [0.34, 0.8, 0.3]),
		box([x, 0.99, 0], [0.38, 0.05, 0.34]),
		box([x, 0.03, 0], [0.26, 0.06, 0.22])
	];
}

export function furnish(kit: RoomKit, b: Built, ways: Ways): void {
	const [steel, wood]: BufferGeometry[][] = [[], []];
	for (const { at, facing, bin: also } of places(b, ways)) {
		const put = (g: BufferGeometry) =>
			g.rotateY(Math.atan2(facing[0], facing[1])).translate(at[0], 0, at[1]);
		const one = bench();
		steel!.push(...[...one.steel, ...(also ? bin() : [])].map(put));
		wood!.push(...one.wood.map(put));
	}
	if (!wood!.length) return;
	kit.add(
		new Mesh(joined(steel!), kit.surface({ colour: [0.33, 0.33, 0.33], rough: 0.36, metal: 0.9 })),
		{ bakes: false }
	);
	kit.add(new Mesh(joined(wood!), kit.surface({ colour: [0.3, 0.17, 0.085], rough: 0.5 })), {
		bakes: false
	});
}
