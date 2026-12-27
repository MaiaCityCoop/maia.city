// Real measures: how high the well-known towers are and how wide the well-known streets, held
// against published numbers.
import type { Fault } from './faults';
import { models } from './bodies';
import { drawn } from './plan';
import { widthOfStreet } from './streets';
import { land } from './town';

/** The museum's tower with the mast on it is measured in riverside.test.ts.
 * Published metres from the ground to the tip, and a circle on the map around that tip. */
const TOWERS: [name: string, metres: number, x: number, z: number, r: number][] = [
	['Frauenkirche, north tower', 98.57, -190, -146, 12],
	['Frauenkirche, south tower', 98.45, -190, -113, 12],
	['Neues Rathaus', 85, 0.1, -10.9, 8],
	['Alter Peter', 91, 6.65, 94.95, 5],
	['Theatinerkirche, dome', 71, 73, -522.5, 8],
	['Theatinerkirche, towers', 66, 115.8, -534.2, 6],
	['Altes Rathaus', 56, 101.7, 80.5, 6],
	['Isartor', 38, 457.6, 240, 6],
	['Staatskanzlei', 52, 536.5, -548, 9],
	['Chinesischer Turm', 25, 1235.5, -1685.9, 9],
	['St. Lukas, dome', 63.7, 885.2, 245.7, 30]
];
/** A cross or a mast that the number leaves out. */
const SLACK = 0.04;

/** The highest point the city draws within a circle, models and plain houses alike. */
function topAt(x: number, z: number, r: number): number {
	let top = -Infinity;
	for (const { at } of models())
		for (let v = 0; v < at.length; v += 3)
			if (Math.hypot(at[v]! - x, at[v + 2]! - z) < r) top = Math.max(top, at[v + 1]!);
	for (const h of drawn()) {
		const [x0, z0, x1, z1] = h.box;
		if (Math.hypot((x0 + x1) / 2 - x, (z0 + z1) / 2 - z) < r) top = Math.max(top, h.base + h.top);
	}
	return top - land()(x, z);
}

export function towers(): Fault[] {
	const out: Fault[] = [];
	for (const [name, metres, x, z, r] of TOWERS) {
		const high = topAt(x, z, r);
		console.log(`   ${name}: ${high.toFixed(1)} m, published ${metres}`);
		const off = Math.abs(high - metres);
		if (off > metres * SLACK) out.push({ x, z, much: off, what: `${name}, ${high.toFixed(1)}` });
	}
	return out;
}

/**
 * Twenty streets everybody knows. No published list of their widths was to be found, so two rules
 * that are published judge them: a driven lane is 2.75 to 3.75 m wide (RASt 06), with at most
 * 2.5 m beside it where cars stand, and what walks and drives has to fit between the houses.
 */
export const STREETS = [
	...['Ludwigstraße', 'Maximilianstraße', 'Prinzregentenstraße', 'Sonnenstraße'],
	...['Brienner Straße', 'Kaufingerstraße', 'Neuhauser Straße', 'Sendlinger Straße', 'Tal'],
	...['Theatinerstraße', 'Lindwurmstraße', 'Schwanthalerstraße', 'Landwehrstraße'],
	...['Bayerstraße', 'Türkenstraße', 'Fraunhoferstraße', 'Müllerstraße', 'Zweibrückenstraße'],
	...['Residenzstraße', 'Weinstraße']
];
const LANE = [2.75, 3.75] as const;

export function widths(): Fault[] {
	const out: Fault[] = [];
	for (const name of STREETS) {
		const { kerbs, lanes, houses, x, z, walked } = widthOfStreet(name);
		const lane = kerbs / Math.max(lanes, 1);
		console.log(
			`   ${name}: ${kerbs.toFixed(1)} m ${walked ? 'to walk' : `for ${lanes} lanes`}, ${houses.toFixed(1)} m between the houses`
		);
		const most = LANE[1] + 2.5 / Math.max(lanes, 1);
		const wrong = walked ? 0 : Math.max(LANE[0] - lane, lane - most, 0);
		const tight = Math.max(kerbs - houses, 0);
		if (!kerbs || wrong + tight > 0.01)
			out.push({ x, z, much: wrong + tight, what: `${name}, ${kerbs} m for ${lanes} lanes` });
	}
	return out;
}
