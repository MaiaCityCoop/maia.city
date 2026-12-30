// A film that is drawn, not built: its draw programs' strokes on one canvas, moment by moment. It
// stands where a Stage stands, so the page shows, measures and saves both kinds the same way.
import type { Manifest } from '../../../api/shared';
import type { FilmData } from './film';
import { Copies } from './copies';
import { asksFor, type Beside, clipsIn, type Layer, layered, play, seenBy } from './drawing';
import { Pace, type Size, sized } from './pace';
import { Programs } from './programs';
import { opened, type Open } from './sayings';
import type { Shown } from './cut';
import type { Screen } from './stage';

/** What the scenes are drawn for: how wide and high the picture is in their own numbers. */
const UNITS = { '16:9': [1920, 1080], '9:16': [1080, 1920] } as const;
/** One moment, worked out: what to draw, and what that took. */
type Drawn = { of: object; layers: Layer[]; programs: Record<string, number> };

/** A video as a drawing shows it: nothing until it has a picture. */
export const clipOf = (video: HTMLVideoElement): Beside['clip'] =>
	video.videoWidth ? { picture: video, size: [video.videoWidth, video.videoHeight] } : null;

export class Paper implements Screen<Drawn> {
	pace = new Pace();
	exact: Size | null = null;
	/** The film's clip of this moment, if there is one and its picture is here. */
	clip: (() => Beside['clip']) | null = null;
	readonly free = true;
	#programs = new Programs();
	#film: { open: Open[]; text: string; units: Size } | null = null;
	#pen: CanvasRenderingContext2D;
	#copies = new Copies();

	static open = async (canvas: HTMLCanvasElement) => new Paper(canvas, false);
	/** Paper one can see through, to lie over a world. */
	static over = (canvas: HTMLCanvasElement) => new Paper(canvas, true);
	private constructor(
		private canvas: HTMLCanvasElement,
		private clear: boolean
	) {
		const pen = canvas.getContext('2d', { alpha: clear });
		if (!pen) throw new Error('This browser gives no paper to draw on');
		this.#pen = pen;
	}
	/** `text` is the film and its timetable, row by row. */
	async show(m: Manifest, film: FilmData, text: string) {
		const open = await opened(m, film.draws);
		this.#film = { open, text, units: UNITS[film.shape ?? '16:9'] };
		await Promise.all([700, 800].map((w) => document.fonts.load(`${w} 60px ${this.#font}`)));
	}
	get #font() {
		return getComputedStyle(document.body).fontFamily;
	}
	async at(second: number, cover = false): Promise<Drawn | null> {
		const of = this.#film;
		if (!of) return null;
		const programs: Record<string, number> = {};
		const drawings = await Promise.all(
			of.open.map(async ({ doc, own, key, wasm }) => {
				const input = { seed: 1, params: own, ...asksFor(of.text, second, cover) };
				const { answer, ms } = await this.#programs.run(key, wasm, input);
				if (!('drawing' in answer)) throw new Error(`${doc.title} draws nothing`);
				programs[doc.id] = (programs[doc.id] ?? 0) + ms;
				return answer.drawing;
			})
		);
		return { of, layers: layered(drawings), programs };
	}
	draw({ of, layers, programs }: Drawn, { camera }: Pick<Shown, 'camera'>, most?: Size) {
		if (of !== this.#film) return null;
		const began = performance.now();
		const { units } = this.#film;
		const [w, h] = sized(this.canvas, this, most);
		this.#pen.setTransform(1, 0, 0, 1, 0, 0);
		this.#pen.clearRect(0, 0, w, h);
		this.#pen.setTransform(w / units[0], 0, 0, h / units[1], 0, 0);
		// Over a world the camera is the world's, and what lies there does not move with it.
		const view = this.clear ? null : seenBy(camera, units);
		const clip = this.clip?.();
		const seen = clip && this.#copies.of(clip, clipsIn(layers));
		play(this.#pen, layers, { font: this.#font, view, clip: seen });
		const strokes = layers.reduce((n, l) => n + l.strokes.length, 0);
		const took = performance.now() - began;
		return {
			programs,
			work: { places: layers.length, triangles: strokes },
			gpu: Promise.resolve(took)
		};
	}
	passes = () => ({});
	close() {
		this.#film = null;
		this.#programs.close();
		this.#copies.close();
	}
}
