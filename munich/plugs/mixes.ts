// The city's parts, once for each mix the shots ahead will show. What a mix does not change is one
// and the same part in all of them, so old and new stand side by side for a wipe.
import type { Object3D } from 'three';
import { type Choices, everywhere, type Mix, type Spot } from './choice';
import type { Chosen } from './chosen';
import { type Plugs, why } from './index';
import { type Drawn, holds } from './shader';
import type { Builder, Cost } from './slot';

/** Two of a kind may be built at once. So what a part shares with others it sets in `enter`. */
export type Stands = {
	object: Object3D;
	/** What it draws beside its object: full-screen steps, each with the picture it draws into. */
	draws?: readonly Drawn[];
	cost?: Cost;
	enter?(): void;
	leave?(): void;
	dispose(): void;
};
type Stage<P> = { mix: Mix; from?: Chosen; parts: P[] };

/** What is inside a part, 'trees.species.lime'. Whole parts change hands in engine/mixer.ts. */
const ours = (slot: string) => slot.includes('.');
const under = (a: Mix, b: Mix): boolean => {
	for (const slot in a) if (a[slot] !== b[slot] && ours(slot)) return false;
	return true;
};
/** Asked twice in every frame, so nothing is sorted or joined here. */
const alike = (a: Mix, b: Mix) => under(a, b) && under(b, a);

export class Mixes<P extends Stands> {
	/** Everything built and not yet dropped, and of that what the shots ahead show: our own first. */
	private stages = new Set<Stage<P>>();
	private ready: Stage<P>[] = [];
	private now: Stage<P> = { mix: {}, parts: [] };
	/** What is in the scene at this moment. */
	private shown: P[] = [];
	/** Parts that stopped in a frame, and whether they are the city's own. They never come back. */
	private stopped = new WeakMap<P, boolean>();
	private busy: Promise<unknown> = Promise.resolve();

	constructor(
		private plugs: Plugs,
		/** One for each part. It gives nothing when its part has no place in the mix. */
		private builders: readonly (readonly [build: Builder<P | null>, key?: string])[],
		private scene: Object3D,
		/** Compiles the shaders of new parts, or throws. */
		private warm: (drawn: Drawn[]) => Promise<void>
	) {}

	/** Builds what these mixes need beside the running city, and frees what none of them shows. */
	prepare(mixes: readonly Mix[], world: Choices = {}, spot: Spot = {}): Promise<void> {
		const job = this.busy.then(async () => {
			const ready: Stage<P>[] = [];
			const has = (mix: Mix) => ready.some((stage) => alike(stage.mix, mix));
			for (const mix of [{}, ...mixes])
				if (!has(mix)) ready.push(await this.build(mix, world, spot));
			// What stands on the stage stays ready, or its next frame would find nothing.
			if (!has(this.now.mix)) ready.push(this.now);
			this.ready = ready;
			this.tidy();
		});
		this.busy = job.catch(() => {});
		return job;
	}

	/** Puts a mix on the stage. Nothing is built here, so it may happen twice in every frame. */
	show(mix: Mix): P[] {
		const next = this.ready.find((stage) => alike(stage.mix, mix));
		if (!next) throw new Error(`the mix ${JSON.stringify(mix)} was not prepared`);
		const { shown } = this;
		if (next.parts !== shown) {
			for (const part of shown) if (!next.parts.includes(part)) this.leave(part);
			for (const part of next.parts) if (!shown.includes(part)) this.enter(part);
			this.shown = next.parts;
		}
		this.now = next;
		return this.shown;
	}

	/**
	 * Tells every part on the stage about a frame. One that throws is taken down for good and the
	 * city's own mix stands in, so a bad part costs one frame and not the whole city.
	 */
	each(tell: (part: P) => void, told: readonly P[] = []): void {
		const { shown } = this;
		for (const part of shown)
			if (this.shown.includes(part) && !told.includes(part))
				try {
					tell(part);
				} catch (error) {
					this.stop(part, why(error));
				}
		// What was put up instead hears of this frame as well.
		if (this.shown !== shown) this.each(tell, shown);
	}

	private stop(part: P, reason: string): void {
		const own = this.ready[0]!.parts;
		const ours = own.includes(part);
		this.stopped.set(part, ours);
		const without = (parts: P[]) => parts.filter((one) => one !== part);
		const rest = without(own);
		// A mix goes on without one of the city's own parts, and gives way when its plug is at fault.
		for (const stage of this.ready)
			if (stage.parts.includes(part)) stage.parts = ours ? without(stage.parts) : rest;
		this.show(this.now.mix);
		this.plugs.say(`${part.object.name || 'a part'} stopped in a frame: ${reason}`);
	}

	private async build(mix: Mix, world: Choices, spot: Spot): Promise<Stage<P>> {
		const known = new Set([...this.stages].flatMap((stage) => stage.parts));
		const rows = everywhere(Object.fromEntries(Object.entries(mix).filter(([slot]) => ours(slot))));
		const layers = [world, rows].filter((table) => Object.keys(table).length);
		const stage: Stage<P> = { mix, parts: [] };
		stage.from = await this.plugs.build(layers, spot, async (next) => {
			stage.parts = [];
			for (const builder of this.builders) {
				const part = await next.make(...builder);
				if (!part) continue;
				const ours = this.stopped.get(part);
				if (ours === false) throw new Error(`${part.object.name} stopped in a frame before`);
				if (!ours) stage.parts.push(part);
			}
			const fresh = stage.parts.filter((part) => !known.has(part));
			const drawn = fresh.flatMap(({ object, draws = [] }) => [{ object }, ...draws]);
			for (const [place, glsl] of next.shaders())
				if (!stage.parts.some(({ object, draws = [] }) => holds([{ object }, ...draws], glsl)))
					throw new Error(`${place}: no part names what it draws with this shader`);
			await this.warm(drawn);
		});
		for (const place of stage.from.unasked())
			this.plugs.say(`${place} is chosen, and nothing in the city asks for it yet`);
		this.stages.add(stage);
		return stage;
	}

	private enter(part: P): void {
		this.scene.add(part.object);
		part.enter?.();
	}

	private leave(part: P): void {
		part.leave?.();
		this.scene.remove(part.object);
	}

	private tidy(): void {
		for (const stage of this.stages)
			if (stage !== this.now && !this.ready.includes(stage)) {
				this.stages.delete(stage);
				stage.from?.drop();
			}
	}
}
