// Which floors of the stations have their light baked, as the folder of the map says. It is asked
// while the page is being built, so the page never names a file that does not lie beside it.
import { readdirSync } from 'node:fs';

export const floors = (): string[] =>
	readdirSync(new URL('../assets', import.meta.url).pathname)
		.flatMap((file) => /^under-(.+)\.bin$/.exec(file)?.[1] ?? [])
		.sort();
