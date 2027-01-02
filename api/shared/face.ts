// A face: one component of a screen that Maia shows in the chat (world facer of
// engine/abi/program.wit). What it is given, what it may answer and what a spot of it means are
// worked out here once, for the server that checks it and the page that shows it.
import type { Data, Json, Link } from './engine';
import { broken, emsOf } from './letters';

/** How many numbers each stroke of a drawing has, by its own number. */
export const STROKES: readonly number[] = [
	...[0, 0, 2, 2, 1, 0, 2, 2, 0, 6, 4, 6, 8, 5, 4, 0, 0, 0, 4, 3, 3, 1, 1, 1, 3, 6, 6, 6, 1, 4, 5],
	...[8, 1, 6]
];
const BOXED = 31;
const HIGH = 32;
const SPOT = 33;
/** The one thing a spot may ask for: tell Maia that it was picked. */
const PICK = 1;

/** The most one face may be: pixels high, numbers drawn with, spots to pick, rows it is given. */
export const FACE_MOST = { high: 4_000, strokes: 60_000, spots: 64, rows: 2_000 } as const;
/** How wide the boxes are in which every face is tried: a phone's, and the whole chat's. */
export const FACE_WIDTHS = [280, 560] as const;

/** A component in a screen, at the exact version that was checked, and what it is filled with. */
export type FaceCell = Link & {
	title: string;
	data: Data;
	/** Two halves stand beside each other where there is room. */
	half: boolean;
	/** The branch it is a draft on; only its maker sees it. */
	draft: string | null;
};
export type Screen = { id: string; title: string; cells: FaceCell[] };
/** The screens one turn showed. She may show one again to put it right: of those with the same title
 * or the same components and data only the last counts. */
export function screensIn(steps: readonly { screens?: Screen[] }[]): Screen[] {
	const all = steps.flatMap((s) => s.screens ?? []);
	const holds = (s: Screen) => JSON.stringify(s.cells.map(({ doc, data }) => [doc, data]));
	return all.filter(
		(s, n) => !all.slice(n + 1).some((l) => l.title === s.title || holds(l) === holds(s))
	);
}
/** What a person picked: which value of which component of which screen. */
export type Pick = { screen: string; cell: number; item: string };

export type Spot = { item: string; label: string; x: number; y: number; w: number; h: number };
export type Face = { high: number; spots: Spot[] };
type Drawn = { strokes: ArrayLike<number>; texts: readonly string[] };

const clean = (v: unknown) => String(v).split(/\s+/).join(' ').trim();

/** What a face is asked with. `ems` measures a text in letters 1 high: of each text the
 * program is told how wide a space is, and then each word, so that it knows where lines break. */
export function faceText(data: Data, ems: (text: string) => number): string {
	const rows: string[] = [];
	const walk = (value: Json | undefined, path: string[]) => {
		if (value === null || value === undefined) return;
		if (typeof value === 'object')
			for (const [name, v] of Object.entries(value)) walk(v, [...path, clean(name)]);
		else {
			rows.push(['data', ...path, clean(value)].join('\t'));
			if (typeof value !== 'string') return;
			const wide = [' ', ...clean(value).split(' ')].map((word) => ems(word).toFixed(3));
			rows.push(['ems', ...path, wide.join(' ')].join('\t'));
		}
	};
	walk(data, []);
	if (rows.length > FACE_MOST.rows) throw new Error('This is too much data for one face');
	return rows.join('\n');
}

/** The value at a path such as items.2; undefined when there is none. */
export function valueAt(data: Data, path: string): Json | undefined {
	let here: Json | undefined = data;
	for (const name of path.split('.')) {
		if (!here || typeof here !== 'object' || !Object.hasOwn(here, name)) return undefined;
		here = (here as Record<string, Json>)[name];
	}
	return here;
}

