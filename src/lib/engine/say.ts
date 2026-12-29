// How what a program of type say answers is drawn. Programs are anybody's, so every number is taken
// back to what can be on a picture, and their words are only ever text.
import type { Said } from './program';

export const between = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);
const share = (v: number) => `${between(v, 0, 1) * 100}%`;
/** Close round the letters, and wider (down, blur): words stay readable on what is as bright as they are. */
export const SPREAD_EM = [
	[0, 0.12],
	[0, 0.3],
	[0.05, 0.5]
] as const;
export const FACES = ['inherit', 'serif', 'monospace'];

/** A text's style on a picture this many pixels high. */
export function styleOf(s: Said, high: number): Record<string, string> {
	const [r, g, b, a] = s.color;
	const [x, y] = s.anchor.map((v) => (v ? `-${share(v)}` : '0%'));
	return {
		left: share(s.place[0]),
		top: share(s.place[1]),
		transform: `translate(${x}, ${y})`,
		'font-size': `${between(s.size, 0, 0.5) * high}px`,
		'max-width': share(s.wide),
		color: `color(srgb ${[r, g, b].map((v) => between(v, 0, 1)).join(' ')})`,
		// Not in the colour: that would paint the letters and their shadow anew for every step of a
		// fade, over a picture that needs the GPU 60 times a second. A finished layer only blends.
		opacity: String(between(a, 0, 1)),
		'text-shadow': SPREAD_EM.map(
			([y, blur]) =>
				`0 ${y ? `${y}em` : 0} ${blur}em color-mix(in srgb, black ${share(s.shade)}, transparent)`
		).join(', '),
		'font-weight': String(Math.round(between(s.weight, 100, 900))),
		'font-style': s.lean > 0.5 ? 'italic' : 'normal',
		'letter-spacing': `${between(s.spacing, -0.1, 2)}em`,
		'font-family': FACES[Math.round(between(s.face, 0, 2))]
	};
}
