// What the street sees of the long walls: pilasters, a ring beam and high windows behind the two
// covered stands, bills for the next match on the wall along the pavement.
import { HUTS, outerWalls } from '../plan/ground';
import { STANDS } from '../plan/stands';
import { deepAt, length } from '../plan/rows';
import { at } from '../plan/edge';
import { walls } from '../plan/walk';
import type { Form } from './form';
import { faces } from './frontage';
import { card, crate, front } from './front';

const BAY = 6;

/** The back of a straight stand, bay for bay; where a stair tower stands it covers the wall. */
function back(f: Form, name: 'long' | 'main'): void {
	const stand = STANDS.find((s) => s.name === name)!;
	const wall = walls().find((w) => w.kind === 'wall' && w.name === name)!;
	const long = length(stand);
	const mid = at(stand.edge, long / 2, deepAt(stand, long / 2));
	const face = name === 'long' ? 0 : Math.PI;
	const p = front(mid.x, mid.z + (name === 'long' ? -1 : 1) * (wall.thick / 2), face);
	const towers = HUTS.filter((h) => h.what === 'stairs');
	const hidden = (a: number) => {
		const [x, , z] = p(a, 0, 0);
		return towers.some((h) => Math.abs(h.x - x) < h.long / 2 + 0.3 && Math.abs(h.z - z) < 6);
	};
	const [half, top] = [long / 2, wall.high];
	const n = Math.round(long / BAY);
	const bay = long / n;
	f.of('wall', 0xa8a297, 0.9);
	crate(f, p, [-half, half], [top - 3.9, top - 3.6], [0, 0.09], '');
	crate(f, p, [-half, half], [0, 0.5], [0, 0.07]);
	for (let i = 0; i <= n; i++) {
		const a = Math.min(Math.max(-half + bay * i, -half + 0.22), half - 0.22);
		f.of('wall', 0xb0aa9f, 0.9);
		if (name === 'main' && !hidden(a)) crate(f, p, [a - 0.21, a + 0.21], [0, top - 0.1], [0, 0.17]);
		if (name === 'long' || i === n || hidden(a + bay / 2)) continue;
		window(f, p, a + bay / 2, top - 3.3, i);
	}
}

/** Four panes of old wired glass in a steel frame; one or the other stands ajar. */
function window(f: Form, p: ReturnType<typeof front>, mid: number, y: number, i: number): void {
	const [wide, high] = [1.02, 0.95];
	f.of('steel', 0x55626a, 0.5, 0.8);
	crate(f, p, [mid - 2 * wide - 0.05, mid + 2 * wide + 0.05], [y - 0.06, y], [0, 0.1], '');
	crate(
		f,
		p,
		[mid - 2 * wide - 0.05, mid + 2 * wide + 0.05],
		[y + high, y + high + 0.05],
		[0, 0.06]
	);
	for (let k = 0; k <= 4; k++) {
		const a = mid + (k - 2) * wide;
		crate(f, p, [a - 0.03, a + 0.03], [y, y + high], [0, 0.05]);
	}
	for (let k = 0; k < 4; k++) {
		const [a, b] = [mid + (k - 2) * wide + 0.03, mid + (k - 1) * wide - 0.03];
		const ajar = (i * 7 + k * 3) % 11 === 0 ? 0.24 : 0.02;
		f.of('glass', (i + k) % 5 ? 0x2b3a40 : 0x4a5552, 0.2, 0.25);
		f.both(p(a, y, ajar), p(b, y, ajar), p(b, y + high, 0.02), p(a, y + high, 0.02));
	}
}

/** One bill: who plays whom, and when. */
function bill(f: Form, p: ReturnType<typeof front>, y: number, late: boolean): void {
	const [half, line] = [0.46, 0.2];
	f.of('paint', 0xe4e0d2, 0.8);
	crate(f, p, [-half, half], [y, y + 1.26], [0, 0.008], '');
	f.of('print', 0xffffff, 0.75);
	const lines = ['bill derby', 'bill home', 'bill guest', late ? 'bill late' : 'bill early'];
	lines.forEach((name, i) => {
		card(f, p, name, 0, y + 1.26 - (i + 1) * (line + 0.045), 0.012, line);
	});
	card(f, p, late ? 'hoflinger' : 'kranzl', 0, y + 0.07, 0.012, 0.105);
}

/** Bills in twos and threes on the longest pieces of the wall beside the street. */
function bills(f: Form): void {
	for (const w of outerWalls()) {
		const long = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]);
		if (long < 15 || faces(w) || Math.abs(w.to[0] - w.from[0]) > 2) continue;
		const p = (a: number) =>
			front(w.from[0] + 0.152, w.from[1] + ((w.to[1] - w.from[1]) * a) / long, Math.PI / 2);
		for (let a = 1.6, i = 0; a < long - 3; a += 10, i++)
			for (let k = 0; k < 2 + (i % 2); k++)
				bill(f, p(a + k * 1.02), 0.86 + 0.05 * Math.sin(a * 7 + k * 3), (i + k) % 2 === 0);
	}
}

export function flanks(f: Form): void {
	back(f, 'long');
	back(f, 'main');
	bills(f);
}
