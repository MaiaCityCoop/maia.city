// Where a stop stands in the street: the timetable's point is good to some metres, the post has to
// stand on the pavement beside the lane or track the line uses, the shelter behind the kerb with
// room to pass, and nothing in a wall, a tree or the way of a bicycle.
import type { Pt } from '../../city/geo';
import { FLOOR, type Ground, Patch } from './patch';

/** One signpost of the timetable, and all that calls at it. */
export type Sign = {
	name: string;
	x: number;
	z: number;
	/** Where the lines pass, and the way they look there; null where no way is known. */
	lane: { at: Pt; dir: Pt } | null;
	/** Departures on an ordinary day. */
	runs: number;
	lines: number;
};
export type Stand = {
	/** Numbers of the signposts that share this place. */
	signs: number[];
	x: number;
	z: number;
	/** The way the vehicles look, 0 north, clockwise. */
	heading: number;
	/** The pavement lies to the left of the vehicles. */
	left: boolean;
	/** Middle of the shelter and of the board, where there is room and reason for them. */
	shelter: Pt | null;
	board: Pt | null;
};

/** Signposts of one name this near to each other share a post, if their vehicles look one way. */
const SHARED = 16;
/** A post without a road of its own looks this far for one that has it. */
const BESIDE = 25;
/** Departures a day from which a stop has a shelter, and from which a board. */
const SHELTERED = 90;
const BOARDED = 260;
/** Metres from the middle of its track or lane a vehicle needs, and a hand more. */
const CLEAR = 1.9;

type Side = { lane: Pt; dir: Pt; out: Pt };
const place = ({ lane, dir, out }: Side, along: number, across: number): Pt => [
	lane[0] + dir[0] * along + out[0] * across,
	lane[1] + dir[1] * along + out[1] * across
];

type Spot = { along: number; across: number; cost: number; at: Pt };

/**
 * The best place for the post: near the surveyed point, a step behind the kerb. Between the lane and
 * that point other lanes may lie, so the last kerb before the post counts. Where the map knows no
 * kerb, as at a bus station, any place clear of the bus will do. `tight` is for a pavement a metre
 * wide between kerb and wall: the post stands at the wall and its plate looks along the street.
 */
function postAt(
	patch: Patch,
	side: Side,
	told: { along: number; across: number },
	tight = false
): Spot | null {
	const [step, foot, plate] = tight ? [0.3, 0.15, 0] : [0.5, 0.3, 0.75];
	let best: Spot | null = null;
	const most = Math.max(told.across + 7, 14);
	for (let a = -26; a <= 26; a += 0.5) {
		const along = told.along + a;
		let road = -1;
		for (let across = 0; across <= most; across += 0.2) {
			if (patch.at(...place(side, along, across)) === FLOOR.road) road = across;
			const back = road < 0 ? across - CLEAR : across - road - 0.2;
			if (across < CLEAR || back < step || (road >= 0 && back > 4.5)) continue;
			const at = place(side, along, across);
			const floor = patch.worst(...at, foot);
			if (floor > FLOOR.verge) continue;
			// The plate beside the post reaches this far over the pavement.
			if (patch.at(...place(side, along, across + plate)) === FLOOR.shut) continue;
			const cost =
				Math.abs(a) * 0.35 +
				Math.abs(across - told.across) * 0.9 +
				(road < 0 ? 3 : (back - step) * 1.2) +
				(floor === FLOOR.verge ? 4 : 0);
			if (!best || cost < best.cost) best = { along, across, cost, at };
		}
	}
	return best;
}

/** Whether a thing so long along the road and so deep fits here. */
function fits(patch: Patch, side: Side, along: number, across: number, long: number, deep: number) {
	for (let a = -long / 2; a <= long / 2 + 0.01; a += 0.35)
		for (let b = -deep / 2; b <= deep / 2 + 0.01; b += 0.25)
			if (patch.at(...place(side, along + a, across + b)) !== FLOOR.open) return false;
	return true;
}

/** A shelter behind the last car's doors, 1.6 m or more from the kerb and open towards it. */
function shelterAt(patch: Patch, side: Side, post: Spot): Pt | null {
	for (const along of [-6, -5, -7.5, -9, -11, 4, 6, -13, -16])
		for (const back of [2.1, 2.5, 3, 1.7]) {
			const [a, b] = [post.along + along, post.across + back];
			if (!fits(patch, side, a, b, 4.6, 1.9)) continue;
			// People pass in front of it or behind it.
			const front = fits(patch, side, a, b - 1.75, 4.6, 1.2);
			const behind = fits(patch, side, a, b + 1.75, 4.6, 1.2);
			if (front || behind) return place(side, a, b);
		}
	return null;
}

function boardAt(patch: Patch, side: Side, post: Spot): Pt | null {
	// A few steps ahead of the post or behind it, so that neither hides the other.
	for (const along of [3.4, 4.4, -3.4, 2.6, -2.6, 1.6, -1.6])
		for (const back of [0.1, 0.5, 1]) {
			const at = place(side, post.along + along, post.across + back);
			const reach = [0.7, 1.5].map((o) =>
				patch.at(...place(side, post.along + along, post.across + back + o))
			);
			if (patch.worst(...at, 0.45) === FLOOR.open && !reach.includes(FLOOR.shut)) return at;
		}
	return null;
}

