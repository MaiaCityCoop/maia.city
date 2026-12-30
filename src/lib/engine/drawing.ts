// Plays what draw programs answer on a canvas: strokes as numbers, each its place in ALL and then
// its own numbers. Programs are anybody's: a stroke nobody knows is an error, and none reaches more
// than this canvas.
import type { Drawing } from './program';

type Pen = CanvasRenderingContext2D;
/** The paper as a camera sees it that stands right before it: which spot is in the middle, and how
 * much larger than the whole sheet. */
export type View = {
	middle: readonly [number, number];
	scale: number;
	units: readonly [number, number];
};
/** What a drawing may show besides its strokes, and the letters it is written in. */
export type Beside = {
	font: string;
	/** Where the film's camera stands. Without one the sheet is seen as it is. */
	view?: View | null;
	/** The film's clip of this moment: its picture, and how wide and high it is. */
	clip?: {
		picture: CanvasImageSource;
		size: readonly [number, number];
		/** The same, blurred over this share of its shorter side. */
		soft?: (share: number) => CanvasImageSource;
	} | null;
};
type Play = (c: Pen, n: Float32Array, i: number, texts: readonly string[], b: Beside) => void;
/** How many numbers it has, and what it does with them from the first on. */
type Stroke = readonly [count: number, play: Play];

const color = (n: Float32Array, i: number) => `color(srgb ${n[i]} ${n[i + 1]} ${n[i + 2]})`;
/** Which text, its place, its size and weight, and whether it begins there or has its middle there. */
function lettered(c: Pen, n: Float32Array, i: number, texts: readonly string[], { font }: Beside) {
	c.font = `${n[i + 4]} ${n[i + 3]}px ${font}`;
	c.textAlign = n[i + 5] ? 'left' : 'center';
	c.textBaseline = 'middle';
	return texts[n[i]] ?? '';
}
/** As large as it must be to fill the place, its middle in the middle. */
export function filling(
	[w, h]: readonly [number, number],
	[wide, high]: readonly [number, number]
) {
	const k = Math.min(w / wide, h / high);
	const [sw, sh] = [wide * k, high * k];
	return [(w - sw) / 2, (h - sh) / 2, sw, sh] as const;
}
function clipped(c: Pen, n: Float32Array, i: number, { clip }: Beside) {
	if (!clip) return;
	const [wide, high] = [n[i + 2], n[i + 3]];
	c.drawImage(clip.picture, ...filling(clip.size, [wide, high]), n[i], n[i + 1], wide, high);
}
/** The same, soft. The soft picture is smaller than the clip, and cut in the same shares. */
function softly(c: Pen, n: Float32Array, i: number, { clip }: Beside) {
	if (!clip?.soft) return;
	const [wide, high, far] = [n[i + 2], n[i + 3], n[i + 4]];
	const [x, y, w, h] = filling(clip.size, [wide, high]);
	const from = clip.soft(far / wide / (Math.min(...clip.size) / w)) as HTMLCanvasElement;
	const [kx, ky] = [from.width / clip.size[0], from.height / clip.size[1]];
	c.drawImage(from, x * kx, y * ky, w * kx, h * ky, n[i], n[i + 1], wide, high);
}

