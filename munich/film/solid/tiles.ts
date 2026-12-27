// Which squares of the city the scan looks at: every place that has a part of its own, and others
// drawn by a fixed seed over the whole world, so that nobody chooses where the faults are.
import { WORLD } from '../../city/geo';
import { DECKS } from '../../engine/riverside/decks';
import type { Season } from '../types';

export type Tile = { name: string; x: number; z: number; season?: Season };
/** Metres along one side. */
export const TILE = 32;

const at = (name: string, x: number, z: number, season?: Season): Tile =>
	season ? { name, x, z, season } : { name, x, z };
/** Squares side by side, `n` each way round a middle. */
const field = (name: string, x: number, z: number, n: number, season?: Season): Tile[] =>
	Array.from({ length: n * n }, (_, k) =>
		at(
			`${name} ${k + 1}`,
			x + ((k % n) - (n - 1) / 2) * TILE,
			z + (Math.floor(k / n) - (n - 1) / 2) * TILE,
			season
		)
	);

export const PLACES: readonly Tile[] = [
	...field('Marienplatz', 10, 16, 3),
	...field('Viktualienmarkt', 62, 246, 3),
	...field('Odeonsplatz', 150, -590, 2),
	...field('Karlsplatz', -700, -170, 3),
	...field('Sendlinger Tor', -580, 365, 2),
	...field('Isartor', 505, 262, 2),
	...field('Max-Joseph-Platz', 215, -250, 2),
	...field('Hauptbahnhof', -1180, -260, 2),
	at('Gärtnerplatz', 190, 640),
	at('Königsplatz', -762, -936),
	at('Siegestor', 330, -1590),
	at('Maximilianeum', 1378, 109),
	at('Friedensengel', 1560, -455),
	at('Eisbach wave', 909, -690),
	...field('Chinese Tower', 1250, -1690, 3),
	at('Monopteros', 1080, -1210),
	at('English Garden, meadow', 1250, -1300),
	...field('Seehaus', 1680, -2540, 3),
	at('lake, west bank', 1330, -2500),
	at('lake, south bank', 1560, -2200),
	at('Hackerbrücke', -2010, -420),
	at('Hackerbrücke, stop', -2010, -505),
	at('Hackerbrücke, south', -1995, -340),
	at('Candidplatz', -400, 2830),
	at('Candidplatz, ramp', -330, 2840),
	...field('stadium', -80, 2560, 3),
	...field('Theresienwiese, summer', -2004, 771, 2),
	...field('Oktoberfest', -2004, 771, 4, 'autumn'),
	at('Oktoberfest, rides', -1800, 740, 'autumn'),
	at('Bavaria', -2200, 746),
	at('Ostbahnhof', 2100, 760),
	...DECKS.flatMap(({ name, from, to }) => [
		at(name, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2),
		at(`${name}, bank`, from[0], from[1])
	]),
	...[-620, -200, 180, 560, 900, 1010, 1350, 1600].map((x, i) =>
		at(`Isar ${i + 1}`, x, [1500, 1240, 1010, 720, 420, 180, -200, -900][i]!)
	)
];

/** The same squares for the same seed, each on a whole square of the world and none twice. */
export function drawn(count: number, seed = 20261227): Tile[] {
	let s = seed % 2147483647;
	const roll = () => (s = (s * 48271) % 2147483647) / 2147483647;
	const [cols, rows] = [(WORLD.maxX - WORLD.minX) / TILE, (WORLD.maxZ - WORLD.minZ) / TILE];
	const taken = new Set<number>();
	const out: Tile[] = [];
	while (out.length < count) {
		const [i, j] = [Math.floor(roll() * cols), Math.floor(roll() * rows)];
		if (taken.has(j * cols + i)) continue;
		taken.add(j * cols + i);
		out.push(
			at(`drawn ${out.length + 1}`, WORLD.minX + (i + 0.5) * TILE, WORLD.minZ + (j + 0.5) * TILE)
		);
	}
	return out;
}
/** How many squares the world has. */
export const ALL = ((WORLD.maxX - WORLD.minX) * (WORLD.maxZ - WORLD.minZ)) / TILE ** 2;