const headingOf = ([x, z]: Pt) => Math.atan2(x, -z);

/** Looks for the road where no way of a line is known. */
function laneNear(patch: Patch, x: number, z: number): { at: Pt; dir: Pt } | null {
	for (let r = 0; r <= 14; r += 0.4)
		for (let k = 0; k < 24; k++) {
			const [c, s] = [Math.cos((k * Math.PI) / 12), Math.sin((k * Math.PI) / 12)];
			if (patch.worst(x + c * r, z + s * r, 1) !== FLOOR.road) continue;
			// Traffic keeps right: with the road on the left hand it comes from behind.
			return { at: [x + c * (r + 1), z + s * (r + 1)], dir: r ? [-s, c] : [1, 0] };
		}
	return null;
}

/**
 * A bus station can be one paved place without a road in it: then the way of the line that stops at
 * the next post is the best there is to know. Two timetables may name one place differently.
 */
function laneBeside(signs: Sign[], { x, z }: Sign): Sign['lane'] {
	const far = (s: Sign) => Math.hypot(s.x - x, s.z - z);
	const known = signs.filter((s) => s.lane && far(s) < BESIDE);
	return known.length ? known.reduce((a, b) => (far(b) < far(a) ? b : a)).lane : null;
}

function standOf(ground: Ground, signs: Sign[], ids: number[]): Stand | null {
	const main = ids.map((i) => signs[i]!).reduce((a, b) => (b.runs > a.runs ? b : a));
	const patch = new Patch(ground, main.x, main.z);
	const lane =
		ids.map((i) => signs[i]!.lane).find((l) => l) ??
		laneNear(patch, main.x, main.z) ??
		laneBeside(signs, main);
	if (!lane) return null;
	const { at, dir } = lane;
	const [dx, dz] = [main.x - at[0], main.z - at[1]];
	const right: Pt = [-dir[1], dir[0]];
	const across = dx * right[0] + dz * right[1];
	const along = dx * dir[0] + dz * dir[1];
	// Trams and buses here open their doors on the right only, so that is the side one waits on. The
	// other is asked only where there is no ground at all.
	const [rightward, leftward] = [right, [-right[0], -right[1]] as Pt].map((out, k) => {
		const side: Side = { lane: at, dir, out };
		const told = { along, across: Math.max(k ? -across : across, 1.5) };
		const post = postAt(patch, side, told) ?? postAt(patch, side, told, true);
		return post && { side, post };
	});
	const found = rightward ?? leftward;
	if (!found) return null;
	const { side, post } = found;
	patch.shut(...post.at, 0.6);
	const runs = ids.reduce((n, i) => n + signs[i]!.runs, 0);
	const lines = Math.max(...ids.map((i) => signs[i]!.lines));
	const shelter = runs >= SHELTERED ? shelterAt(patch, side, post) : null;
	if (shelter)
		for (const a of [-1.6, 0, 1.6])
			patch.shut(shelter[0] + dir[0] * a, shelter[1] + dir[1] * a, 1.3);
	const board = runs >= BOARDED || lines > 3 ? boardAt(patch, side, post) : null;
	const left = side.out !== right;
	return {
		signs: ids,
		x: post.at[0],
		z: post.at[1],
		heading: headingOf(dir),
		left,
		shelter,
		board
	};
}

/** The next stop finds this one standing here. */
function stand(ground: Ground, { x, z, heading, shelter, board }: Stand): void {
	ground.props.push({ x, z, r: 0.6 });
	if (board) ground.props.push({ x: board[0], z: board[1], r: 0.5 });
	if (!shelter) return;
	const [dx, dz] = [Math.sin(heading), -Math.cos(heading)];
	for (const a of [-1.6, 0, 1.6])
		ground.props.push({ x: shelter[0] + dx * a, z: shelter[1] + dz * a, r: 1.2 });
}

const sameWay = (a: Sign, b: Sign) =>
	!a.lane || !b.lane || a.lane.dir[0] * b.lane.dir[0] + a.lane.dir[1] * b.lane.dir[1] > 0.6;

/** One stand for every place where trams or buses stop; what finds no room is named. */
export function placeStands(ground: Ground, signs: Sign[]): { stands: Stand[]; lost: string[] } {
	const groups: number[][] = [];
	const order = signs.map((_, i) => i).sort((a, b) => signs[b]!.runs - signs[a]!.runs || a - b);
	for (const i of order) {
		const s = signs[i]!;
		const group = groups.find((g) => {
			const first = signs[g[0]!]!;
			const near = Math.hypot(first.x - s.x, first.z - s.z) < SHARED;
			return first.name === s.name && near && sameWay(first, s);
		});
		if (group) group.push(i);
		else groups.push([i]);
	}
	const lost: string[] = [];
	const stands = groups.flatMap((ids) => {
		const found = standOf(ground, signs, ids);
		if (!found) lost.push(signs[ids[0]!]!.name);
		else stand(ground, found);
		return found ? [found] : [];
	});
	return { stands, lost };
}
