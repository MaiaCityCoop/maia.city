// Several fingers at once on a page in a browser, and what one wants to know of the page after.
import type { CDPSession, Page } from 'playwright';

type Point = { x: number; y: number; id: number };

export class Hand {
	private readonly points = new Map<number, Point>();

	constructor(
		private readonly tab: Page,
		private readonly line: CDPSession
	) {}

	/** The browser compares with the last list, so a finger that is missing in it has left. */
	private tell(type: 'touchStart' | 'touchMove' | 'touchEnd', timestamp?: number) {
		const touchPoints = [...this.points.values()];
		return this.line.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp });
	}

	async down(id: number, x: number, y: number): Promise<void> {
		this.points.set(id, { x, y, id });
		await this.tell('touchStart');
	}

	async to(...moves: [id: number, x: number, y: number][]): Promise<void> {
		for (const [id, x, y] of moves) this.points.set(id, { x, y, id });
		await this.tell('touchMove');
	}

	async up(id: number): Promise<void> {
		this.points.delete(id);
		await this.tell(this.points.size ? 'touchMove' : 'touchEnd');
	}

	/** Moves fingers evenly from where they are, a step for each picture of the page. */
	async glide(steps: number, ...ends: [id: number, x: number, y: number][]): Promise<void> {
		const from = ends.map(([id]) => ({ ...this.points.get(id)! }));
		for (let i = 1; i <= steps; i++) {
			const k = i / steps;
			await this.to(
				...ends.map(([id, x, y], n): [number, number, number] => {
					const { x: a, y: b } = from[n]!;
					return [id, a + (x - a) * k, b + (y - b) * k];
				})
			);
			await this.frames(1);
		}
	}

	/** One finger that flicks away and lifts, as fast as a real one however slow the page draws. */
	async flick(id: number, dx: number, dy: number, ms = 80): Promise<void> {
		const { x, y } = this.points.get(id)!;
		await Bun.sleep(ms + 20);
		const [start, sent] = [Date.now() - ms, [] as Promise<unknown>[]];
		for (let i = 1; i <= 6; i++) {
			this.points.set(id, { x: x + (dx * i) / 6, y: y + (dy * i) / 6, id });
			sent.push(this.tell('touchMove', (start + (ms * i) / 6) / 1000));
		}
		this.points.delete(id);
		sent.push(this.tell('touchEnd', (start + ms) / 1000));
		await Promise.all(sent);
	}

	async tap(x: number, y: number, id = 0): Promise<void> {
		await this.down(id, x, y);
		await Bun.sleep(40);
		await this.up(id);
	}

	/** Waits for so many frames of the city. */
	frames(n: number): Promise<unknown> {
		return this.tab.evaluate(async (count) => {
			const seen = globalThis as unknown as { frames: number };
			const until = seen.frames + count;
			while (seen.frames < until) await new Promise((done) => requestAnimationFrame(done));
		}, n);
	}
}

/** Where the eye is and what the mover does. */
export const eye = (tab: Page) =>
	tab.evaluate(() => {
		const { mover: m } = globalThis as unknown as {
			mover: {
				cam: { x: number; y: number; z: number; yaw: number; pitch: number };
				view: { zoom: number };
				aim: number;
				way: string;
				walker: { x: number; y: number; z: number };
				grip: { at: { x: number; y: number; z: number } | null } | null;
			};
		};
		const { x, y, z, yaw, pitch } = m.cam;
		return { x, y, z, yaw, pitch, zoom: m.view.zoom, aim: m.aim, way: m.way, at: m.grip?.at };
	});

/** Where on the screen a point of the city is. */
export const seenAt = (tab: Page, at: { x: number; y: number; z: number }) =>
	tab.evaluate(({ x, y, z }) => {
		const { city } = globalThis as unknown as {
			city: { camera: { position: { clone(): { set(...v: number[]): any } } } };
		};
		const p = city.camera.position.clone().set(x, y, z).project(city.camera);
		return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
	}, at);

export type Box = { name: string; x: number; y: number; w: number; h: number; text: number };

/** Everything on the screen that one can see and that is not the city. */
export const boxes = (tab: Page): Promise<Box[]> =>
	tab.evaluate(() => {
		const parts = {
			...{ menu: '.munich-menu', stick: '.munich-stick', hint: '.munich-hint' },
			...{ up: '.munich-ways .up', down: '.munich-ways .down', tip: '.munich-tip' },
			...{ tabs: 'nav', panel: '.munich-panel', notice: '.munich-notice' }
		};
		return Object.entries(parts).flatMap(([name, query]) => {
			const node = document.querySelector<HTMLElement>(query);
			if (!node) return [];
			const { x, y, width: w, height: h } = node.getBoundingClientRect();
			const style = getComputedStyle(node);
			const hidden = !w || style.visibility === 'hidden' || Number(style.opacity) < 0.5;
			return hidden ? [] : [{ name, x, y, w, h, text: Number.parseFloat(style.fontSize) }];
		});
	});
