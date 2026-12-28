// Builds everything that asks the river something while it is being put up, and keeps what it hears
// (engine/stream/water/early.ts).
import type { HeightAt } from '../../../city/height';
import { type Early, Kept } from '../../../engine/stream/water/early';
import { WEIRS, ropeOf } from '../../../engine/guest/swim/weirs';
import { shapeOf } from '../../../engine/landmarks/bodies';
import { BRIDGES } from '../../../engine/riverside/bridges';
import { mould, siteOf } from '../../../engine/riverside/bridges/raise';
import { veil, wehrsteg } from '../../../engine/riverside/bridges/weir';
import { bareOf } from '../../../engine/riverside/decks';
import { HOUSES } from '../../../engine/riverside/houses';
import { whenWet } from '../../../engine/riverside/wet';
import { answers } from '../../../engine/water/answer';
import type { Cells } from '../../../engine/water/cells';
import { answer } from '../../../engine/water/surface';
import { calm } from '../../../engine/water/tide';
import { wakes } from '../../../engine/water/wakes';

export function earlyOf(sheet: Cells, stood: HeightAt): Early {
	const height = bareOf(stood);
	const kept = new Kept();
	answer(kept.listening(answers(sheet, calm(), wakes)));
	try {
		whenWet(() => {});
		for (const detail of [0, 1] as const) {
			for (const bridge of BRIDGES) mould(bridge, siteOf(bridge, height), detail).dispose();
			for (const house of HOUSES) shapeOf(house, detail, height).dispose();
		}
		veil(siteOf(wehrsteg, height)).dispose();
		for (const weir of WEIRS) ropeOf(weir);
	} finally {
		answer(null);
	}
	return kept.early;
}
