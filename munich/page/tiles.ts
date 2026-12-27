// The names of the tiles the houses are cut into (bake/tiles), as the folder of the map says. It is
// asked while the page is being built, like the floors of the stations (floors.ts).
import { readdirSync } from 'node:fs';

export const tiles = (): string[] =>
	readdirSync(new URL('../assets/tiles', import.meta.url).pathname)
		.flatMap((file) => /^(far|\d+(?:-\d+)?)\.bin$/.exec(file)?.[1] ?? [])
		.sort();
