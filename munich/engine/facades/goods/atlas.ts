// One picture for all shops: the names, and under them strips of goods. The shader cuts what it
// needs out of it, so a shop costs no picture of its own.
import { CanvasTexture, DataTexture, RepeatWrapping, type Texture } from 'three';
import { carry, FULL } from '../../render/carry';
import { bottles, bread, flowers } from './food';
import { ENDS, letter, NAMES, SHOWS, STALLS, YARDS } from './names';
import type { Pen } from './pen';
import { books, jewels, papers } from './things';
import { clothes, leather } from './wear';

const SIZE = 2048;
export const CELL = { columns: 4, wide: 512, high: 64 } as const;
/** From the top: where each strip starts, how high it is, and how many metres that stands for. */
const STRIPS = [
	{ name: 'clothes', paint: clothes, from: 832, high: 256, metres: 2 },
	{ name: 'flowers', paint: flowers, from: 1088, high: 192, metres: 1.28 },
	{ name: 'leather', paint: leather, from: 1280, high: 128, metres: 0.64 },
	{ name: 'bread', paint: bread, from: 1408, high: 128, metres: 0.64 },
	{ name: 'bottles', paint: bottles, from: 1536, high: 128, metres: 0.44 },
	{ name: 'books', paint: books, from: 1664, high: 128, metres: 0.44 },
	{ name: 'jewels', paint: jewels, from: 1792, high: 128, metres: 0.44 },
	{ name: 'papers', paint: papers, from: 1920, high: 128, metres: 0.44 }
] as const;

/** The names' widths go into the first pixels of their cells, as grey: the shader centres by them. */
export function signs(): Texture {
	if (typeof document === 'undefined') return new DataTexture(new Uint8Array(4), 1, 1);
	const canvas = document.createElement('canvas');
	// Half as fine on a phone, where this one sheet would take 22 megabytes of the card.
	const share = carry.side < FULL.side ? 0.5 : 1;
	canvas.width = canvas.height = SIZE * share;
	const pen = canvas.getContext('2d') as Pen;
	pen.scale(share, share);
	pen.fillStyle = '#000';
	const { columns, wide, high } = CELL;
	pen.fillRect(0, 0, SIZE, Math.ceil((NAMES.length + YARDS.length) / columns) * high);
	letter(pen, columns, wide, high).forEach((share, i) => {
		const grey = Math.round(share * 255);
		pen.fillStyle = `rgb(${grey},${grey},${grey})`;
		pen.fillRect((i % columns) * wide, Math.floor(i / columns) * high, 4, 4);
	});
	for (const { paint, from, high: tall } of STRIPS) {
		pen.save();
		pen.beginPath();
		// A gap between the strips keeps them apart when the picture is made small.
		pen.rect(0, from + 4, SIZE, tall - 4);
		pen.clip();
		pen.translate(0, from + 4);
		paint(pen, SIZE, tall - 4);
		pen.restore();
	}
	const texture = new CanvasTexture(canvas);
	texture.premultiplyAlpha = true;
	// A strip of goods goes on for ever along the street.
	texture.wrapS = RepeatWrapping;
	texture.anisotropy = 8;
	return texture;
}

const f = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(6)));
const strip = (name: (typeof STRIPS)[number]['name']) => {
	const { from, high, metres } = STRIPS.find((s) => s.name === name)!;
	return `vec3(${f(1 - (from + high) / SIZE)}, ${f(high / SIZE)}, ${f(metres)})`;
};

/** The same numbers for the shader. */
export const ATLAS = /* glsl */ `
const float TRADES = ${f(NAMES.length)};
/** What a trade shows: ${SHOWS.map((s, i) => `${i} ${s}`).join(', ')}. */
float showOf(float trade) {
	return ${ENDS.slice(0, -1)
		.map((end, i) => `trade < ${f(end)} ? ${f(i)} : `)
		.join('')}${f(SHOWS.length - 1)};
}
/** The trade of a market stall, as stallOf in names.ts. */
float stallOf(float first, float id) {
	float k = mod(first + id * 5.0, ${f(STALLS[0].count + STALLS[1].count)});
	return k < ${f(STALLS[0].count)} ? k + ${f(STALLS[0].from)} : k + ${f(STALLS[1].from - STALLS[0].count)};
}
/** Where a show's strip lies: its foot in the picture, its height there, and that height in metres. */
vec3 stripOf(float show) {
	return show < 0.5 ? ${strip('clothes')} : show < 1.5 ? ${strip('leather')}
		: show < 2.5 ? ${strip('bread')} : show < 3.5 ? ${strip('bottles')}
		: show < 4.5 ? ${strip('books')} : show < 5.5 ? ${strip('jewels')}
		: show < 6.5 ? ${strip('flowers')} : ${strip('papers')};
}
/** Goods from a strip at g, metres along and up; what they do not cover is clear. */
vec4 cutOut(vec2 g, vec3 strip) {
	if (g.y < 0.0 || g.y > strip.z * 0.965) return vec4(0.0);
	float scale = strip.y / strip.z;
	vec4 c = textureGrad(uSigns, vec2(g.x * scale, strip.x + g.y * scale), dFdx(vAt) * scale, dFdy(vAt) * scale);
	return vec4(pow(c.rgb / max(c.a, 0.02), vec3(2.2)), c.a);
}
/** One paper of the last strip, half as wide as high is 1: which < 16. */
vec4 paper(vec2 g, float which, float size) {
	if (abs(g.x) > 0.47 * size || abs(g.y) > 0.47 * size) return vec4(0.0);
	float scale = ${f(128 / SIZE)} / size;
	vec2 at = vec2((which + 0.5) * ${f(128 / SIZE)}, ${f(64 / SIZE)}) + g * vec2(-1.0, 1.0) * scale;
	vec4 c = textureGrad(uSigns, at, dFdx(vAt) * scale, dFdy(vAt) * scale);
	return vec4(pow(c.rgb / max(c.a, 0.02), vec3(2.2)), c.a);
}
/** The share of its cell that a name fills from side to side. */
float nameWide(float trade) {
	vec2 cell = vec2(mod(trade, ${f(CELL.columns)}), floor(trade / ${f(CELL.columns)}));
	// Counted in the pixels of the whole sheet, which a phone has at half its size.
	vec2 at = vec2(cell.x * ${f(CELL.wide)} + 1.0, ${f(SIZE - 2)} - cell.y * ${f(CELL.high)});
	return texelFetch(uSigns, ivec2(at * float(textureSize(uSigns, 0).x) / ${f(SIZE)}), 0).r;
}
/** The letters of a name around p = 0, in cells of so many metres high: 1 on a letter. */
float letters(vec2 p, float trade, float high) {
	const float LONG = ${f(CELL.wide / CELL.high)};
	vec2 cell = vec2(mod(trade, ${f(CELL.columns)}), floor(trade / ${f(CELL.columns)}));
	vec2 at = p * vec2(-1.0, 1.0) / vec2(high * LONG, high) + 0.5;
	if (at.x < 0.015 || at.x > 0.985 || at.y < 0.03 || at.y > 0.97) return 0.0;
	vec2 size = vec2(${f(CELL.wide / SIZE)}, ${f(CELL.high / SIZE)});
	vec2 uv = vec2(cell.x + at.x, 0.0) * size + vec2(0.0, 1.0 - (cell.y + 1.0 - at.y) * size.y);
	vec2 step_ = size / vec2(high * LONG, high);
	return textureGrad(uSigns, uv, dFdx(vAt) * step_, dFdy(vAt) * step_).r;
}
`;
