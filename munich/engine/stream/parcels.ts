// All places that come in several pieces: one line for each folder that lists its own. Their names
// are PIECED in budget.ts, by which a small city leaves them out when it opens.
import { waveSites } from '../eisbach/sites';
import { hiring } from '../guest/kinds/water/hire';
import { northSites } from '../isar/north/sites';
import { southSites } from '../isar/sites';
import { lakeSites } from '../lake/sites';
import type { Builders } from './builders';
import type { Helper } from './helper';
import type { TileFiles } from './houses';
import type { Parcel } from '../parcel';

export const parcelsOf = ({ lake }: TileFiles, { ask }: Helper<Builders>): Parcel[] => [
	...lakeSites(lake, hiring),
	...northSites(),
	...southSites(),
	...waveSites(ask.wave)
];
