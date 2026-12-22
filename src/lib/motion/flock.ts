// Hundreds of small dots fly as one: each keeps its distance, flies as its neighbours fly and
// stays near them. A person walks into it, afraid; the swarm parts, turns, and circles them.
import { look, person, walk } from './actor';
import { CENTRE, between, ease, far, H, mix, random, STEP, TAU, W } from './engine';
import type { Dot, Rand, Sim } from './engine';

type Bird = { x: number; y: number; vx: number; vy: number; lane: number; slot: number };
const LANES = [
	{ r: 130, n: 60, turn: 0.55 },
	{ r: 185, n: 86, turn: -0.42 },
	{ r: 240, n: 112, turn: 0.34 },
	{ r: 295, n: 138, turn: -0.28 }
];
const SEES = 46;
const TURNS = 6.4;

/** A place in the round cloud they start in. */
function nest(rand: Rand) {
	const a = rand() * TAU;
	const d = 290 * Math.sqrt(rand());
	return { x: W * 0.32 + d * Math.cos(a), y: H / 2 + d * Math.sin(a) };
}

function hatch(rand: Rand): Bird[] {
	const angle = rand() * TAU;
	return LANES.flatMap((lane, l) =>
		Array.from({ length: lane.n }, (_, i) => ({
			...nest(rand),
			vx: Math.cos(angle) * 200,
			vy: Math.sin(angle) * 200,
			lane: l,
			slot: (i / lane.n) * TAU
		}))
	);
}

/** Who is near whom, by squares of the world: every bird only looks into the nine around it. */
function near(birds: Bird[]) {
	const squares = new Map<number, Bird[]>();
	const key = (x: number, y: number) => Math.floor(x / SEES) * 1000 + Math.floor(y / SEES);
	for (const b of birds) {
		const k = key(b.x, b.y);
		const list = squares.get(k);
		if (list) list.push(b);
		else squares.set(k, [b]);
	}
	return (b: Bird) => {
		const out: Bird[] = [];
		for (const dx of [-SEES, 0, SEES])
			for (const dy of [-SEES, 0, SEES]) out.push(...(squares.get(key(b.x + dx, b.y + dy)) ?? []));
		return out;
	};
}

/** The three rules of a flock, as one push. */
function rules(b: Bird, around: Bird[]) {
	let [n, ax, ay, cx, cy, sx, sy] = [0, 0, 0, 0, 0, 0, 0];
	for (const o of around) {
		const dx = b.x - o.x;
		const dy = b.y - o.y;
		const d2 = dx * dx + dy * dy;
		if (o === b || d2 > SEES * SEES) continue;
		n++;
		ax += o.vx;
		ay += o.vy;
		cx += o.x;
		cy += o.y;
		if (d2 < 484) {
			sx += dx / (d2 + 20);
			sy += dy / (d2 + 20);
		}
	}
	if (!n) return { x: 0, y: 0 };
	return {
		x: (ax / n - b.vx) * 1.6 + (cx / n - b.x) * 1.8 + sx * 2600,
		y: (ay / n - b.vy) * 1.6 + (cy / n - b.y) * 1.8 + sy * 2600
	};
}

export function flock(seed: number): Sim {
	const rand = random(seed);
	const birds = hatch(rand);
	const sway = between(rand, 0, TAU);
	const from = rand() < 0.5 ? -50 : H + 50;
	const human = person(rand, between(rand, W * 0.6, W * 0.8), from);
	let now = 0;

	/** Where the whole flock is drawn to while it flies free. */
	const lure = () => ({
		x: W / 2 + 480 * Math.cos(now * 0.95 + sway),
		y: H / 2 + 250 * Math.sin(now * 1.5 + sway)
	});
	function fly(b: Bird, push: { x: number; y: number }, home: number) {
		const l = lure();
		const lane = LANES[b.lane]!;
		const a = b.slot + now * lane.turn;
		// the rings breathe, and a wave runs around them
		const r = lane.r + 13 * Math.sin(now * 1.7 - b.lane * 0.8) + 4 * Math.sin(a * 12 + now * 3);
		const to = { x: human.x + r * Math.cos(a), y: human.y + r * Math.sin(a) };
		// away from the person, the more the nearer
		const d = Math.max(1, far(b, human));
		const shy = d < 120 ? ((120 - d) / 120) * 2600 * (1 - home) : 0;
		const free = 1 - home;
		b.vx += (push.x * free + (l.x - b.x) * 0.9 * free + (shy * (b.x - human.x)) / d) * STEP;
		b.vy += (push.y * free + (l.y - b.y) * 0.9 * free + (shy * (b.y - human.y)) / d) * STEP;
		b.vx = mix(b.vx, (to.x - b.x) * 3.2, home * home * 0.08);
		b.vy = mix(b.vy, (to.y - b.y) * 3.2, home * home * 0.08);
		const speed = Math.hypot(b.vx, b.vy) || 1;
		const most = 330 + 160 * home;
		const pace = speed > most ? most / speed : speed < 150 && !home ? 150 / speed : 1;
		b.vx *= pace;
		b.vy *= pace;
		b.x += b.vx * STEP;
		b.y += b.vy * STEP;
	}

	return {
		step(t) {
			now = t;
			const home = ease(t, TURNS, TURNS + 3.6);
			if (t > 1.6) walk(human, CENTRE, { speed: 150 * (1 - 0.4 * ease(t, 3, 5)), slow: 60 });
			if (far(human, CENTRE) < 30) look(human, now * 0.6, 3);
			if (home > 0.7) human.holds = 'sun';
			const around = home < 1 ? near(birds) : () => [];
			const pushes = birds.map((b) => rules(b, around(b)));
			birds.forEach((b, i) => fly(b, pushes[i]!, home));
		},
		frame: () => ({
			under: [],
			people: [human],
			over: birds.map(
				(b): Dot => ({
					x: b.x,
					y: b.y,
					r: 5.5,
					ink: b.lane === 1 ? 'sun' : b.lane === 3 ? 'leaf' : 'ink'
				})
			)
		})
	};
}
