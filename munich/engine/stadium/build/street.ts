// What one meets first: the outer wall with its gates and turnstiles, the letters over the entrance,
// ticket windows, kiosks, the stair towers behind the long stand, flags on their poles.
import { looks } from '../plan/frame';
import { GATE, type Gate, GATES, type Hut, HUTS, outerWalls } from '../plan/ground';
import { SHIRTS } from '../plan/things';
import { card, crate, type Front, front } from './front';
import { faces, frontage } from './frontage';
import type { Form, V3 } from './form';
import { cloth } from './pitchside';

export function outer(f: Form): void {
	for (const w of outerWalls()) {
		const [dx, dz] = [w.to[0] - w.from[0], w.to[1] - w.from[1]];
		const long = Math.hypot(dx, dz);
		if (long < 0.1 || faces(w)) continue;
		const [nx, nz] = [-dz / long, dx / long];
		const block = (o0: number, o1: number, y0: number, y1: number, skip = 'b') =>
			f.block(
				[w.from[0] + nx * o0, y0, w.from[1] + nz * o0],
				[dx, 0, dz],
				[nx * (o1 - o0), 0, nz * (o1 - o0)],
				y1 - y0,
				skip
			);
		f.of('wall', 0x8f8b81, 0.9);
		block(-0.19, 0.19, -0.1, 0.42);
		f.of('plaster', 0xd6cfbd, 0.9);
		block(-0.15, 0.15, 0.42, 3.12);
		f.of('wall', 0x8d8980, 0.9);
		block(-0.22, 0.22, 3.12, 3.22, '');
		// Pillars every five metres.
		const n = Math.floor(long / 5);
		f.of('plaster', 0xcbc4b1, 0.9);
		for (let i = 0; i <= n; i++) {
			const u = n ? i / n : 0.5;
			const [x, z] = [w.from[0] + dx * u, w.from[1] + dz * u];
			const [ux, uz] = [(dx / long) * 0.4, (dz / long) * 0.4];
			f.block(
				[x - ux / 2 - nx * 0.21, 0, z - uz / 2 - nz * 0.21],
				[ux, 0, uz],
				[nx * 0.42, 0, nz * 0.42],
				3.34,
				'b'
			);
		}
	}
}

/** A gate: posts, a beam with its name, a lamp, turnstiles, and wings of bars that stand open. */
export function gate(f: Form, g: Gate): void {
	const p = front(g.x, g.z, g.in + Math.PI);
	const half = g.wide / 2;
	f.of('plaster', 0xcfc8b5, 0.9);
	crate(f, p, [-half - 0.45, -half], [0, 3.5], [-0.28, 0.28]);
	crate(f, p, [half, half + 0.45], [0, 3.5], [-0.28, 0.28]);
	f.of('steel', 0x2f6296, 0.5, 0.6);
	crate(f, p, [-half, half], [GATE.high + 0.05, GATE.high + 0.75], [-0.12, 0.12], '');
	f.of('print', 0xffffff, 0.5, 0.7);
	const high = Math.min(0.55, (g.wide - 0.3) / 6);
	card(f, p, `gate ${g.name}`, 0, GATE.high + 0.4 - high / 2, 0.13, high);
	f.of('lamp', 0xffe9c4, 0.4);
	crate(f, p, [-0.5, 0.5], [GATE.high + 0.79, GATE.high + 0.87], [0.05, 0.3], '');
	if (!g.stiles) {
		// No way in for the crowd: two doors of sheet steel for players and guests.
		for (const side of [-1, 1]) {
			f.of('steel', 0x2b5a88, 0.45, 0.7);
			const [a, b] = side < 0 ? [-half + 0.02, -0.02] : [0.02, half - 0.02];
			crate(f, p, [a, b], [0.03, GATE.high], [0.12, 0.17], '');
			f.of('zinc', 0xaeb4b6, 0.3);
			crate(f, p, [side * 0.12 - 0.02, side * 0.12 + 0.02], [0.95, 1.35], [0.17, 0.22], '');
		}
		return;
	}
	// Wings of upright bars, folded back against the wall inside.
	for (const side of [-1, 1]) {
		f.of('steel', 0x35678f, 0.5, 0.9);
		const a = side * (half - 0.06);
		for (const y of [0.12, 1.2, 2.3])
			f.bar(p(a, y, -0.3), p(a, y, -0.3 - half + 0.1), [0, 1, 0], 0.05, 0.03);
		for (let o = 0.3; o < half + 0.2; o += 0.13) f.rod([p(a, 0.12, -o), p(a, 2.35, -o)], 0.011, 4);
	}
	const { wide, high: tall } = GATE.stile;
	const lane = g.stiles ? g.wide / g.stiles : 0;
	for (let i = 0; i < g.stiles; i++) {
		const a = -half + lane * (i + 0.5) + wide / 2 - 0.05;
		f.of('zinc', 0x9ba1a4, 0.35);
		crate(f, p, [a, a + 0.2], [0, tall], [-0.75, 0.35]);
		f.of('paint', 0x20262b, 0.5);
		crate(f, p, [a + 0.03, a + 0.17], [tall, tall + 0.1], [-0.1, 0.12]);
		f.of('steel', 0xaeb4b6, 0.3, 0.2);
		const hub = p(a, 0.92, -0.2);
		for (const t of [0.4, 2.5, 4.6]) {
			const [c, s] = [Math.cos(t), Math.sin(t)];
			const tip = p(a - 0.42 * Math.max(c, 0.25), 0.92 + s * 0.3, -0.2 + s * 0.2);
			f.rod([hub, tip], 0.018, 5);
		}
	}
}