/** The strokes by their numbers, as engine/abi/program.wit names them. */
const ALL: readonly Stroke[] = [
	[0, (c) => c.save()],
	[0, (c) => c.restore()],
	[2, (c, n, i) => c.translate(n[i], n[i + 1])],
	[2, (c, n, i) => c.scale(n[i], n[i + 1])],
	[1, (c, n, i) => c.rotate(n[i])],
	[0, (c) => c.beginPath()],
	[2, (c, n, i) => c.moveTo(n[i], n[i + 1])],
	[2, (c, n, i) => c.lineTo(n[i], n[i + 1])],
	[0, (c) => c.closePath()],
	[6, (c, n, i) => c.bezierCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], n[i + 5])],
	[4, (c, n, i) => c.quadraticCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3])],
	[6, (c, n, i) => c.arc(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], !!n[i + 5])],
	[
		8,
		(c, n, i) =>
			c.ellipse(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], n[i + 5], n[i + 6], !!n[i + 7])
	],
	[5, (c, n, i) => c.arcTo(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4])],
	[4, (c, n, i) => c.rect(n[i], n[i + 1], n[i + 2], n[i + 3])],
	[0, (c) => c.fill()],
	[0, (c) => c.stroke()],
	[0, (c) => c.clip()],
	[4, (c, n, i) => c.fillRect(n[i], n[i + 1], n[i + 2], n[i + 3])],
	[3, (c, n, i) => void (c.fillStyle = color(n, i))],
	[3, (c, n, i) => void (c.strokeStyle = color(n, i))],
	[1, (c, n, i) => void (c.globalAlpha = n[i])],
	[1, (c, n, i) => void (c.lineWidth = n[i])],
	[1, (c, n, i) => void ([c.lineCap, c.lineJoin] = n[i] ? ['round', 'round'] : ['butt', 'miter'])],
	[
		3,
		(c, n, i) => {
			c.setLineDash(n[i] || n[i + 1] ? [n[i], n[i + 1]] : []);
			c.lineDashOffset = n[i + 2];
		}
	],
	[6, (c, n, i, t, b) => c.fillText(lettered(c, n, i, t, b), n[i + 1], n[i + 2])],
	[6, (c, n, i, t, b) => c.strokeText(lettered(c, n, i, t, b), n[i + 1], n[i + 2])],
	[6, (c, n, i) => c.transform(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], n[i + 5])],
	[1, () => {}],
	[4, (c, n, i, _, b) => clipped(c, n, i, b)],
	[5, (c, n, i, _, b) => softly(c, n, i, b)]
];
/** From here on it lies at this height over the picture; what comes before the first is not seen. */
const LAYER = 28;
const CLIP = 29;
const SOFT = 30;

export type Layer = { z: number; strokes: Float32Array; texts: readonly string[] };
/** Several programs' drawings as one picture's layers, from the lowest up. */
export function layered(drawings: readonly Drawing[]): Layer[] {
	const out: Layer[] = [];
	for (const { strokes, texts } of drawings) {
		let from = -1;
		const end = (to: number) => {
			if (from >= 0)
				out.push({ z: strokes[from + 1], strokes: strokes.subarray(from + 2, to), texts });
		};
		for (let i = 0; i < strokes.length; ) {
			const count = ALL[strokes[i]]?.[0];
			if (count === undefined || i + count >= strokes.length)
				throw new Error(`A drawing has a stroke nobody knows (${strokes[i]} at ${i})`);
			if (strokes[i] === LAYER) {
				end(i);
				from = i;
			}
			i += count + 1;
		}
		end(strokes.length);
	}
	return out.sort((a, b) => a.z - b.z);
}

/** How often these layers draw the film's clip; a soft one counts as two, for it needs a copy. */
export function clipsIn(layers: readonly Layer[]) {
	let times = 0;
	for (const { strokes } of layers)
		for (let i = 0; i < strokes.length; i += ALL[strokes[i]][0] + 1)
			times += strokes[i] === CLIP ? 1 : strokes[i] === SOFT ? 2 : 0;
	return times;
}

/** What a draw program is asked: the film's time and its rows. Its cover is no second of it. */
export const asksFor = (text: string, second: number, cover = false) => ({
	tick: Math.round(second * 60),
	text: cover ? `${text}\ncover\tshown\ttrue` : text
});

/** The camera that built films have, before a sheet that lies at 0, in the sheet's own units: `eye`,
 * `look` and `fov`, one after the other. It looks straight at the spot it looks at. */
export function seenBy(camera: readonly number[], units: View['units']): View | null {
	const [, , eye, x, y, look, fov] = camera;
	const far = Math.abs(eye - look);
	if (!(far > 0)) return null;
	const scale = units[1] / (2 * far * Math.tan((fov * Math.PI) / 360));
	return { middle: [x, y], scale, units };
}

/** From this height on a layer lies over the picture, as words do, and no camera moves it. */
const OVER = 9;

/** Draws the layers, each with a pen as it was when the picture began. */
export function play(c: Pen, layers: readonly Layer[], beside: Beside) {
	const { view } = beside;
	for (const { z, strokes, texts } of layers) {
		let deep = 0;
		c.save();
		if (view && z < OVER) {
			c.translate(view.units[0] / 2, view.units[1] / 2);
			c.scale(view.scale, view.scale);
			c.translate(-view.middle[0], -view.middle[1]);
		}
		for (let i = 0; i < strokes.length; ) {
			const op = strokes[i];
			const [count, stroke] = ALL[op];
			if (op === 0) deep++;
			// One restore too many would take the pen from the next layer.
			if (op !== 1 || deep-- > 0) stroke(c, strokes, i + 1, texts, beside);
			if (deep < 0) deep = 0;
			i += count + 1;
		}
		while (deep-- > 0) c.restore();
		c.restore();
	}
}
