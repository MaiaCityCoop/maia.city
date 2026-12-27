// Who is at the lake and where: on the benches the map shows, at the water's edge where the path
// comes near it, and on the way round. Nobody is spread evenly; people stand where there is
// something to see. The places come from the map, who sits there is chosen.
import { type Person, someone } from '../../../people/crowd';
import type { Loop } from '../../../people/loops';
import { chance } from '../../../people/random';
import type { Look } from '../../../people/wardrobe';
import { JOG, MOVE } from './moves';
import { passing } from './passing';
import type { Lane } from './round';

export type Shore = {
	toBank: (x: number, z: number) => number;
	benches: readonly { x: number; z: number; turn: number }[];
};
/** A person, and what is changed about their looks afterwards. */
export type Guest = { person: Person; wears?: (look: Look) => void };

const HOLD = { phone: 'phone', photo: 'photo', carry: 'carry', pockets: 'pockets' } as const;

/** Lanes round the lake; even ones go with the sun, odd ones against it. All on foot in one
 * direction go at one pace, so nobody walks through who is before them. */
export const LANES: readonly Lane[] = [
	{ name: 'joggers', pace: JOG.pace },
	{ name: 'joggers back', pace: 2.08 },
	{ name: 'walkers', pace: 1.3 },
	{ name: 'walkers back', pace: 1.26 },
	{ name: 'strollers', pace: 1.3 },
	{ name: 'strollers back', pace: 1.26 }
];

/** Where bread is thrown, whatever the sign says; the ducks know these places too. */
export const FEEDERS = [
	[1412, -2474],
	[1605, -2368],
	[1652, -2528]
] as const;

/** The point `off` metres from the water (on land if positive) near a place, looking out over it. */
export function atBank(
	{ toBank }: Shore,
	x: number,
	z: number,
	off: number
): { x: number; z: number; heading: number } {
	let [gx, gz] = [0, 0];
	for (let i = 0; i < 12; i++) {
		gx = (toBank(x + 0.6, z) - toBank(x - 0.6, z)) / 1.2;
		gz = (toBank(x, z + 0.6) - toBank(x, z - 0.6)) / 1.2;
		const l = Math.hypot(gx, gz) || 1;
		const far = off - toBank(x, z);
		x += (gx / l) * far;
		z += (gz / l) * far;
	}
	return { x, z, heading: Math.atan2(-gx, gz) };
}

const sporty = (look: Look, seed: number): void => {
	const cap = chance(seed, 61) < 0.25;
	look.pieces = ['shirt', chance(seed, 62) < 0.6 ? 'shorts' : 'tights', 'short', 'head'];
	look.pieces.push(cap ? 'hair-cap' : chance(seed, 63) < 0.5 ? 'hair-bun' : 'hair-short');
	look.colours[2] = [0xe4572e, 0x1f6f8b, 0xd9e021, 0x2b2d42, 0xf2f2f2][
		Math.floor(chance(seed, 64) * 5)
	]!;
	look.colours[3] = [0x15171c, 0x22252d, 0x2a3040][Math.floor(chance(seed, 65) * 3)]!;
	look.colours[4] = [0xf2f2f0, 0xff6b35, 0x3fa7d6][Math.floor(chance(seed, 66) * 3)]!;
	look.picture = 'shorts';
	look.right = look.left = -1;
	look.girth = Math.min(look.girth, 1);
	look.shade = 'shade';
};

function onTheWay(loops: readonly Loop[]): Guest[] {
	const out: Guest[] = [];
	loops.forEach((loop, l) => {
		const long = loop.count * loop.step;
		const runs = loop.name.startsWith('joggers');
		const many = runs ? 9 : 14;
		let at = chance(l, 81) * 40;
		for (let n = 0; n < many; n++) {
			const seed = 70000 + l * 100 + n;
			at += (long / many) * (0.25 + 1.5 * chance(seed, 82));
			const base = { loop, start: at, place: 'park' as const, rank: chance(seed, 83) };
			const one = (more: Partial<Person>, k = 0) => someone(seed * 8 + k, { ...base, ...more });
			if (runs) {
				const wears = (look: Look) => sporty(look, seed);
				out.push({ person: one({ side: 0.7 }), wears });
				// Some run in twos and talk.
				if (chance(seed, 84) < 0.35)
					out.push({
						person: one({ side: 0.05, start: at + 0.2 }, 1),
						wears: (k) => sporty(k, seed + 50)
					});
				continue;
			}
			const kind = chance(seed, 85);
			if (kind < 0.42) {
				out.push(
					{ person: one({ side: 0.95 }) },
					{ person: one({ side: 0.33, start: at + 0.12 }, 1) }
				);
				if (kind < 0.1) out.push({ person: one({ kind: 'child', side: 0.6, start: at + 1.1 }, 2) });
			} else if (kind < 0.62)
				out.push(
					{ person: one({ side: 0.6, arms: HOLD.carry }) },
					{ person: one({ kind: 'dog', side: 1.15, start: at + 0.5 }, 1) }
				);
			else if (kind < 0.72) out.push({ person: one({ kind: 'pram', arms: 'push', side: 0.7 }) });
			else out.push({ person: one({ side: 0.7 }) });
		}
	});
	return out;
}

