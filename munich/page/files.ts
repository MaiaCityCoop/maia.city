// The baked map as the stand-alone page finds it: beside itself, in assets/.
import { DATA } from '../versions';

export const NAMES = [
	'terrain',
	'ground',
	'buildings',
	'props',
	'streets',
	'water',
	'lake'
] as const;
type Name = (typeof NAMES)[number];

export const files = {
	...(Object.fromEntries(NAMES.map((n) => [n, `assets/${n}.bin`])) as Record<Name, string>),
	kept: Object.fromEntries(DATA.map((d) => [d, `assets/kept/${d}.bin`]))
};
