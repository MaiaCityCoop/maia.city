// The names of the tiles the houses are cut into (bake/tiles), as the folder of the map says. It is
// asked while the page is being built, like the floors of the stations (floors.ts).
import { readdirSync } from 'node:fs';

const names = (folder: string): string[] =>
	readdirSync(new URL(`../assets/${folder}`, import.meta.url).pathname)
		.flatMap((file) => /^(.+)\.bin$/.exec(file)?.[1] ?? [])
		.sort();
export const tiles = (): string[] => names('tiles');
/** The same of the ground and of the rivers. */
export const groundTiles = (): string[] => names('tiles/ground');
export const waterTiles = (): string[] => names('tiles/water');
/** Every set of moulded buildings with the names of its files. */
export const stones = (): Record<string, string[]> =>
	Object.fromEntries(
		readdirSync(new URL('../assets/tiles/stone', import.meta.url).pathname)
			.sort()
			.map((set) => [set, names(`tiles/stone/${set}`)])
	);
/** And of all that grows (bake/tiles/green): the list of trees, and hedges and beds. */
export const greens = (): string[] => names('green');
