// Where the strips of skin lie in the one picture of it.
/** Rectangles of the skin's picture, in pixels of 2048 x 1024: left, top, wide, high. */
export const SHEET = [2048, 1024] as const;
type Box = readonly [number, number, number, number];
const SHEETS: Record<string, Box> = {
	palm: [8, 8, 560, 1008],
	index: [592, 8, 440, 288],
	middle: [592, 320, 440, 296],
	ring: [592, 640, 440, 288],
	little: [1056, 8, 400, 256],
	thumb: [1056, 288, 400, 336],
	'thumb tip': [1056, 648, 88, 88],
	'index tip': [1160, 648, 80, 80],
	'middle tip': [1256, 648, 80, 80],
	'ring tip': [1352, 648, 80, 80],
	'little tip': [1056, 752, 80, 80],
	'thumb nail': [1160, 752, 72, 80],
	'index nail': [1248, 752, 60, 64],
	'middle nail': [1324, 752, 60, 64],
	'ring nail': [1396, 752, 60, 64],
	'little nail': [1396, 832, 52, 56],
	arm: [1480, 8, 560, 1008]
};
/** A share of a rectangle as a place in the picture. */
export function onSheet(name: string, u: number, v: number): [number, number] {
	const [x, y, w, h] = SHEETS[name]!;
	return [(x + u * w) / SHEET[0], (y + v * h) / SHEET[1]];
}
