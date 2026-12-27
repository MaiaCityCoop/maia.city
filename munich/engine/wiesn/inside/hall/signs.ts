// What is written in a hall, painted once into one picture for all of them: names of the tents,
// the way to the bar, the kitchen and out, letters of the blocks, and round shields without words.
import {
	CanvasTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	NoColorSpace,
	type Texture
} from 'three';
import { carry, FULL } from '../../../render/carry';
import { lengthOf, script } from '../../look/script';
import { TENTS } from '../../site';
import type { Loam, V3 } from './clay';

const [W, H, ROW] = [2048, 2048, 80];
const WORDS = ['Ausschank', 'Küche', 'Hendl', 'Balkon', 'Garderobe', 'Kasse'] as const;
const LINES = ['Griaß Gott beinand', 'Pfiat euch', 'Maß Bier', 'Heit spuit d Musi'];
const LONG = [...TENTS.map((t) => t.name), ...LINES] as const;
/** The lowest part of the picture: eight shields, a green running man, eight letters. */
const PLATES = 256;

export type Sign = { u: number; v: number; w: number; h: number; shape: number };
const at = (x: number, y: number, w: number, h: number): Sign => ({
	...{ u: x / W, v: 1 - (y + h) / H, w: w / W, h: h / H },
	shape: w / h
});
/** Where a word lies in the picture, with some room at both ends. */
export function nameOf(text: string): Sign {
	const long = (LONG as readonly string[]).indexOf(text);
	const short = (WORDS as readonly string[]).indexOf(text);
	const row = long >= 0 ? long : LONG.length + Math.floor(Math.max(short, 0) / 2);
	const [from, room] = long >= 0 ? [0, W] : [(Math.max(short, 0) % 2) * (W / 2), W / 2];
	const wide = Math.min((lengthOf(text) + 1) * ROW, room);
	return at(from + (room - wide) / 2, row * ROW, wide, ROW);
}
export const shieldOf = (n: number): Sign => at((n % 8) * PLATES, H - PLATES, PLATES, PLATES);
export const letterSign = (n: number): Sign => at((n % 8) * 128, H - PLATES - 128, 128, 128);
export const wayOut = (): Sign => at(1024, H - PLATES - 128, 256, 128);

/** A sign `high` metres high, its middle at `p`, turned by `face`; `bright` is its own light. */
export function signPane(
	c: Loam,
	s: Sign,
	p: V3,
	high: number,
	face: number,
	bright = 0.3,
	own = 0
): void {
	const w = (high * s.shape) / 2;
	const [x, z] = [Math.cos(face), -Math.sin(face)];
	const q = (u: number, v: number): V3 => [
		p[0] + x * u * w,
		p[1] + (v * high) / 2,
		p[2] + z * u * w
	];
	// Red is what the lamps give it, green what it shines by itself.
	const hex =
		(Math.round(255 * Math.min(bright, 1)) << 16) | (Math.round(255 * Math.min(own, 1)) << 8);
	c.of(hex, 'sign').pane(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [s.u, s.v], [s.w, s.h]);
}

type Pen = CanvasRenderingContext2D;
const [CREAM, GOLD, RED, BLUE, GREEN] = ['#f3ead2', '#e6b440', '#8e231c', '#1f4a86', '#24502f'];