/** A box with a flat roof; what is in its front depends on what it is for. */
export function hut(f: Form, h: Hut): void {
	const [fx, fz] = looks(h.face);
	const p = front(h.x + (fx * h.wide) / 2, h.z + (fz * h.wide) / 2, h.face);
	const half = h.long / 2;
	const tones = { tickets: 0x9fb9cf, kiosk: 0xd8d3c2, toilets: 0xc9c4b4, stairs: 0xb3aea2 };
	f.of(h.what === 'stairs' ? 'wall' : 'plaster', tones[h.what], 0.9);
	crate(f, p, [-half, half], [0, h.high], [-h.wide, 0]);
	f.of('zinc', 0x7f8588, 0.6);
	const eave = h.what === 'stairs' ? 0.05 : 0.3;
	crate(f, p, [-half - eave, half + eave], [h.high, h.high + 0.14], [-h.wide - eave, eave], '');
	if (h.what === 'tickets') windows(f, p, half);
	if (h.what === 'kiosk') kiosk(f, p, half, h.name.includes('north') ? 'wurst' : 'getraenke');
	if (h.what === 'toilets') doors(f, p, half);
	if (h.what === 'stairs') tower(f, p, half, h.high);
}

function windows(f: Form, p: Front, half: number): void {
	const n = Math.round((half * 2) / 1.7);
	for (let i = 0; i < n; i++) {
		const a = -half + (2 * half * (i + 0.5)) / n;
		f.of('paint', 0xe9ebe8, 0.5);
		crate(f, p, [a - 0.52, a + 0.52], [1.02, 2.02], [-0.02, 0.05], '');
		f.of('glass', 0x1c262c, 0.1, 1);
		const q = 0.055;
		f.quad(p(a - 0.46, 1.1, q), p(a + 0.46, 1.1, q), p(a + 0.46, 1.96, q), p(a - 0.46, 1.96, q));
		f.of('zinc', 0x9aa0a3, 0.4);
		crate(f, p, [a - 0.5, a + 0.5], [0.98, 1.03], [0, 0.28], '');
		f.of('print', 0xffffff, 0.5, 0.6);
		card(f, p, 'KASSE', a, 2.12, 0.03, 0.26);
		// Bars that lead the queue.
		f.of('steel', 0x8d969b, 0.45, 0.6);
		const w = a + half / n;
		f.rod([p(w, 0, 0.5), p(w, 1, 0.5), p(w, 1, 2.2), p(w, 0, 2.2)], 0.024, 6);
	}
}

function kiosk(f: Form, p: Front, half: number, name: string): void {
	f.of('glass', 0x2a2018, 0.4, 1);
	f.quad(
		p(-half + 0.5, 1.08, 0.012),
		p(half - 0.5, 1.08, 0.012),
		p(half - 0.5, 2.15, 0.012),
		p(-half + 0.5, 2.15, 0.012)
	);
	f.of('zinc', 0xa9aeb0, 0.35);
	crate(f, p, [-half + 0.4, half - 0.4], [1.0, 1.08], [-0.02, 0.42], '');
	f.of('lamp', 0xffe2b0, 0.4);
	crate(f, p, [-half + 0.8, half - 0.8], [2.17, 2.22], [0.02, 0.1], '');
	f.of('print', 0xffffff, 0.5, 0.5);
	card(f, p, name, 0, 2.24, 0.03, 0.5, Math.min(half * 1.5, 4));
	for (const a of [-half + 0.25, half - 0.25]) card(f, p, 'price', a, 1.25, 0.02, 0.42, 0.42);
	// An awning in the colours of the house, striped.
	const [n, from, to] = [Math.round(half * 4), -half + 0.2, half - 0.2];
	for (let i = 0; i < n; i++) {
		const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
		f.of('paint', i % 2 ? 0xe9e7df : 0x5f93c0, 0.85);
		f.both(p(a, 2.28, 1.35), p(b, 2.28, 1.35), p(b, 2.72, 0.05), p(a, 2.72, 0.05));
		f.both(p(a, 2.1, 1.35), p(b, 2.1, 1.35), p(b, 2.28, 1.35), p(a, 2.28, 1.35));
	}
	for (const a of [from, to]) {
		f.of('steel', 0x9aa1a4, 0.5, 0.4);
		f.rod([p(a, 2.28, 1.33), p(a, 1.5, 0.05)], 0.014, 5);
	}
	// High round tables before it, a crate or two beside.
	for (let i = 0; i < 3; i++) table(f, p(-half + 1.4 + i * 2.6, 0, 2.7 + (i % 2) * 0.5));
	f.of('paint', 0xa8281f, 0.6);
	crate(f, p, [half + 0.15, half + 0.55], [0, 0.32], [-0.6, -0.2]);
	crate(f, p, [half + 0.17, half + 0.57], [0.33, 0.64], [-0.58, -0.18]);
}

