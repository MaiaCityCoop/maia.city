// Hair and what is worn on it: volumes of hair (volume.ts) in the cuts of styles.ts, and hats,
// caps and hoods, which are shells over the same skull.
import { isMeasured, measuredHair, measuredHat } from '../measured';
import { B } from '../motion/bones';
import { between } from '../random';
import { soft } from './grow/field';
import { brim, visor } from './hats';
import { type Fine, KNITTED, MARKS, PAINT } from './paint';
import { type Hold, type Ring, Shape, type V3 } from './shape';
import { type Comb, STYLES, stylesOf } from './styles';
import { hangs, HEM, over, tied, toward, volume } from './volume';

export { HEM } from './volume';

export type Hair =
	| 'short'
	| 'long'
	| 'bun'
	| 'fringe'
	| 'beanie'
	| 'cap'
	| 'bald'
	| 'hood'
	| 'sunhat';

const FACE: Hold = [B.head, 0, 0];

/** A shell over the skull down to a line, given as the angle it reaches at every side. */
function shell(
	s: Shape,
	line: (round: number) => number,
	off: (t: number, round: number) => number,
	sides: number,
	rows: number
): void {
	const rings: Ring[] = [];
	for (let r = 0; r <= rows; r++) {
		const points = Array.from({ length: sides }, (_, i): V3 => {
			const round = Math.PI * (1 - (i / sides) * 2);
			const first = 0.07 + 0.08 * soft(0.8, 1.1, Math.abs(round));
			const t = r ? first + ((1 - first) * (r - 1)) / (rows - 1) : 0;
			const up = between(line(round), Math.PI / 2, t);
			return over(toward(round, r === rows ? Math.PI / 2 : up), off(t, round));
		});
		rings.push({ points, shade: r === 0 ? HEM : 1, holds: points.map(hangs) });
	}
	s.loft(rings);
}

function grow(s: Shape, c: Comb, fine: Fine, hat = false): void {
	volume(s, c, fine, hat);
	if (c.tie) tied(s, c, fine);
}

const HATS = {
	beanie: { line: (r: number) => 0.02 + 0.3 * soft(1.7, 0.6, Math.abs(r)), off: 0.013 },
	cap: { line: (r: number) => 0.17 + 0.17 * Math.cos(r), off: 0.0095 },
	sunhat: { line: (r: number) => 0.2 + 0.08 * Math.cos(r), off: 0.014 },
	hood: { line: (r: number) => -0.95 + 1.35 * soft(1.35, 0.75, Math.abs(r)), off: 0.026 }
} as const;

/** `style` counts through the ways a kind of hair is cut and combed. */
export function hairOf(kind: Hair, fine: Fine, style = 0): Shape {
	const s = new Shape().with(PAINT.hair, FACE);
	if (kind === 'bald') return s;
	if (kind === 'short' || kind === 'long' || kind === 'bun' || kind === 'fringe') {
		const names = stylesOf(kind);
		if (isMeasured()) return measuredHair(names[style % names.length]!, fine);
		grow(s, STYLES[names[style % names.length]!]!, fine);
		return s;
	}
	if (isMeasured()) return measuredHat(kind, fine, style);
	const { line, off } = HATS[kind];
	// Women's hats come with long hair: a sun hat, and a knitted one, which either wears.
	const under = kind === 'cap' ? 'undercap' : 'underhat';
	// Under a cap only a rim of hair shows, under the others all that falls to the shoulders.
	const near: Fine = fine === 'closest' ? kind === 'cap' || 'closest' : false;
	if (kind !== 'hood' && fine) grow(s, STYLES[under]!, near, true);
	s.with(kind === 'hood' ? PAINT.top : PAINT.accent, FACE);
	// Its mark tells the shader that it is knitted.
	if (kind === 'beanie') s.marked(KNITTED / MARKS);
	const sides = fine === 'closest' ? 24 : fine ? 14 : 10;
	const rib = kind === 'beanie' ? 0.006 : 0;
	const high =
		kind === 'cap' ? 0.007 : kind === 'sunhat' ? 0.02 : kind === 'beanie' ? 0.012 : 0.004;
	shell(
		s,
		line,
		(t, round) =>
			off +
			rib * soft(0.28, 0.2, t) +
			high * Math.sin(Math.PI * Math.min(t * 1.2, 1)) * (0.7 + 0.3 * Math.cos(round)),
		sides,
		fine === 'closest' ? 8 : 4
	);
	if (kind === 'sunhat') brim(s, fine);
	if (kind === 'cap') visor(s, (round) => over(toward(round, line(round)), off - 0.001), fine);
	return s;
}
