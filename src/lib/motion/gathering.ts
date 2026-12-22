// Strangers cross a square. One stops and calls; whoever is near hears it, turns, and calls on.
// Each finds a free place, and the places are the star of the logo.
import { look, move, person, walk } from './actor';
import { CENTRE, between, doorstep, ease, far, H, mix, random, scatter, STEP, W } from './engine';
import type { Person, Sim } from './engine';
import { DISC, STAR } from './star';

type Walker = Person & { heard: number; spot: number; goal: { x: number; y: number } };
const CALL = 2.6;
const HEARS = 250;
const LAND = 10.4;

export function gathering(seed: number): Sim {
	const rand = random(seed);
	const starts = scatter(rand, STAR.length, [80, 80, W - 80, H - 80]);
	const people: Walker[] = starts.map((p) => ({
		...person(rand, p.x, p.y),
		heard: Infinity,
		spot: -1,
		goal: doorstep(rand, -80)
	}));
	const caller = people.reduce((a, b) => (far(a, CENTRE) < far(b, CENTRE) ? a : b));
	const free = new Set(STAR.keys());
	const place = (i: number) => ({ x: W / 2 + STAR[i]![0], y: H / 2 + STAR[i]![1] });
	let now = 0;

	/** Take the free place that is nearest, the inner ones first. */
	function choose(p: Walker) {
		const cost = (i: number) => far(p, place(i)) + Math.hypot(STAR[i]![0], STAR[i]![1]);
		p.spot = [...free].reduce((a, b) => (cost(b) < cost(a) ? b : a));
		free.delete(p.spot);
	}
	function listen(p: Walker) {
		if (p.heard < Infinity) return;
		const calls = (o: Walker) => now > o.heard + 0.25 && far(o, p) < HEARS;
		if (people.some(calls) || now > 6) p.heard = now + between(rand, 0, 0.35);
	}
	function wander(p: Walker) {
		if (walk(p, p.goal, { speed: 105, crowd: people }) < 40) p.goal = doorstep(rand, -80);
	}
	function join(p: Walker) {
		if (p.spot < 0) choose(p);
		const to = place(p.spot);
		const left = far(p, to);
		walk(p, to, { speed: 185, crowd: left > 90 ? people : [] });
		if (left < 60) p.tuck = Math.min(1, p.tuck + STEP * 1.6);
		// nobody is left behind: the last steps are taken for them
		const k = ease(now, LAND - 1.2, LAND);
		p.x = mix(p.x, to.x, k * k);
		p.y = mix(p.y, to.y, k * k);
		p.r = mix(17, STAR[p.spot]![2], p.tuck * ease(now, LAND - 1.6, LAND));
	}
	const disc = () => DISC * ease(now, LAND, LAND + 1.3);

	return {
		step(t) {
			now = t;
			if (t > 1.5 && caller.heard === Infinity) {
				caller.spot = 0;
				free.delete(0);
				if (walk(caller, CENTRE, { speed: 200 }) < 8 || t > CALL) caller.heard = t;
				return people.forEach((p) => p !== caller && wander(p));
			}
			for (const p of people) {
				listen(p);
				if (now > p.heard) join(p);
				else if (p.heard < Infinity) {
					move(p, 0, 0);
					look(p, Math.atan2(caller.y - p.y, caller.x - p.x));
				} else wander(p);
				if (far(p, CENTRE) < disc() - 10) p.ink = 'sun';
			}
		},
		frame: () => ({
			under: [
				{ ...CENTRE, r: disc(), ink: 'ink' },
				...people
					.filter((p) => now > p.heard && now < p.heard + 0.8)
					.map((p) => ({
						x: p.x,
						y: p.y,
						r: 20 + (now - p.heard) * 110,
						ink: 'sun' as const,
						alpha: 0.3 * (1 - (now - p.heard) / 0.8)
					}))
			],
			people,
			over: []
		})
	};
}
