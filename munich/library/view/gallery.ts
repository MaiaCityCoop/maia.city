// The one renderer of the library and everything that is built for it. Things are built when they
// are first looked at and leave the graphics card when many others have been looked at since.
import { Box3, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';
import { installSunlight } from '../../engine/render/sunlight';
import type { Day } from './day';
import { type Box, STILL } from './frame';
import { type Sight, type Size, Studio } from './studio';
import { nameOf, type Source, type Thing, type Wish } from './thing';

/** Built things kept at hand. */
const HELD = 10;
/** A place has no edges to frame, so one looks at what lies this far around one. */
const AROUND: Box = { low: [-5, 0, -5], high: [5, 5.5, 5] };

function boxOf(object: Sight['object']): Box {
	const { min, max } = new Box3().setFromObject(object);
	return min.x > max.x
		? { low: [-0.5, 0, -0.5], high: [0.5, 1, 0.5] }
		: { low: min.toArray(), high: max.toArray() };
}

export class Gallery {
	readonly canvas = document.createElement('canvas');
	readonly renderer: WebGLRenderer;
	readonly studio: Studio;
	private readonly built = new Map<string, Promise<Sight>>();
	/** Things somebody holds on to: they stay, however many others come. */
	private readonly holds = new Map<string, number>();
	private turn: Promise<unknown> = Promise.resolve();
	private sky?: Promise<Day>;

	constructor(readonly source: Source) {
		// The opened thing's light changes three's own shaders for the whole page. Before anything is
		// built is the only good moment: a material made earlier would lack what they ask for.
		installSunlight();
		this.renderer = new WebGLRenderer({
			canvas: this.canvas,
			alpha: true,
			powerPreference: 'high-performance'
		});
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.studio = new Studio(this.renderer);
	}

	/** A thing, built or found. Whoever keeps it longer than a picture says so with `hold`. */
	sight(thing: Thing, wish: Wish): Promise<Sight> {
		const name = nameOf(thing, wish);
		let sight = this.built.get(name);
		if (sight) this.built.delete(name);
		else {
			sight = this.source.show(thing, wish).then(async (object) => {
				this.studio.wake(object);
				if (object.under) return { object, box: AROUND };
				return { object, box: await this.studio.measure(object, boxOf(object)) };
			});
			sight.catch(() => this.built.delete(name));
		}
		this.built.set(name, sight);
		this.tidy();
		return sight;
	}

	/** The city's own sky and light: large, so it is only fetched once something asks for it. */
	day(): Promise<Day> {
		this.sky ??= import('./day').then(({ Day }) => new Day(this.renderer));
		return this.sky;
	}

	hold(name: string): () => void {
		this.holds.set(name, (this.holds.get(name) ?? 0) + 1);
		return () => {
			const left = (this.holds.get(name) ?? 1) - 1;
			if (left) this.holds.set(name, left);
			else this.holds.delete(name);
			this.tidy();
		};
	}

	private tidy(): void {
		let over = this.built.size - HELD;
		for (const [name, sight] of this.built) {
			if (over-- <= 0) return;
			if (this.holds.has(name)) continue;
			this.built.delete(name);
			void sight.then(({ object }) => object.dispose?.()).catch(() => {});
		}
	}

	/** Draws a small picture. They wait for each other, so the page stays quick. */
	picture(thing: Thing, wish: Wish, size: Size): Promise<Blob> {
		return this.next(async () => {
			const release = this.hold(nameOf(thing, wish));
			try {
				const sight = await this.sight(thing, wish);
				if (!sight.object.under) return await toBlob(await this.studio.picture(sight, size, STILL));
				return await toBlob((await this.day()).picture(sight, size));
			} finally {
				release();
			}
		});
	}

	/** One picture at a time, with a breath between two, so the page stays quick. */
	private next<T>(work: () => Promise<T>): Promise<T> {
		const mine = this.turn.then(breath).then(work);
		this.turn = mine.catch(() => {});
		return mine;
	}

	dispose(): void {
		for (const sight of this.built.values())
			void sight.then(({ object }) => object.dispose?.()).catch(() => {});
		this.studio.dispose();
		void this.sky?.then((day) => day.dispose());
		this.renderer.dispose();
	}
}

const breath = () =>
	new Promise<void>((resolve) => {
		if ('requestIdleCallback' in globalThis) requestIdleCallback(() => resolve(), { timeout: 120 });
		else setTimeout(resolve, 16);
	});

function toBlob(picture: ImageData | HTMLCanvasElement): Promise<Blob> {
	let canvas = document.createElement('canvas');
	if (picture instanceof ImageData) {
		canvas.width = picture.width;
		canvas.height = picture.height;
		canvas.getContext('2d')!.putImageData(picture, 0, 0);
	} else canvas = picture;
	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/webp', 0.9)
	);
}