/** Things on a shield, drawn in a circle of 100 round nought: each a few strokes. */
const PICTURES: ((p: Pen) => void)[] = [
	// A mug with foam.
	(p) => {
		p.fillStyle = GOLD;
		p.fillRect(-34, -28, 56, 74);
		p.lineWidth = 11;
		p.strokeStyle = CREAM;
		p.beginPath();
		p.arc(28, 8, 22, -1.4, 1.4);
		p.stroke();
		p.fillStyle = CREAM;
		for (const [x, y, r] of [
			[-28, -32, 15],
			[-8, -40, 18],
			[14, -33, 15]
		] as const) {
			p.beginPath();
			p.arc(x, y, r, 0, 7);
			p.fill();
		}
	},
	// A pretzel.
	(p) => {
		p.strokeStyle = '#a4602a';
		p.lineWidth = 15;
		p.lineCap = 'round';
		p.beginPath();
		for (let i = 0; i <= 40; i++) {
			const t = (i / 40) * 2 - 1;
			const a = t * 3.75;
			const inwards = Math.max(Math.abs(t) - 0.55, 0) / 0.45;
			const r = 50 * (1 - inwards * 0.62);
			p.lineTo(Math.sin(a) * r * 1.1, Math.cos(a) * r * 0.86 + inwards * 26);
		}
		p.stroke();
	},
	// Hops: a cone between two leaves.
	(p) => {
		for (const s of [-1, 1]) {
			p.fillStyle = '#3f7a34';
			p.beginPath();
			p.ellipse(s * 28, -22, 30, 17, s * 0.5, 0, 7);
			p.fill();
		}
		p.fillStyle = '#b9c25a';
		for (let k = 0; k < 5; k++)
			for (const s of [-1, 0, 1]) {
				p.beginPath();
				p.ellipse(s * (17 - k * 2.6), -8 + k * 13 + Math.abs(s) * -4, 12, 10, 0, 0, 7);
				p.fill();
				p.strokeStyle = '#7f8a36';
				p.lineWidth = 2;
				p.stroke();
			}
	},
	// A heart of gingerbread.
	(p) => {
		p.fillStyle = '#7a3a18';
		p.strokeStyle = CREAM;
		p.lineWidth = 7;
		p.beginPath();
		p.moveTo(0, 48);
		p.bezierCurveTo(-80, -10, -40, -62, 0, -26);
		p.bezierCurveTo(40, -62, 80, -10, 0, 48);
		p.fill();
		p.stroke();
	}
];
function shield(p: Pen, n: number, x: number, y: number): void {
	const field = [BLUE, RED, GREEN, '#d9c48c'][n % 4]!;
	p.save();
	p.translate(x + PLATES / 2, y + PLATES / 2);
	const s = PLATES / 256;
	p.scale(s, s);
	for (const [r, hue] of [
		[124, GOLD],
		[114, field],
		[100, CREAM],
		[95, field]
	] as const) {
		p.fillStyle = hue;
		p.beginPath();
		p.arc(0, 0, r, 0, 7);
		p.fill();
	}
	p.scale(1.25, 1.25);
	PICTURES[(n + (n >> 2)) % PICTURES.length]!(p);
	p.restore();
}
/** Letters of the blocks as a signwriter makes them with a ruler: lines of points. */
const BLOCKS: Record<string, string> = {
	A: '0,0 .5,1 1,0|.2,.38 .8,.38',
	B: '0,0 0,1 .7,1 .9,.78 .7,.54 0,.54|.7,.54 1,.28 .75,0 0,0',
	C: '1,.8 .7,1 .3,1 0,.7 0,.3 .3,0 .7,0 1,.2',
	D: '0,0 0,1 .6,1 1,.7 1,.3 .6,0 0,0',
	E: '1,0 0,0 0,1 1,1|0,.52 .8,.52',
	F: '0,0 0,1 1,1|0,.52 .8,.52',
	G: '1,.8 .7,1 .3,1 0,.7 0,.3 .3,0 .7,0 1,.25 1,.48 .6,.48',
	H: '0,0 0,1|1,0 1,1|0,.52 1,.52'
};
function block(p: Pen, sign: string, x: number, y: number): void {
	p.fillStyle = '#12522c';
	p.fillRect(x, y, 128, 128);
	p.strokeStyle = CREAM;
	p.lineWidth = 4;
	p.strokeRect(x + 6, y + 6, 116, 116);
	p.lineWidth = 13;
	p.lineCap = 'round';
	p.lineJoin = 'round';
	for (const line of BLOCKS[sign]!.split('|')) {
		p.beginPath();
		for (const dot of line.split(' ')) {
			const [u, v] = dot.split(',').map(Number) as [number, number];
			p.lineTo(x + 40 + u * 48, y + 98 - v * 68);
		}
		p.stroke();
	}
}
/** The white man who runs through a door, on green: the sign of every way out. */
function runner(p: Pen, x: number, y: number): void {
	p.fillStyle = '#0b8a45';
	p.fillRect(x, y, 256, 128);
	p.fillStyle = p.strokeStyle = '#ffffff';
	p.fillRect(x + 158, y + 16, 54, 96);
	p.lineWidth = 11;
	p.lineCap = 'round';
	p.beginPath();
	p.arc(x + 92, y + 26, 10, 0, 7);
	p.fill();
	for (const line of [
		[
			[84, 44],
			[72, 74]
		],
		[
			[72, 74],
			[96, 84],
			[92, 108]
		],
		[
			[72, 74],
			[58, 92],
			[36, 94]
		],
		[
			[82, 48],
			[106, 62],
			[122, 54]
		],
		[
			[82, 48],
			[60, 50],
			[50, 66]
		]
	]) {
		p.beginPath();
		for (const [u, v] of line) p.lineTo(x + u!, y + v!);
		p.stroke();
	}
}

export function hallSigns(): Texture {
	if (typeof document === 'undefined') return new DataTexture(new Uint8Array(4), 1, 1);
	const canvas = document.createElement('canvas');
	// As with the signs outside (look/signs.ts): a phone gets them half as large.
	const share = carry.side < FULL.side ? 0.5 : 1;
	[canvas.width, canvas.height] = [W * share, H * share];
	const p = canvas.getContext('2d')!;
	p.scale(share, share);
	p.fillStyle = '#3a2413';
	p.fillRect(0, 0, W, H);
	const write = (text: string, x: number, y: number, wide: number, ground: string, ink: string) => {
		p.fillStyle = ground;
		p.fillRect(x, y, wide, ROW);
		p.fillStyle = p.strokeStyle = ink;
		script(p, text, x + wide / 2, y + ROW / 2, wide, ROW);
	};
	LONG.forEach((name, i) =>
		write(name, 0, i * ROW, W, i % 2 ? '#e9dcb8' : '#5a1f16', i % 2 ? '#5a1f16' : GOLD)
	);
	WORDS.forEach((name, i) =>
		write(name, (i % 2) * (W / 2), (LONG.length + (i >> 1)) * ROW, W / 2, '#e9dcb8', '#6a1f18')
	);
	// Round the shields the picture is clear, so the pane they lie on has no corners.
	p.clearRect(0, H - PLATES, W, PLATES);
	for (let n = 0; n < 8; n++) shield(p, n, n * PLATES, H - PLATES);
	[...'ABCDEFGH'].forEach((sign, n) => {
		block(p, sign, n * 128, H - PLATES - 128);
	});
	runner(p, 1024, H - PLATES - 128);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = NoColorSpace;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.anisotropy = 8;
	return texture;
}
