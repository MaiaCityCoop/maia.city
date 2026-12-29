// The words of a film painted into its picture, for a video file: the same lines at the same places
// as the page sets them (say.ts), which a file cannot hold as text.
import type { Said } from './program';
import { FACES, SPREAD_EM, between } from './say';

type Pen = CanvasRenderingContext2D;
const LINE = 1.3;

/** As few lines as fit, and among those the most even ones, as `text-wrap: balance` does it. */
export function broken(text: string, wide: (text: string) => number, most: number): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	const within = (limit: number) => {
		const lines: string[] = [];
		for (const word of words) {
			const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
			if (lines.length && wide(longer) <= limit) lines[lines.length - 1] = longer;
			else lines.push(word);
		}
		return lines;
	};
	const few = within(most);
	if (few.length < 2) return few;
	let [low, high] = [0, most];
	for (let i = 0; i < 12; i++) {
		const middle = (low + high) / 2;
		if (within(middle).length > few.length) low = middle;
		else high = middle;
	}
	return within(high);
}

/** Where the middle and the upper edge of a text lie, in pixels. */
export function placedText(
	{ place, anchor }: { place: readonly [number, number]; anchor: readonly [number, number] },
	{ width, high }: { width: number; high: number },
	[w, h]: readonly [number, number]
) {
	const share = (v: number) => between(v, 0, 1);
	return {
		middle: share(place[0]) * w - share(anchor[0]) * width + width / 2,
		top: share(place[1]) * h - share(anchor[1]) * high
	};
}

export function fontOf(s: Said, high: number, family: string): string {
	const face = FACES[Math.round(between(s.face, 0, 2))];
	const weight = Math.round(between(s.weight, 100, 900));
	const size = between(s.size, 0, 0.5) * high;
	return `${s.lean > 0.5 ? 'italic' : 'normal'} ${weight} ${size}px ${face === 'inherit' ? family : face}`;
}

/** One text over a picture of w × h pixels. */
export function write(pen: Pen, s: Said, [w, h]: readonly [number, number], family: string) {
	const size = between(s.size, 0, 0.5) * h;
	const [r, g, b, a] = s.color.map((v) => between(v, 0, 1));
	if (!size || !a) return;
	pen.save();
	pen.font = fontOf(s, h, family);
	if ('letterSpacing' in pen) pen.letterSpacing = `${between(s.spacing, -0.1, 2) * size}px`;
	pen.textAlign = 'center';
	pen.direction = /[\u0590-\u08ff]/.test(s.text) ? 'rtl' : 'ltr';
	const most = between(s.wide, 0, 1) * w;
	const wide = (text: string) => pen.measureText(text).width;
	const lines = broken(s.text, wide, most);
	const width = lines.length > 1 ? most : Math.min(wide(lines[0] ?? ''), most);
	const at = placedText(s, { width, high: lines.length * size * LINE }, [w, h]);
	const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText('x');
	const base = at.top + (size * LINE - up - down) / 2 + up;
	const all = (aside: number) =>
		lines.forEach((line, i) => pen.fillText(line, at.middle - aside, base + i * size * LINE));
	pen.globalAlpha = a;
	// Only the shadows first: the letters that throw them lie beside the picture.
	const aside = w * 2;
	pen.shadowColor = `rgb(0 0 0 / ${between(s.shade, 0, 1)})`;
	pen.shadowOffsetX = aside;
	for (const [y, blur] of SPREAD_EM) {
		pen.shadowOffsetY = y * size;
		pen.shadowBlur = blur * size;
		all(aside);
	}
	pen.shadowColor = 'transparent';
	pen.fillStyle = `rgb(${[r, g, b].map((v) => Math.round(v * 255)).join(' ')})`;
	all(0);
	pen.restore();
}
