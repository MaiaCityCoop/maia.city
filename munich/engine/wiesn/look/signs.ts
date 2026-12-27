// Every name on the field, painted once into one picture: a row for each tent, half a row for each
// kind of booth and each ride. Red says where a letter is, green whether it is gold.
import {
	CanvasTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RGFormat,
	type Texture
} from 'three';
import { carry, FULL } from '../../render/carry';
import { TENTS } from '../site';
import type { V2 } from './clay';
import { lengthOf, script } from './script';

const [W, H, ROW] = [2048, 2048, 96];
export const GOODS = [
	'Gebrannte Mandeln',
	'Lebkuchenherzen',
	'Steckerlfisch',
	'Bratwürste',
	'Zuckerwatte',
	'Schützenliesl',
	'Schokofrüchte',
	'Reiberdatschi',
	'Glückslose'
] as const;
export const SHOWS = [
	'Riesenrad',
	'Himmelsrutsche',
	'Wilder Föhn',
	'Freier Fall',
	'Kettenflieger',
	'Schiffschaukel',
	'Selbstfahrer',
	'Wildbach',
	'Teufelsscheibe',
	'Reifrock',
	'Rauhnacht'
] as const;
const LONG = [...TENTS.map((t) => t.name), 'Willkommen auf der Wiesn'];
const SHORT = [...GOODS, ...SHOWS, 'Ausschank', 'Eingang', 'Kasse'];

type Place = { at: V2; size: V2 };
const rows = (n: number, half: boolean): Place => {
	const row = half ? LONG.length + Math.floor(n / 2) : n;
	const wide = half ? 0.5 : 1;
	return { at: [half ? (n % 2) * 0.5 : 0, 1 - ((row + 1) * ROW) / H], size: [wide, ROW / H] };
};
/** Where a name is in the picture. */
export const signOf = (name: string): Place => {
	const long = LONG.indexOf(name);
	return long >= 0 ? rows(long, false) : rows(Math.max((SHORT as string[]).indexOf(name), 0), true);
};
/** Whether letters in gold or cream would drown on a paint. */
export const pale = (hue: number): boolean => ((hue >> 16) & 255) + ((hue >> 8) & 255) > 300;

/** The part of a long row that a name fills, with some room at both ends, and its shape. */
export function boardOf(name: string): { at: V2; size: V2; shape: number } {
	const { at, size } = signOf(name);
	const shape = Math.min(lengthOf(name) + 1.5, W / ROW);
	const share = (shape * ROW) / W;
	return {
		at: [at[0] + (size[0] * (1 - share)) / 2, at[1]],
		size: [size[0] * share, size[1]],
		shape
	};
}
/** How many times wider than high a board for it has to be. */
export const SHAPE = { long: W / ROW, short: W / 2 / ROW } as const;

export function signs(): Texture {
	if (typeof document === 'undefined') return new DataTexture(new Uint8Array(4), 1, 1);
	const canvas = document.createElement('canvas');
	// The fair comes long after the city's own signs were made smaller for a phone (render/slim.ts).
	const share = carry.side < FULL.side ? 0.5 : 1;
	[canvas.width, canvas.height] = [W * share, H * share];
	const pen = canvas.getContext('2d')!;
	pen.scale(share, share);
	pen.fillStyle = '#000';
	pen.fillRect(0, 0, W, H);
	pen.textAlign = 'center';
	pen.textBaseline = 'middle';
	const write = (text: string, x: number, y: number, wide: number, gold: boolean) => {
		pen.fillStyle = pen.strokeStyle = gold ? '#ff0' : '#f00';
		script(pen, text, x, y, wide, ROW);
	};
	LONG.forEach((name, i) => write(name, W / 2, (i + 0.5) * ROW, W, i % 3 !== 1));
	SHORT.forEach((name, i) =>
		write(
			name,
			W / 4 + (i % 2) * (W / 2),
			(LONG.length + Math.floor(i / 2) + 0.5) * ROW,
			W / 2,
			i % 3 === 0
		)
	);
	const texture = new CanvasTexture(canvas);
	// Two of the four colours say all there is.
	texture.format = RGFormat;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.anisotropy = 8;
	return texture;
}