/** What something in the data is called, in the data's own words; '' when it has no name. */
export function labelAt(data: Data, path: string): string {
	const value = valueAt(data, path);
	if (value === null || value === undefined) return '';
	if (typeof value !== 'object') return clean(value).slice(0, 200);
	const { title, name, label } = value as Record<string, Json>;
	const own = [title, name, label].find((v) => typeof v === 'string' && v.trim());
	return own ? clean(own).slice(0, 200) : '';
}

/** What a pick says to Maia: words of the screen's data, never of the program that drew it. */
export function pickWords({ title, cells }: Screen, { cell, item }: Omit<Pick, 'screen'>) {
	const label = cells[cell] && labelAt(cells[cell].data, item);
	return label ? `I pick "${label}" on "${title}".` : null;
}

/** The texts that do not fit their boxes, which the page would end in three dots, and by how much. */
export function cutIn({ strokes, texts }: Drawn): string[] {
	const cut: string[] = [];
	for (let i = 0; i < strokes.length; i += STROKES[strokes[i]] + 1) {
		if (strokes[i] !== BOXED) continue;
		const [n, , , wide, size, weight, most] = Array.from(
			{ length: 7 },
			(_, k) => strokes[i + 1 + k]
		);
		const text = texts[n] ?? '';
		// A little too wide may be the table's fault, not the face's.
		const needs = (t: string) => (emsOf(t, weight) * size) / 1.03;
		const shown = broken(text, most, wide, needs).join(' ');
		if (shown !== text.split(/\s+/).join(' '))
			cut.push(
				`"${text.slice(0, 80)}" is shown as "${shown.slice(0, 80)}": ${Math.round(wide)} wide and at most ${most} lines high, it needs ${Math.ceil(emsOf(text, weight) * size)} on one line`
			);
	}
	return cut;
}

/** How high a face is and where it can be picked. Throws what is wrong with it. */
export function readFace({ strokes, texts }: Drawn, data: Data, wide: number): Face {
	if (strokes.length > FACE_MOST.strokes)
		throw new Error(`A face has at most ${FACE_MOST.strokes} numbers`);
	let high = 0;
	const spots: Spot[] = [];
	for (let i = 0; i < strokes.length; i += STROKES[strokes[i]] + 1) {
		const count = STROKES[strokes[i]];
		if (count === undefined || i + count >= strokes.length)
			throw new Error(`A face has a stroke nobody knows (${strokes[i]} at ${i})`);
		if (strokes[i] === HIGH) high = strokes[i + 1];
		if (strokes[i] !== SPOT) continue;
		const [text, x, y, w, h, intent] = Array.from({ length: count }, (_, k) => strokes[i + 1 + k]);
		const item = texts[text] ?? '';
		if (intent !== PICK) throw new Error(`A spot asks for something nobody knows (${intent})`);
		const label = labelAt(data, item);
		if (!label)
			throw new Error(`A spot names "${item.slice(0, 80)}", which has no title in the data`);
		spots.push({ item, label, x, y, w, h });
	}
	if (!(high >= 1 && high <= FACE_MOST.high))
		throw new Error(`A face says how high it is, 1 to ${FACE_MOST.high}, not ${high}`);
	if (spots.length > FACE_MOST.spots)
		throw new Error(`A face has at most ${FACE_MOST.spots} spots`);
	const out = spots.find(
		({ x, y, w, h }) =>
			!(w > 0 && h > 0 && x >= -1 && y >= -1 && x + w <= wide + 1 && y + h <= high + 1)
	);
	if (out) throw new Error(`The spot "${out.label}" is not inside its box`);
	return { high, spots };
}

/** Where between its spots, from left to right, a hand is: 1.5 is half way from the second to the
 * third. Before the first and after the last there is nothing more. */
export function alongSpots(spots: readonly Spot[], x: number): number {
	const at = spots.map((s) => s.x + s.w / 2);
	const after = at.findIndex((a) => a > x);
	if (after === 0 || !at.length) return 0;
	if (after < 0) return at.length - 1;
	return after - 1 + (x - at[after - 1]) / (at[after] - at[after - 1]);
}
