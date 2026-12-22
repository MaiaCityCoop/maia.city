// A heap of dots on a square, and people who carry them away one by one. Nobody has the plan:
// each takes the next free place at the house that needs a hand most. Houses are the brand's ring.
import { look, person, stand, walk } from './actor';
import { CENTRE, between, ease, far, H, random, ring, scatter, TAU, W } from './engine';
import type { Dot, Person, Sim } from './engine';

type Place = { x: number; y: number; state: 'open' | 'claimed' | 'laid' };
type House = { x: number; y: number; places: Place[]; done: number };
type Builder = Person & { job: Place | null; home: House; seat: { x: number; y: number } };
const BUILDERS = 36;
const LOTS = [
	[270, 210],
	[800, 165],
	[1330, 210],
	[270, 690],
	[800, 735],
	[1330, 690]
] as const;

/** A heap: dots packed in a sunflower, the outermost taken first. */
const heap = (n: number, r: number): Dot[] =>
	Array.from({ length: n }, (_, i) => {
		const a = i * 2.39996;
		const d = r * Math.sqrt(i + 0.5);
		return { x: W / 2 + d * Math.cos(a), y: H / 2 + d * Math.sin(a), r: 7, ink: 'ink' };
	});

export function raising(seed: number): Sim {
	const rand = random(seed);
	const houses: House[] = LOTS.map(([x, y], i) => {
		const w = between(rand, 230, 330);
		const h = between(rand, 170, i % 3 === 1 ? 190 : 260);
		const at = { x: x + between(rand, -30, 30), y: y + between(rand, -20, 20) };
		const places = ring(at.x, at.y, w, h, 60, 38).map((p) => ({ ...p, state: 'open' as const }));
		// each house begins at its own corner
		const from = Math.floor(rand() * places.length);
		return { ...at, places: [...places.slice(from), ...places.slice(0, from)], done: Infinity };
	});
	const all = houses.flatMap((h) => h.places as Place[]);
	const builders: Builder[] = scatter(rand, BUILDERS, [480, 270, 1120, 630]).map((p, i) => {
		const home = houses[i % houses.length]!;
		const a = (Math.floor(i / houses.length) / 6) * TAU;
		const seat = { x: home.x + 58 * Math.cos(a), y: home.y + 44 * Math.sin(a) };
		return { ...person(rand, p.x, p.y), job: null, home, seat };
	});
	const pile = heap(all.length, 7.6);
	let taken = 0;
	let now = 0;

	const open = (h: House) => h.places.filter((p) => p.state === 'open').length;
	function claim(p: Builder) {
		const need = (h: House) => open(h) - far(p, h) / 400;
		const house = houses.reduce((a, b) => (need(b) > need(a) ? b : a));
		const place = house.places.find((s) => s.state === 'open');
		if (!place) return;
		place.state = 'claimed';
		p.job = place;
		p.holds = 'ink';
		taken++;
	}
	function lay(p: Builder, job: Place) {
		job.state = 'laid';
		p.job = null;
		p.holds = null;
		const house = houses.find((h) => h.places.includes(job))!;
		if (house.places.every((s) => s.state === 'laid')) house.done = now;
	}
	function work(p: Builder) {
		const speed = 390 + 260 * ease(now, 9, 12);
		if (p.job) {
			if (walk(p, p.job, { speed, crowd: builders, reach: 36, slow: 30 }) < 22) lay(p, p.job);
		} else if (taken < all.length) {
			if (walk(p, CENTRE, { speed, crowd: builders, reach: 36, slow: 10 }) < 95) claim(p);
		} else goHome(p);
	}
	function goHome(p: Builder) {
		const left = walk(p, p.seat, { speed: 300, crowd: far(p, p.seat) > 90 ? builders : [] });
		if (left < 20) look(p, Math.atan2(p.home.y - p.y, p.home.x - p.x), 4);
	}
	const hearth = (h: House): Dot[] => {
		const k = ease(now, h.done, h.done + 0.7);
		return k ? [{ x: h.x, y: h.y, r: 15 * k, ink: 'sun' }] : [];
	};

	return {
		step(t) {
			now = t;
			for (const p of builders)
				if (t < 0.7) stand(p, builders);
				else work(p);
		},
		frame: () => ({
			under: [
				...pile.slice(0, all.length - taken),
				...all.map(
					(s): Dot =>
						s.state === 'laid'
							? { x: s.x, y: s.y, r: 9, ink: 'leaf' }
							: { x: s.x, y: s.y, r: 3, ink: 'pale' }
				),
				...houses.flatMap(hearth)
			],
			people: builders,
			over: []
		})
	};
}
