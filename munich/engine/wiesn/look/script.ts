// Letters as a sign painter makes them with a broad brush held aslant: every stroke of a letter is
// a line of points, and the brush gives it its thick and thin. So no font has to be on a machine.

/** x to the right, y up; small letters are 1 high. Strokes are divided by |, points by spaces. */
const LETTERS: Record<string, string> = {
	a: '.08,.78 .22,.95 .42,.82 .42,.18 .54,.05|.42,.58 .16,.5 .1,.22 .22,.05 .42,.2',
	b: '.08,1.55 .16,1.45 .16,.15 .3,.04 .5,.2 .5,.75 .36,.95 .16,.78',
	c: '.46,.82 .32,.95 .12,.75 .12,.25 .28,.05 .48,.18',
	d: '.2,1.5 .48,1.1 .5,.7 .5,.25 .34,.04 .12,.22 .12,.72 .3,.94 .5,.8',
	e: '.12,.5 .46,.66 .4,.9 .28,.95 .12,.75 .12,.25 .28,.05 .48,.2',
	f: '.44,1.5 .3,1.55 .18,1.35 .18,0 .1,-.2|0,.92 .42,.96',
	g: '.46,.85 .3,.95 .12,.75 .12,.3 .28,.1 .46,.28|.36,.95 .46,.85 .46,-.15 .28,-.42 .06,-.25',
	h: '.08,1.55 .16,1.45 .16,.04|.16,.76 .36,.95 .5,.78 .5,.2 .36,-.2',
	i: '.04,.92 .14,.8 .14,.18 .26,.04|.1,1.34 .2,1.24',
	k: '.08,1.55 .16,1.45 .16,.04|.16,.6 .34,.92 .46,.78 .2,.55 .36,.3 .52,.04',
	l: '.08,1.55 .16,1.45 .16,.18 .3,.04',
	m: '.04,.92 .14,.8 .14,.04|.14,.78 .32,.95 .42,.8 .42,.04|.42,.78 .6,.95 .7,.8 .7,.18 .82,.04',
	n: '.04,.92 .14,.8 .14,.04|.14,.76 .34,.95 .46,.8 .46,.18 .58,.04',
	o: '.3,.95 .12,.76 .12,.24 .3,.04 .5,.24 .5,.76 .3,.95',
	p: '.04,.92 .16,.8 .16,-.42|.16,.78 .34,.95 .5,.78 .5,.24 .32,.04 .16,.18',
	r: '.04,.92 .14,.8 .14,.18 .26,.04|.14,.76 .3,.95 .42,.82',
	s: '.44,.84 .28,.95 .12,.78 .2,.58 .42,.42 .46,.22 .3,.04 .08,.16',
	ß: '.02,-.3 .14,-.05 .16,1.1 .28,1.48 .44,1.3 .3,.92 .5,.6 .46,.16 .28,.04',
	t: '.2,1.25 .2,.2 .34,.04 .46,.14|.04,.92 .42,.94',
	u: '.04,.92 .14,.8 .14,.2 .28,.04 .46,.2|.38,.94 .46,.84 .46,.18 .58,.04',
	v: '.04,.94 .14,.82 .14,.24 .3,.04 .48,.3 .48,.72 .34,.95',
	w: '.04,.94 .14,.82 .14,.24 .28,.04 .42,.24 .42,.86|.42,.24 .58,.04 .74,.3 .74,.72 .6,.95',
	z: '.1,.9 .46,.9 .16,.52 .4,.42 .42,.1 .2,-.2',
	A: '.1,1.2 .3,1.5 .6,1.3 .62,.2 .76,.04|.36,1.42 .2,.9 .2,.3 .06,.04|.2,.66 .6,.7',
	B: '.06,1.3 .2,1.45 .22,.15 .08,.04|.22,1.4 .46,1.5 .62,1.25 .46,.9 .24,.84|.46,.86 .68,.62 .66,.25 .42,.02 .2,.16',
	E: '.66,1.3 .44,1.5 .16,1.2 .14,.4 .36,.03 .68,.24|.16,.8 .54,.86',
	F: '.66,1.46 .36,1.36 .14,1.5|.36,1.36 .34,.2 .12,.02|.34,.8 .58,.86',
	G: '.64,1.28 .42,1.5 .14,1.2 .12,.4 .34,.03 .64,.22 .64,.74 .4,.8',
	H: '.1,1.3 .22,1.48 .24,.2 .08,.04|.24,.86 .5,1.02 .66,.8 .64,.2 .46,-.2',
	I: '.1,1.34 .3,1.5 .5,1.4 .34,1.2 .34,.24 .14,.04',
	K: '.1,1.3 .22,1.48 .24,.2 .08,.04|.62,1.46 .28,.84 .66,.06',
	L: '.1,1.3 .28,1.5 .28,.2 .1,.06 .4,.12 .66,.04',
	M: '.08,1.3 .2,1.46 .2,.2 .06,.04|.2,1.3 .4,1.5 .5,1.34 .5,.1|.5,1.3 .7,1.5 .82,1.34 .82,.2 .94,.04',
	P: '.1,1.3 .22,1.46 .22,-.2|.22,1.36 .46,1.5 .66,1.24 .62,.8 .24,.66',
	R: '.1,1.3 .22,1.46 .22,.04|.22,1.36 .46,1.5 .64,1.24 .58,.86 .24,.74|.42,.78 .5,.3 .72,.04',
	S: '.6,1.3 .4,1.5 .14,1.26 .24,.92 .56,.66 .6,.28 .36,.03 .08,.24',
	T: '.66,1.5 .3,1.36 .08,1.46|.4,1.38 .16,1 .14,.4 .36,.04 .64,.2',
	W: '.06,1.36 .18,1.46 .2,.3 .36,.04 .52,.26 .52,1.4|.52,.26 .7,.04 .86,.3 .84,1.1 .7,1.48',
	Z: '.12,1.4 .6,1.42 .18,.8 .5,.7 .56,.24 .28,.02 .06,.14'
};
const DOTS = '|.14,1.34 .22,1.26|.38,1.34 .46,1.26';
const SOFT: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u' };

