// Neighbours visit each other over open ground. Every step wears it a little, worn ground is
// easier to walk, so people drift onto each other's tracks. Nobody plans the streets.
import { crowding, move, person } from './actor';
import { clamp, ease, far, H, random, ring, scatter, STEP, W } from './engine';
import type { Dot, Person, Rand, Sim } from './engine';

const CELL = 20;
const COLS = Math.ceil(W / CELL) + 1;
const ROWS = Math.ceil(H / CELL) + 1;
const LIGHT = 12.6;

type Visitor = Person & { to: number; rest: number };

/** The ground: how worn each spot is. */
function ground() {
	const worn = new Float32Array(COLS * ROWS);
	const cell = (x: number, y: number) =>
		clamp(Math.round(y / CELL), 0, ROWS - 1) * COLS + clamp(Math.round(x / CELL), 0, COLS - 1);
	return {
		tread(x: number, y: number) {
			const i = cell(x, y);
			worn[i] = Math.min(1, worn[i]! + STEP * 0.85);
		},
		at: (x: number, y: number) => worn[cell(x, y)]!,
		heal() {
			for (let i = 0; i < worn.length; i++) worn[i]! *= 1 - STEP * 0.07;
		},
		dots(light: (x: number, y: number) => number): Dot[] {
			const out: Dot[] = [];
			worn.forEach((v, i) => {
				if (v < 0.1) return;
				const x = (i % COLS) * CELL;
				const y = Math.floor(i / COLS) * CELL;
				const lit = v > 0.3 ? light(x, y) : 0;
				out.push({ x, y, r: 1.5 + 5 * v + 1.5 * lit, ink: lit > 0.5 ? 'sun' : 'pale' });
			});
			return out;
		}
	};
}
type Ground = ReturnType<typeof ground>;

function next(rand: Rand, from: number, homes: number) {
	return (from + 1 + Math.floor(rand() * (homes - 1))) % homes;
}

/** Three looks ahead, left, straight and right: lean to where others have walked. */
function step(p: Visitor, to: { x: number; y: number }, land: Ground, crowd: Person[]) {
	const goal = Math.atan2(to.y - p.y, to.x - p.x);
	let x = Math.cos(goal) * 0.8;
	let y = Math.sin(goal) * 0.8;
	for (const off of [-0.75, -0.35, 0, 0.35, 0.75]) {
		const a = goal + off;
		for (const d of [35, 70]) {
			const v = land.at(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
			x += Math.cos(a) * v * 0.75;
			y += Math.sin(a) * v * 0.75;
		}
	}
	const n = Math.hypot(x, y) || 1;
	const push = crowding(p, crowd, 34);
	move(p, (x / n) * 215 + push.x * 110, (y / n) * 215 + push.y * 110, 6);
	land.tread(p.x, p.y);
}

export function paths(seed: number): Sim {
	const rand = random(seed);
	const homes = scatter(rand, 7, [170, 150, W - 170, H - 150]);
	const walls = homes.flatMap((h) => ring(h.x, h.y, 124, 124, 62, 28));
	const land = ground();
	const people: Visitor[] = Array.from({ length: 63 }, (_, i) => {
		const at = i % homes.length;
		const home = homes[at]!;
		return {
			...person(rand, home.x + (rand() - 0.5) * 60, home.y + (rand() - 0.5) * 60),
			r: 12,
			to: next(rand, at, homes.length),
			rest: rand() * 2.6
		};
	});
	let now = 0;
	const light = (x: number, y: number) =>
		ease(now, LIGHT, LIGHT + 0.6) &&
		ease((now - LIGHT) * 620 - Math.min(...homes.map((h) => far(h, { x, y }))), 0, 80);

	return {
		step(t) {
			now = t;
			land.heal();
			for (const p of people) {
				const to = homes[p.to]!;
				if (t < p.rest) move(p, 0, 0);
				else if (far(p, to) > 42) step(p, to, land, people);
				else {
					p.to = next(rand, p.to, homes.length);
					p.rest = t + 0.2 + rand() * 0.7;
				}
			}
		},
		frame: () => ({
			under: [
				...land.dots(light),
				...walls.map((d): Dot => ({ ...d, r: 6, ink: 'ink' })),
				...homes.map((h): Dot => ({ ...h, r: 13 * ease(now, LIGHT, LIGHT + 0.5), ink: 'sun' }))
			],
			people,
			over: []
		})
	};
}
