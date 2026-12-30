// A video's picture as a drawing uses it. To ask a video for its picture is slow, some browsers take
// 5 ms each time, so one that is drawn more than once is asked for it once, and its soft copy is made
// small: what is blurred has nothing in it that more pixels would show.
import type { Beside } from './drawing';

type Clip = NonNullable<Beside['clip']>;
/** A canvas of this size to draw on. */
type Make = (wide: number, high: number) => CanvasRenderingContext2D;
/** The shorter side of the soft copy. Much smaller, and a browser would no longer leave it to the GPU. */
const SMALL = 288;
/** How many copies, each a little aside, are laid over each other. */
const TAPS = 24;

const onPage: Make = (wide, high) => {
	const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high });
	const pen = canvas.getContext('2d');
	if (!pen) throw new Error('This browser gives no paper to draw on');
	return pen;
};

export class Copies {
	#pens = new Map<string, CanvasRenderingContext2D>();
	constructor(private make = onPage) {}

	#pen(name: string, [wide, high]: readonly [number, number]) {
		const known = this.#pens.get(name);
		if (known?.canvas.width === wide && known.canvas.height === high) return known;
		const pen = this.make(wide, high);
		this.#pens.set(name, pen);
		return pen;
	}

	/** The browser frees canvases late unless it is told. */
	close() {
		for (const { canvas } of this.#pens.values()) canvas.width = 0;
		this.#pens.clear();
	}

	/** The clip for one picture in which it is drawn so many times. */
	of(clip: Clip, times: number): Clip {
		if (times < 2) return clip;
		const { size } = clip;
		const whole = this.#pen('whole', size);
		whole.drawImage(clip.picture, 0, 0, ...size);
		return { picture: whole.canvas, size, soft: this.#soft(whole.canvas, size) };
	}

	/** Soft over a share of its shorter side, all around each spot. */
	#soft(picture: CanvasImageSource, size: Clip['size']) {
		const made = new Map<number, CanvasImageSource>();
		const k = SMALL / Math.min(...size);
		const small = size.map((n) => Math.round(n * k)) as [number, number];
		return (share: number) => {
			const known = made.get(share);
			if (known) return known;
			const less = this.#pen('less', small);
			less.imageSmoothingQuality = 'high';
			less.drawImage(picture, 0, 0, ...small);
			const pen = this.#pen(`soft ${made.size}`, small);
			for (let i = 0; i < TAPS; i++) {
				const far = share * SMALL * Math.sqrt((i + 0.5) / TAPS);
				const turn = i * 2.399963;
				pen.globalAlpha = 1 / (i + 1);
				pen.drawImage(less.canvas, Math.cos(turn) * far, Math.sin(turn) * far);
			}
			made.set(share, pen.canvas);
			return pen.canvas;
		};
	}
}