function table(f: Form, [x, y, z]: V3): void {
	const ring = (r: number, h: number, k: number): V3 => [
		x + Math.cos((k * Math.PI) / 5) * r,
		y + h,
		z + Math.sin((k * Math.PI) / 5) * r
	];
	f.of('steel', 0x6e767a, 0.5, 0.5);
	f.rod(
		[
			[x, y, z],
			[x, y + 1.08, z]
		],
		0.035,
		6
	);
	f.of('paint', 0xe3e2da, 0.4);
	for (let k = 0; k < 10; k += 2)
		f.quad([x, y + 1.1, z], ring(0.38, 1.1, k + 2), ring(0.38, 1.1, k + 1), ring(0.38, 1.1, k));
	for (let k = 0; k < 10; k++)
		f.quad(
			ring(0.38, 1.07, k + 1),
			ring(0.38, 1.07, k),
			ring(0.38, 1.1, k),
			ring(0.38, 1.1, k + 1)
		);
	f.of('steel', 0x6e767a, 0.6, 0.5);
	for (let k = 0; k < 10; k += 2)
		f.quad([x, y + 0.03, z], ring(0.26, 0.02, k + 2), ring(0.26, 0.02, k + 1), ring(0.26, 0.02, k));
}

function doors(f: Form, p: Front, half: number): void {
	for (const a of [-half * 0.55, half * 0.55]) {
		f.of('steel', 0x4d6f8d, 0.5, 0.5);
		crate(f, p, [a - 0.5, a + 0.5], [0.02, 2.1], [-0.02, 0.04]);
		f.of('print', 0xffffff, 0.5, 0.6);
		card(f, p, 'WC', a, 2.2, 0.03, 0.34);
	}
	f.of('glass', 0x30383c, 0.3, 0.6);
	f.quad(
		p(-half * 0.3, 2.2, 0.012),
		p(half * 0.3, 2.2, 0.012),
		p(half * 0.3, 2.7, 0.012),
		p(-half * 0.3, 2.7, 0.012)
	);
}

function tower(f: Form, p: Front, half: number, high: number): void {
	f.of('glass', 0x26313a, 0.15, 0.7);
	for (let y = 2.9; y + 1.2 < high; y += 2.3)
		f.quad(
			p(-half * 0.75, y, 0.012),
			p(half * 0.75, y, 0.012),
			p(half * 0.75, y + 1.1, 0.012),
			p(-half * 0.75, y + 1.1, 0.012)
		);
	f.of('steel', 0x4d6f8d, 0.5, 0.6);
	crate(f, p, [-0.7, 0.7], [0.02, 2.2], [-0.01, 0.04]);
}

/** Flags in the club's colours, without a crest: along the street and on top of the west curve. */
export function flags(f: Form, places: readonly V3[], tall: number): void {
	const { shirt } = SHIRTS.home;
	places.forEach(([x, y, z], i) => {
		f.of('steel', 0xd5d9da, 0.35, 0.1);
		f.rod(
			[
				[x, y, z],
				[x, y + tall, z]
			],
			0.045,
			6
		);
		const stripes = i % 2 ? [shirt, 0xeef0ee, shirt, 0xeef0ee] : [0xeef0ee, shirt];
		cloth(f, [x + 0.06, y + tall - 0.1, z], 2.4, 1.5, stripes, 10);
	});
}

/** Everything along the street in steps small enough for one frame each. */
export function* street(f: Form): Generator<unknown> {
	outer(f);
	yield;
	for (const g of GATES) gate(f, g);
	yield;
	for (const h of HUTS) hut(f, h);
	frontage(f);
	yield;
}
