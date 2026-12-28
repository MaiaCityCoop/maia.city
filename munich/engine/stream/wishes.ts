// What is worth having from where somebody stands, the most needed first, and how much of it fits
// under the lid. Pure numbers.
import { awayFrom } from '../../city/tile';
import {
	type Eye,
	keyOf,
	type Kind,
	NOTHING,
	type Part,
	plus,
	type TileNote,
	under,
	type Weight,
	weightIn
} from './contract';

export type Wish = {
	key: string;
	part: Part;
	note: TileNote;
	kind: Kind;
	weight: Weight;
	/** Metres as they count here: the least is needed most. */
	rank: number;
};

/** A tile that is there already is worth keeping a little longer than one that is not: else
 * somebody who walks to and fro on a border would have both come and go. */
const HOLD = 1.12;
/** Seconds one looks ahead along the way one moves, and how much farther counts what lies behind. */
const LEAD = 3;
const BEHIND = 1.4;
/** Metres around the eye in which it matters nothing which way one looks. */
const CLOSE = 60;

/** Metres to a tile's houses as one who hovers counts them: height keeps small things small. */
export function farOf({ box, spots }: TileNote, x: number, z: number, above: number): number {
	let flat = spots ? Infinity : awayFrom(box, x, z);
	for (const [a, b] of spots ?? []) flat = Math.min(flat, Math.hypot(a - x, b - z));
	return Math.hypot(flat, above * 0.6);
}

/** All that is worth having from here, the most needed first; `held` says what is there, and `reach`
 * is the share of its metres from which on each kind comes. */
export function wishesOf(
	parts: readonly Part[],
	eye: Eye,
	held: (key: string) => boolean = () => false,
	reach = 1
): Wish[] {
	const out: Wish[] = [];
	const [nextX, nextZ] = [eye.x + eye.speed[0] * LEAD, eye.z + eye.speed[1] * LEAD];
	for (const part of parts)
		for (const note of part.tiles) {
			if (part.rests?.(note)) continue;
			const far = farOf(note, eye.x, eye.z, eye.above);
			const soon = Math.min(far, farOf(note, nextX, nextZ, eye.above));
			const { box } = note;
			const [dx, dz] = [(box.minX + box.maxX) / 2 - eye.x, (box.minZ + box.maxZ) / 2 - eye.z];
			const behind = far > CLOSE && dx * eye.ahead[0] + dz * eye.ahead[1] < 0;
			for (const kind of part.kinds) {
				if (!note.bytes[kind.name]) continue;
				const key = keyOf(note.id, `${part.name} ${kind.name}`);
				const hold = held(key) ? HOLD : 1;
				if (soon > kind.reach(eye, note.id) * reach * hold) continue;
				const rank = (soon * (behind ? BEHIND : 1)) / hold - (kind.first ?? 0);
				out.push({ key, part, note, kind, weight: weightIn(note, kind.name), rank });
			}
		}
	return out.sort((a, b) => a.rank - b.rank);
}

/** What fits of a list under the lid of all together and under that of each part. A kind that stands
 * on another comes only with it; `aside` is what a part holds besides and nobody else may have. */
export function fitting(
	list: readonly Wish[],
	lid: Weight,
	aside: ReadonlyMap<Part, Weight> = new Map()
): Wish[] {
	const out = new Map<string, Wish>();
	const [own, full] = [new Map(aside), new Set<Part>()];
	let sum = [...aside.values()].reduce((all, it) => plus(all, it), NOTHING);
	for (const it of list) {
		const { part, kind, note, weight } = it;
		if (full.has(part)) continue;
		if (kind.on && !out.has(keyOf(note.id, `${part.name} ${kind.on}`))) continue;
		const [more, mine] = [plus(sum, weight), plus(own.get(part) ?? NOTHING, weight)];
		// Nothing small and far may slip in where something near did not fit: it would come and go.
		if (part.most && !under(mine, part.most)) {
			full.add(part);
			continue;
		}
		if (!under(more, lid)) break;
		sum = more;
		own.set(part, mine);
		out.set(it.key, it);
	}
	return [...out.values()];
}
