// Writes down what the library shows: things.jsonl, one thing a line, and night.jsonl, every state
// the folders of the city went through while it was made.
//
//   bun munich/bake/library/index.ts                      both
//   bun munich/bake/library/index.ts --night <pictures>   only the night, with pictures from there
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { current, type Thing, written } from '../../library/catalogue';
import { type Night, readNight, writtenNight } from '../../library/history';
import { slots } from '../../plugs/find';
import { kept, modules } from './find';
import { gather } from './gather';
import { nightOf, parse, type Picture, picturesIn, readLog } from './night';
import { count, dress } from './stand';
import { measure } from './weigh';

const HERE = import.meta.dir;
export const THINGS = `${HERE}/things.jsonl`;
export const NIGHT = `${HERE}/night.jsonl`;
export const SHEET = `${HERE}/night.webp`;

type Say = (trouble: string) => void;

/** Everything there is, with where it stands, how many there are and what it costs. */
export async function things(say: Say = console.warn): Promise<Thing[]> {
	const [found, plugs] = [await modules(say), await kept()];
	const all = current(gather(found), plugs);
	const counted = dress(all, await count(say));
	return dress(counted, await measure(found, await slots(), plugs, say));
}

/** The pictures an earlier bake found, for whoever has the log but not the folder with pictures. */
function earlier(): Picture[] {
	if (!existsSync(NIGHT)) return [];
	const { areas } = readNight(readFileSync(NIGHT, 'utf8'));
	const files = Object.entries(areas).flatMap(([area, steps]) =>
		steps.flatMap(({ picture }) => (picture ? [{ file: picture.file, area }] : []))
	);
	return files.map((p) => ({ ...p, at: Number(p.file.match(/(\d{10})\.\w+$/)![1]) }));
}

/** Null where the log of the work is not here, as in a fresh clone. The file written before stays. */
export function night(pictures?: string): Night | null {
	const log = readLog();
	return log === null ? null : nightOf(parse(log), pictures ? picturesIn(pictures) : earlier());
}

const PIECE = { wide: 240, high: 135, across: 14 };
/** Puts the pictures a night names onto one sheet. Needs ImageMagick; without it the old one stays. */
export function sheet(now: Night, folder: string): Night['sheet'] {
	const steps = Object.values(now.areas).flat();
	const files = [...new Set(steps.flatMap(({ picture }) => picture?.file ?? []))].sort();
	const { wide, high, across } = PIECE;
	const size = `${wide}x${high}`;
	const each = ['-resize', `${size}^`, '-gravity', 'center', '-extent', size, '-strip'];
	const all = files.map((file) => `${folder}/${file}`);
	const cut = ['montage', ...all, ...each, '-tile', `${across}x`, '-geometry', '+0+0'];
	const done = Bun.spawnSync([...cut, '-quality', '60', SHEET]);
	if (!done.success) throw new Error(`the sheet of pictures was not made: ${done.stderr}`);
	return { ...PIECE, files };
}

if (import.meta.main) {
	const [only, pictures] = process.argv.slice(2);
	const now = night(pictures);
	if (now) {
		const old = existsSync(NIGHT) ? readNight(readFileSync(NIGHT, 'utf8')) : now;
		now.sheet = pictures ? sheet(now, pictures) : old.sheet;
		writeFileSync(NIGHT, writtenNight(now));
	} else console.warn(`there is no log of the work here, so ${NIGHT} stays as it is`);
	if (only !== '--night') writeFileSync(THINGS, written(await things()));
	process.exit(0);
}
