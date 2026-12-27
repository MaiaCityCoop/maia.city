// The city's surfaces, grown from code: material by material the same names, sizes and pictures as
// the photographs they stand in for. The same name, row and size always give the same surface.
//
//   grow('brick')                       as the city has it, 1024 texels wide
//   grow('brick', 256, { ...row, … })   a small one with other numbers, for a menu's sliders
import { lookOf, type MaterialName, SIDE } from '../names';
import type { Level } from '../squeeze';
import { coat } from './coats';
import { Loom } from './field';
import { asphalt, granite, gravel } from './grains';
import { marble } from './marbles';
import { tiles } from './roof';
import { BARK, DIRT, GOLD, LAWN, MARBLES, SHEETS, VELVET, WOODS } from './rows/crafted';
import { ASPHALTS, COATS, GRANITE, GRAVEL, TILES } from './rows/ground';
import { STONES } from './rows/stones';
import { leaf, sheet } from './sheets';
import { type Done, finished, levelOf, type Skin } from './skin';
import { bark, dirt, lawn, velvet } from './soft';
import { stones } from './stones';
import { wood } from './woods';

type Grower<Row> = (loom: Loom, row: Row) => Skin;
/** One way of growing, with all the rows it has. */
const kind = <Row extends { seed: number }>(grower: Grower<Row>, rows: Record<string, Row>) =>
	Object.entries(rows).map(
		([name, row]) => [name, { grower: grower as Grower<any>, row }] as const
	);

const KINDS = Object.fromEntries([
	...kind(stones, STONES),
	...kind(coat, COATS),
	...kind(asphalt, ASPHALTS),
	...kind(granite, { granite: GRANITE }),
	...kind(gravel, { gravel: GRAVEL }),
	...kind(tiles, { tiles: TILES }),
	...kind(sheet, SHEETS),
	...kind(leaf, { gold: GOLD }),
	...kind(wood, WOODS),
	...kind(marble, MARBLES),
	...kind(lawn, { lawn: LAWN }),
	...kind(bark, { bark: BARK }),
	...kind(velvet, { velvet: VELVET }),
	...kind(dirt, { glassDirt: DIRT })
]) as Record<MaterialName, { grower: Grower<any>; row: { seed: number } }>;

/** The numbers a surface is grown from when nobody chose others. */
export const rowOf = (name: MaterialName) => KINDS[name].row;

export function grown(name: MaterialName, side: number = SIDE, row = rowOf(name)): Done {
	const loom = new Loom(side, lookOf(name).metres, row.seed);
	return finished(loom, KINDS[name].grower(loom, row), name);
}

/** The same as bytes, as engine/materials/squeeze.ts takes them. */
export const grow = (name: MaterialName, side?: number, row?: { seed: number }): Level =>
	levelOf(grown(name, side, row));