/** Two on the bench, turned a little to each other; one alone with a book; an old man resting. */
function onBenches({ benches }: Shore): Guest[] {
	const out: Guest[] = [];
	const sits = (
		bench: Shore['benches'][number],
		off: number,
		seed: number,
		more: Partial<Person>
	) => {
		const { x, z, turn } = bench;
		return someone(seed, {
			...{ x: x + Math.cos(turn) * off, z: z + Math.sin(turn) * off, heading: turn },
			...{ doing: 'sit', seated: true, place: 'park', rank: 0.12 },
			...more
		});
	};
	const near = (x: number, z: number, n: number) =>
		[...benches].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[n]!;
	const book = (look: Look) => void look.pieces.push('book');
	const pair = (b: Shore['benches'][number], seed: number) =>
		out.push(
			{ person: sits(b, -0.27, seed, { heading: b.turn + 0.14 }) },
			{ person: sits(b, 0.27, seed + 1, { heading: b.turn - 0.16 }) }
		);
	pair(near(1405.7, -2464.4, 0), 80010);
	out.push({ person: sits(near(1402, -2472, 0), 0.4, 80023, { doing: MOVE.read }), wears: book });
	benches.forEach((b, i) => {
		const seed = 81000 + i * 10;
		const what = chance(seed, 86);
		if (Math.hypot(b.x - 1404, b.z + 2468) < 12 || what > 0.52) return;
		const rank = chance(seed, 87);
		if (what < 0.2) {
			out.push(
				{ person: sits(b, -0.3, seed, { heading: b.turn + 0.12, rank }) },
				{ person: sits(b, 0.3, seed + 1, { heading: b.turn - 0.12, rank }) }
			);
		} else if (what < 0.36) {
			const person = sits(b, 0.45 * (chance(seed, 88) - 0.5), seed, { doing: MOVE.read, rank });
			out.push({ person, wears: book });
		} else out.push({ person: sits(b, 0.4, seed, { rank, arms: what > 0.45 ? HOLD.phone : '' }) });
	});
	return out;
}

/** At the edge: the forbidden bread, children, the dog, somebody with a camera. */
function atTheEdge(shore: Shore): Guest[] {
	const out: Guest[] = [];
	const add = (
		seed: number,
		x: number,
		z: number,
		off: number,
		more: Partial<Person>,
		turn = 0
	) => {
		const spot = atBank(shore, x, z, off);
		const person = someone(seed, {
			...{ ...spot, heading: spot.heading + turn, place: 'park', rank: 0.1 },
			...more
		});
		out.push({ person });
		return out[out.length - 1]!;
	};
	const kid = { kind: 'child', seated: true } as const;
	const gives = (look: Look) => {
		look.pieces.push('bread');
		look.colours[7] = 0xc9a77a;
		look.picture = 'talkLight';
	};
	// She has done this for twenty years, whatever the sign says; a boy stands by and hopes.
	FEEDERS.forEach(([x, z], n) => {
		add(90000 + n * 20, x, z, 0.75, { doing: MOVE.feed }).wears = gives;
		add(90001 + n * 20, x + 1, z - 1.1, 0.6, { ...kid, doing: 'stand' }, 0.3);
	});
	for (const [n, x, z] of [
		[0, 1437, -2394],
		[1, 1630, -2392],
		[2, 1655, -2622]
	] as const) {
		const seed = 90100 + n * 20;
		add(seed, x, z, 0.3, { ...kid, doing: MOVE.crouch }).wears = (look) =>
			void look.pieces.push('stick');
		add(seed + 1, x + 0.9, z - 0.9, 0.55, { ...kid, doing: 'stand' }, 0.5);
		add(
			seed + 2,
			x + 0.4,
			z + 0.6,
			2.3,
			{ arms: n ? HOLD.phone : HOLD.pockets, doing: 'stand' },
			-0.2
		);
	}
	// The dog has seen the ducks. Whoever holds the lead has seen the dog.
	for (const [n, x, z] of [
		[0, 1404, -2492],
		[1, 1577, -2352]
	] as const) {
		add(90200 + n * 20, x, z, 0.55, { kind: 'dog', doing: MOVE.dogEager });
		add(90201 + n * 20, x + 0.3, z + 0.3, 1.9, { arms: HOLD.carry }, 0.1);
	}
	for (const [n, x, z, turn] of [
		[0, 1400, -2505, 0.4],
		[1, 1618, -2378, -0.5],
		[2, 1657, -2552, 0.2]
	] as const)
		add(90300 + n * 20, x, z, 1.1, { arms: HOLD.photo }, turn);
	// Two who came to talk and look at the water while they do.
	for (const [n, x, z] of [
		[0, 1420, -2438],
		[1, 1625, -2385],
		[2, 1660, -2610]
	] as const) {
		add(90400 + n * 20, x, z, 3.4, { doing: 'talk' }, 0.9);
		add(90401 + n * 20, x + 0.75, z - 0.75, 3.4, { doing: 'talk' }, -1.1);
	}
	return out;
}

export const guests = (shore: Shore, loops: readonly Loop[]): Guest[] => [
	...passing(onTheWay(loops)),
	...onBenches(shore),
	...atTheEdge(shore)
];
