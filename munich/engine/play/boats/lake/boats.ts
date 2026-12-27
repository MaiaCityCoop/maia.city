// The hire's boats by number: what colour each one is. The rowing boats differ in their bottom
// paint, the pedal boats in their plastic. The order of the colours along the quay is that of a
// photograph of June 2022: yellow, pink, magenta, red, blue.
export type Kind = 'row' | 'pedal';
type RGB = readonly [number, number, number];

const RED: RGB = [0.23, 0.018, 0.014];
const CREAM: RGB = [0.52, 0.46, 0.35];
const GREEN: RGB = [0.022, 0.075, 0.04];
/** Bottom paint of the rowing boats by number. */
export const bottomOf = (no: number): RGB => [CREAM, GREEN, RED, RED, CREAM][no % 5]!;

/** Numbers of the rowing boats at the piers. */
export const ROWERS = [1, 3, 4, 5, 6, 7, 9, 10, 12, 14, 15, 16, 17, 18] as const;

const YELLOW: RGB = [0.72, 0.4, 0.012];
const PINK: RGB = [0.62, 0.05, 0.12];
const MAGENTA: RGB = [0.5, 0.03, 0.22];
const SCARLET: RGB = [0.52, 0.025, 0.018];
const BLUE: RGB = [0.012, 0.13, 0.46];
const WHITE: RGB = [0.62, 0.62, 0.59];
const NAVY: RGB = [0.015, 0.05, 0.16];

/** Deck and hull of every pedal boat, in the order they lie. */
export const PLASTIC: readonly { no: number; deck: RGB; hull: RGB }[] = [
	...[21, 22, 23].map((no) => ({ no, deck: YELLOW, hull: WHITE })),
	{ no: 24, deck: PINK, hull: WHITE },
	...[25, 26].map((no) => ({ no, deck: MAGENTA, hull: WHITE })),
	...[27, 28, 29, 30, 31].map((no) => ({ no, deck: SCARLET, hull: NAVY })),
	...[32, 33, 34, 35, 36, 37].map((no) => ({ no, deck: BLUE, hull: WHITE }))
];
