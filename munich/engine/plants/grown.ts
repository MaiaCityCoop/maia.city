// Every model of every species. Growing them takes a second or two of work with numbers only, so a
// worker can do it (engine/stream/green) as well as the page.
import { grow } from './grow';
import { buildModel, type Model } from './model';
import { HABIT, SHAPE, SPECIES } from './species';

/** `first` is where a species' models begin. */
export function growAll(): { models: Model[]; first: number[] } {
	const first: number[] = [];
	const models: Model[] = [];
	for (const [i, species] of SPECIES.entries()) {
		first.push(models.length);
		for (let k = 0; k < HABIT[species].models; k++)
			models.push(buildModel(species, grow(HABIT[species], i * 7 + k + 1, SHAPE[species])));
	}
	return { models, first };
}
