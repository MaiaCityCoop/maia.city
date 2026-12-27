// The football stadium on Grünwalder Straße. From far away it is one small shape (build/speck.ts),
// and nothing else is made before the eye is within 900 metres; then the building grows a few
// milliseconds in every frame, and after it whoever plays and watches (guests.ts). Everything hangs
// in one group that is turned and set down on the high bank, so all who build here think in the
// stadium's own metres.
import { Group, type MeshStandardMaterial, Vector3 } from 'three';
import type { Indoors } from '../move/space';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { Building } from './build';
import { flood, floodAt } from './build/flood';
import { Lawn } from './build/lawn';
import { Shades } from './build/shades';
import { speck } from './build/speck';
import { GUESTS } from './guests';
import type { Guest, Look, Score } from './hooks';
import { CENTRE, LEVEL, toStadium, TURN } from './plan/frame';
import { stadiumSeam } from './floor.glsl';
import { stadiumRooms } from './seam';

export const STADIUM = CENTRE;
/** Metres at which it is built, and milliseconds a frame may spend on it. */
const [BUILT, BUDGET] = [900, 5];

/** What the board shows on a day without a match. */
const QUIET: Score = { home: 0, guest: 0, minute: null };

export class Stadium {
	/** The stadium's own metres. */
	readonly object = new Group();
	private readonly building: Building;
	/** Grass round the eye; the meadow thinks in the city's metres, so it hangs beside the rest. */
	readonly lawn = new Lawn();
	private readonly shades = new Shades();
	private readonly guests: Guest[] = [];
	private readonly eye = new Vector3();
	private work?: Generator<unknown>;

	constructor(private readonly kit: Pick<Kit, 'renderer' | 'height'>) {
		this.object.name = 'stadium';
		this.object.position.set(CENTRE[0], LEVEL, CENTRE[1]);
		this.object.rotation.y = -TURN;
		this.object.updateMatrix();
		this.object.matrixAutoUpdate = false;
		this.building = new Building(kit.renderer);
		this.object.add(this.building.object, this.shades.mesh);
		this.work = this.raise();
	}

	private *raise(): Generator<unknown> {
		yield* this.building.raise();
		for (const make of GUESTS) {
			const made = make({ kit: this.kit, shades: this.shades });
			const guest = 'next' in made ? yield* made : made;
			this.guests.push(guest);
			this.object.add(guest.object);
			yield;
		}
	}

	get done(): boolean {
		return !this.work;
	}

	private first<T>(ask: (g: Guest) => T | undefined): T | undefined {
		for (const g of this.guests) {
			const answer = ask(g);
			if (answer !== undefined) return answer;
		}
		return undefined;
	}

	update(frame: Frame, far: number, quick: boolean): void {
		const began = performance.now();
		// A film that cuts here wants everything at once; whoever walks up gets a little per frame.
		while (this.work && (!frame.dt || !quick || performance.now() - began < BUDGET))
			if (this.work.next().done) this.work = undefined;
		const { position } = frame.camera;
		const [x, z] = toStadium(position.x, position.z);
		this.eye.set(x, position.y - LEVEL, z);
		const { hour, night } = frame.air;
		flood.uFlood.value = floodAt(night);
		const look: Look = { frame, eye: this.eye, far, hour, flood: flood.uFlood.value };
		this.lawn.update(frame, x, this.eye.y, z);
		for (const g of this.guests) g.update(look);
		this.building.update(look, {
			score: this.first((g) => g.score?.(hour)) ?? QUIET,
			full: this.first((g) => g.full?.(hour)) ?? 0,
			nets: this.first((g) => g.nets?.(hour)) ?? [0, 0]
		});
	}

	dispose(): void {
		for (const g of this.guests) g.dispose();
		this.building.dispose();
		this.shades.dispose();
		this.lawn.dispose();
		flood.uFlood.value = 0;
	}
}

export const buildStadium = (
	kit: Pick<Kit, 'renderer' | 'height'>
): Part & { indoors: Indoors; ready(): boolean } => {
	const object = new Group();
	object.name = 'Stadium on Grünwalder Straße';
	let place: Stadium | null = null;
	/** What stands there for whoever is far away, and until the real one is raised. */
	const small = speck();
	small.position.set(CENTRE[0], LEVEL, CENTRE[1]);
	small.rotation.y = -TURN;
	object.add(small);
	return {
		layer: 'facades',
		object,
		/** For whoever walks: engine/move asks every part for its floors. */
		indoors: stadiumRooms,
		/** Whether everything stands; for pictures. */
		ready: () => !!place?.done,
		update(frame) {
			const { x, y, z } = frame.camera.position;
			const far = Math.hypot(x - CENTRE[0], y - LEVEL, z - CENTRE[1]);
			if (!place && far < BUILT) {
				place = new Stadium(kit);
				object.add(place.object, place.lawn.object);
			}
			small.visible = !place?.done || far >= BUILT * 2.2;
			if (!place) return;
			// The city skips a hidden part for good, so only what is inside it hides.
			place.object.visible = far < BUILT * 2.2;
			stadiumSeam.uStadiumThere.value = place.object.visible ? 1 : 0;
			if (place.object.visible) place.update(frame, far, true);
			else {
				flood.uFlood.value = 0;
				place.lawn.object.visible = false;
			}
			if (place.done && place.object.visible) small.visible = false;
		},
		dispose() {
			stadiumSeam.uStadiumThere.value = 0;
			small.geometry.dispose();
			(small.material as MeshStandardMaterial).dispose();
			place?.dispose();
		}
	};
};
