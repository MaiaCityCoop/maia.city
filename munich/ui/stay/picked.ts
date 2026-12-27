// Which picture a visitor gets: what the link says, else what they chose here before, else what
// suits their machine. `?lite=1` opens the smallest one, whatever was chosen.
import type { Files } from '../../engine/city';
import type { Asked } from '../../engine/governor';
import type { Choice } from '../dom';

export const PICTURES: Choice<Asked>[] = [
	{ value: 'auto', label: 'Auto' },
	{ value: 'high', label: 'High' },
	{ value: 'balanced', label: 'Balanced' },
	{ value: 'lite', label: 'Lite' }
];
const KEY = 'munich.picture';
/** The shorter side of a screen, in pixels of the page, up to which it is a phone. */
const HAND = 600;

export function pickedFrom(search: string, kept: Storage | undefined): Asked {
	if (new URLSearchParams(search).get('lite') === '1') return 'lite';
	const last = kept?.getItem(KEY);
	return PICTURES.find(({ value }) => value === last)?.value ?? 'auto';
}

/** False if this browser keeps nothing; then the choice holds for this visit only. */
export function remember(kept: Storage | undefined, picked: Asked): boolean {
	try {
		kept?.setItem(KEY, picked);
		return !!kept;
	} catch {
		return false;
	}
}

/** The same address with or without the word that opens the smallest version. */
export function liteLink(address: string, lite: boolean): string {
	const url = new URL(address);
	if (lite) url.searchParams.set('lite', '1');
	else url.searchParams.delete('lite');
	return url.href;
}

export const isPhone = (
	asks: (query: string) => { matches: boolean } = matchMedia,
	wide = screen.width,
	high = screen.height
): boolean => asks('(pointer: coarse)').matches && Math.min(wide, high) <= HAND;

/** Whether a machine gets the smaller city: chosen, or a phone on which nobody has chosen. */
export const isSmall = (picked: Asked, phone: boolean): boolean =>
	picked === 'lite' || (picked === 'auto' && phone);

/** The smaller city does without the lake in the north and all that lives there, and its walls are
 * made of smaller pictures. */
export function lighter(files: Files, picked: Asked, phone: boolean): Files {
	return isSmall(picked, phone) ? { ...files, lake: undefined, light: true } : files;
}
