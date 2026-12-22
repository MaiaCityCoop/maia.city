// One person has an idea. Giving it away does not cost it: both have it now, and both look for
// the next one who has not heard. When all have it, they hold it up, and it is a ring.
import { look, person, stand, walk } from './actor';
import { CENTRE, between, ease, far, H, mix, random, scatter, TAU, W } from './engine';
import type { Person, Sim } from './engine';

type Carrier = Person & { to: Carrier | null; taken: boolean; busy: number; ring: number };
const CROWD = 64;
const LIFT = 9.4;

export function spark(seed: number): Sim {
	const rand = random(seed);
	const people: Carrier[] = scatter(rand, CROWD, [210, 130, W - 210, H - 130]).map((p) => ({
		...person(rand, p.x, p.y),
		to: null,
		taken: false,
		busy: 0,
		ring: 0
	}));
	const first = people[Math.floor(rand() * CROWD)]!;
	first.holds = 'sun';
	first.taken = true;
	first.busy = 1.4;
	let now = 0;

	const give = (p: Carrier, to: Carrier) => {
		to.holds = 'sun';
		p.busy = to.busy = now + between(rand, 0.12, 0.35);
		p.to = null;
	};
	function carry(p: Carrier) {
		if (now < p.busy) return stand(p, people);
		if (!p.to) {
			const open = people.filter((o) => !o.taken);
			if (!open.length) return stand(p, people);
			p.to = open.reduce((a, b) => (far(p, b) < far(p, a) ? b : a));
			p.to.taken = true;
		}
		const speed = 230 + 60 * ease(now, 5, 8);
		if (walk(p, p.to, { speed, crowd: people.filter((o) => o !== p.to), slow: 20 }) < 44)
			give(p, p.to);
	}
	function wait(p: Carrier) {
		stand(p, people);
		const near = people.find((o) => o.to === p);
		if (near) look(p, Math.atan2(near.y - p.y, near.x - p.x));
	}
	/** Who stands where in the ring: by the angle they already have, so no two sparks cross. */
	function order() {
		const angle = (p: Person) => Math.atan2(p.y - CENTRE.y, p.x - CENTRE.x);
		[...people].sort((a, b) => angle(a) - angle(b)).forEach((p, i) => (p.ring = i));
	}
	/** Where each stands at the end: two rows around the square, looking in. */
	const around = (p: Carrier) => {
		const a = -Math.PI + (p.ring / CROWD) * TAU;
		const d = p.ring % 2 ? 325 : 265;
		return { x: CENTRE.x + d * Math.cos(a), y: CENTRE.y + d * Math.sin(a) };
	};
	const lifted = () => {
		const k = ease(now, LIFT, LIFT + 1.5);
		return people.map((p) => {
			const a = -Math.PI + (p.ring / CROWD) * TAU + ease(now, LIFT, LIFT + 3) * 0.5;
			return {
				x: mix(p.x + Math.cos(p.face) * 20, CENTRE.x + 405 * Math.cos(a), k),
				y: mix(p.y + Math.sin(p.face) * 20, CENTRE.y + 405 * Math.sin(a), k),
				r: mix(8, 11, k),
				ink: 'sun' as const
			};
		});
	};

	return {
		step(t) {
			now = t;
			if (t >= LIFT) {
				if (people.some((p) => p.holds)) order();
				for (const p of people) {
					p.holds = null;
					walk(p, around(p), { speed: 360, crowd: people, reach: 34, slow: 90 });
					if (far(p, around(p)) < 30) look(p, Math.atan2(CENTRE.y - p.y, CENTRE.x - p.x));
				}
				return;
			}
			for (const p of people)
				if (p.holds) carry(p);
				else wait(p);
		},
		frame: () => ({ under: [], people, over: now >= LIFT ? lifted() : [] })
	};
}