type Line = (readonly [number, number])[];
type Letter = { lines: Line[]; wide: number };
export function letterOf(sign: string): Letter | null {
	const plain = SOFT[sign] ?? sign;
	const told = LETTERS[plain];
	if (!told) return null;
	const lines = (told + (plain === sign ? '' : DOTS))
		.split('|')
		.map((l) => l.split(' ').map((p) => p.split(',').map(Number) as [number, number]));
	return { lines, wide: Math.max(...lines.flat().map((p) => p[0])) + 0.16 };
}

type Pen = Pick<
	CanvasRenderingContext2D,
	'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'stroke' | 'lineWidth' | 'lineJoin'
>;
/** The brush: how wide, and how it is held. */
const [WIDE, HELD] = [0.215, 0.72];

/** How long a line is, in heights of its row, when nothing squeezes it. */
export const lengthOf = (text: string): number =>
	([...text].reduce((n, s) => n + (letterOf(s)?.wide ?? 0.42), 0) * 0.78) / 2.05;

/** Writes a line of text, its middle at x and y, in a box that is `wide` and `high`. */
export function script(
	pen: Pen,
	text: string,
	x: number,
	y: number,
	wide: number,
	high: number
): void {
	const letters = [...text].map((s) => (s === ' ' ? null : letterOf(s)));
	const long = letters.reduce((n, l) => n + (l ? l.wide : 0.42), 0);
	const size = Math.min((high * 0.78) / 2.05, (wide * 0.94) / long);
	const [bx, by] = [(Math.cos(HELD) * WIDE * size) / 2, (Math.sin(HELD) * WIDE * size) / 2];
	let at = x - (long * size) / 2;
	const foot = y + size * 0.6;
	pen.lineWidth = size * 0.045;
	pen.lineJoin = 'round';
	for (const letter of letters) {
		for (const line of letter?.lines ?? []) {
			const points = line.map(([u, v]) => [at + u * size, foot - v * size] as const);
			for (let i = 1; i < points.length; i++) {
				const [[ax, ay], [cx, cy]] = [points[i - 1]!, points[i]!];
				pen.beginPath();
				pen.moveTo(ax - bx, ay + by);
				pen.lineTo(ax + bx, ay - by);
				pen.lineTo(cx + bx, cy - by);
				pen.lineTo(cx - bx, cy + by);
				pen.closePath();
				pen.fill();
				pen.stroke();
			}
		}
		at += (letter ? letter.wide : 0.42) * size;
	}
}
