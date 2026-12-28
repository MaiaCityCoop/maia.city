// The names of the tiles the houses are cut into (bake/tiles), as the folder of the map says. It is
// asked while the page is being built, like the floors of the stations (floors.ts).
import { readdirSync } from 'node:fs';

export const tiles = (): string[] =>
	readdirSync(new URL('../assets/tiles', import.meta.url).pathname)
		.flatMap((file) => /^(far|\d+(?:-\d+)?)\.bin$/.exec(file)?.[1] ?? [])
		.sort();

/** The same for all that grows (bake/tiles/green): the list of trees, and hedges and beds. */
export const greens = (): string[] =>
	readdirSync(new URL('../assets/green', import.meta.url).pathname)
		.flatMap((file) => /^(.+)\.bin$/.exec(file)?.[1] ?? [])
		.sort();
