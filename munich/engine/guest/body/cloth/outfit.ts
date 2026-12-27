// What one wears, as numbers: how long the sleeves are, how far the coat hangs down, how thick it
// is. The weather and the season choose; whoever looks may choose otherwise.
import type { Season, Weather } from '../../../../film/types';

export type Cloth = 'jersey' | 'cotton' | 'wool' | 'shell';
export type Outfit = {
	/** The upper garment. */
	cloth: Cloth;
	/** Metres of sleeve from the shoulder: a T-shirt has 0.2, a jacket covers the wrist. */
	sleeve: number;
	/** Height of the hem over the ground. */
	hem: number;
	/** Metres between the body and the outside of the garment. */
	thick: number;
	/** Whether it is worn open, over a shirt. */
	open: boolean;
	gloves: boolean;
};

export const SLEEVE = 0.583;
const SHIRT: Outfit = {
	...{ cloth: 'jersey', sleeve: 0.23, hem: 0.87, thick: 0.007, open: false, gloves: false }
};
const JACKET: Outfit = {
	...{ cloth: 'cotton', sleeve: SLEEVE, hem: 0.85, thick: 0.016, open: false, gloves: false }
};
const SHELL: Outfit = {
	...{ cloth: 'shell', sleeve: SLEEVE + 0.008, hem: 0.8, thick: 0.017, open: false, gloves: false }
};
const COAT: Outfit = {
	...{ cloth: 'wool', sleeve: SLEEVE + 0.004, hem: 0.62, thick: 0.026, open: false, gloves: false }
};

export function outfitFor(season: Season, weather: Weather, hour = 14): Outfit {
	const wet = weather === 'rain' || weather === 'storm';
	if (season === 'winter' || weather === 'snow') return { ...COAT, gloves: weather === 'snow' };
	if (wet) return SHELL;
	if (season === 'summer') return hour < 5 || hour > 22.5 ? JACKET : SHIRT;
	return JACKET;
}
export const sameOutfit = (a: Outfit, b: Outfit): boolean =>
	(Object.keys(a) as (keyof Outfit)[]).every((k) => a[k] === b[k]);
