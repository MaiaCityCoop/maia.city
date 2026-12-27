// Two pictures the faces need: a tile of noise for plaster, tiles and dirt, and the names over the
// shops. Both are made here, from numbers and words.
import {
	CanvasTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	type Texture
} from 'three';

const SIZE = 256;

const chance = (x: number, y: number, salt: number) => {
	let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt, 2246822519);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Soft noise that repeats after `across` by `down` cells, at a point in 0..1. */
function soft(x: number, y: number, across: number, down: number, salt: number): number {
	const [u, v] = [x * across, y * down];
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const ease = (t: number) => t * t * (3 - 2 * t);
	const [f, g] = [ease(u - i), ease(v - j)];
	const at = (a: number, b: number) => chance((i + a) % across, (j + b) % down, salt);
	return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g;
}

/** Red: fine grain. Green: large blotches. Blue: streaks that run down. Alpha: middling clouds. */
export function grain(): Texture {
	const data = new Uint8Array(SIZE * SIZE * 4);
	for (let j = 0; j < SIZE; j++)
		for (let i = 0; i < SIZE; i++) {
			const [x, y] = [i / SIZE, j / SIZE];
			const at = (j * SIZE + i) * 4;
			const fine = soft(x, y, 128, 128, 1) * 0.5 + soft(x, y, 64, 64, 2) * 0.5;
			const large = soft(x, y, 4, 4, 3) * 0.6 + soft(x, y, 9, 9, 4) * 0.4;
			const run = soft(x, y, 80, 3, 5) * 0.6 + soft(x, y, 32, 2, 6) * 0.4;
			const cloud = soft(x, y, 12, 12, 7) * 0.5 + soft(x, y, 27, 27, 8) * 0.5;
			[fine, large, run, cloud].forEach((v, k) => (data[at + k] = v * 255));
		}
	const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 4;
	texture.needsUpdate = true;
	return texture;
}

/**
 * What a shop sells, not whose it is: no real firm hangs its name here. The order says what lies in
 * the window (glsl/shop.ts): eight sell clothes, twelve fill shelves, eight are dear, four serve.
 */
const NAMES = `Trachten,Mode,Schuhe,Hutmacher,Sporthaus,Lederwaren,Stoffe,Loden,
	Buchhandlung,Feinkost,Apotheke,Weinhandlung,Papeterie,Spielwaren,Bäckerei,Drogerie,Konditorei,
	Blumen,Tabak,Schreibwaren,
	Juwelier,Uhren,Optik,Goldschmied,Parfümerie,Antiquitäten,Musikhaus,Porzellan,
	Café,Wirtshaus,Gasthof,Eisdiele`
	.split(',')
	.map((n) => n.trim());
export const SIGNS = { columns: 2, rows: 16 } as const;
const FONTS = [
	'600 40px Georgia, serif',
	'700 38px Arial, sans-serif',
	'italic 600 42px Georgia, serif'
];

/** The names as white on black, two columns of sixteen. Without a canvas (a gate) there are none. */
export function signs(): Texture {
	const [w, h] = [512, 64];
	if (typeof document === 'undefined') return new DataTexture(new Uint8Array(4), 1, 1);
	const canvas = document.createElement('canvas');
	canvas.width = w * SIGNS.columns;
	canvas.height = h * SIGNS.rows;
	const pen = canvas.getContext('2d')!;
	pen.fillStyle = '#000';
	pen.fillRect(0, 0, canvas.width, canvas.height);
	pen.fillStyle = '#fff';
	pen.textAlign = 'center';
	pen.textBaseline = 'middle';
	NAMES.forEach((name, i) => {
		pen.font = FONTS[i % FONTS.length]!;
		const capitals = i % 3 === 1;
		const x = (i % SIGNS.columns) * w + w / 2;
		const y = Math.floor(i / SIGNS.columns) * h + h / 2 + 2;
		pen.fillText(capitals ? name.toUpperCase() : name, x, y, w - 40);
	});
	const texture = new CanvasTexture(canvas);
	texture.anisotropy = 8;
	return texture;
}
