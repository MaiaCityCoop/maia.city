// A table for one. Someone comes, the others move their chairs, and the table grows with every
// guest. When all sit, the light goes round from hand to hand and stays on every plate.
import { look, person, walk } from './actor';
import { CENTRE, between, clamp, doorstep, ease, far, H, random, TAU, turn, W } from './engine';
import type { Dot, Person, Sim } from './engine';

type Guest = Person & { comes: number; angle: number; seat: number; sits: boolean };
const SERVED = 8.6;
const ROUND = 2.6;

export function table(seed: number): Sim {
	const rand = random(seed);
	const count = 18 + Math.floor(rand() * 5);
	const guests: Guest[] = Array.from({ length: count }, (_, i) => {
		const at = i ? doorstep(rand) : { x: W / 2 - 110, y: H / 2 };
		const angle = Math.atan2(at.y - H / 2, at.x - W / 2);
		const comes = i ? 1.3 + (i / count) * 4.4 + between(rand, 0, 0.3) : 0;
		return { ...person(rand, at.x, at.y), comes, angle, seat: angle, sits: i === 0 };
	});
	let size = 110;
	let now = 0;

	const here = () => guests.filter((g) => now >= g.comes);
	/** Everyone at the table, spread evenly in the order they came around it. */
	function settle(at: Guest[]) {
		const round = [...at].sort((a, b) => a.angle - b.angle);
		const first = round[0]!;
		round.forEach((g, i) => {
			const want = first.seat + (i / round.length) * TAU;
			g.seat += turn(g.seat, want) * 0.05;
		});
		size += (Math.max(110, (round.length * 84) / TAU) - size) * 0.04;
	}
	const chair = (g: Guest) => ({
		x: CENTRE.x + size * Math.cos(g.seat),
		y: CENTRE.y + size * Math.sin(g.seat)
	});
	function sit(g: Guest, crowd: Guest[]) {
		const to = chair(g);
		const close = far(g, to) < 80;
		walk(g, to, { speed: 330, crowd: close ? [] : crowd, slow: g.sits ? 14 : 50 });
		if (far(g, to) < 26) g.sits = true;
		if (g.sits) look(g, Math.atan2(CENTRE.y - g.y, CENTRE.x - g.x), 14);
	}
	/** How far the light has gone round: 0 to the number of guests. */
	const served = () => clamp((now - SERVED) / ROUND, 0, 1) * count;
	function plates(): Dot[] {
		const round = [...guests].sort((a, b) => a.angle - b.angle);
		return round
			.filter((g) => g.sits)
			.map((g) => {
				const lit = round.indexOf(g) < served();
				const d = size - 46;
				return {
					x: CENTRE.x + d * Math.cos(g.seat),
					y: CENTRE.y + d * Math.sin(g.seat),
					r: lit ? 11 : 6,
					ink: lit ? ('sun' as const) : ('pale' as const)
				};
			});
	}

	return {
		step(t) {
			now = t;
			const at = here();
			settle(at);
			for (const g of at) sit(g, at);
		},
		frame: () => ({
			under: [
				{ ...CENTRE, r: size - 22, ink: 'ink' },
				{ ...CENTRE, r: (size - 96) * ease(now, SERVED + ROUND, 12.6), ink: 'ink-lift' },
				...plates()
			],
			people: guests,
			over: []
		})
	};
}
