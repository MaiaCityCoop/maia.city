// The football stadium on Grünwalder Straße. From far away it is one small shape (build/speck.ts),
// and nothing else is made before the eye is within 900 metres; then the building grows a few
// milliseconds in every frame, and after it whoever plays and watches (guests.ts). Everything hangs
// in one group that is turned and set down on the high bank, so all who build here think in the
// stadium's own metres. In a city that streams the building comes as one thing, whoever plays and
// watches as two more (pieces.ts), and the small shape stands there for good (engine/places/afar).
import { Group, type Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import type { Indoors } from '../move/space';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { Building } from './build';
import { flood } from './build/flood';
import { Lawn } from './build/lawn';
import { Shades } from './build/shades';
import { speck } from './build/speck';
import { came, lookOf, setDown } from './came';
import { GUESTS } from './guests';
import type { Guest, Make, Score } from './hooks';
import { CENTRE, LEVEL } from './plan/frame';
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

	constructor(
		private readonly kit: Pick<Kit, 'renderer' | 'height'>,
		private readonly makes: readonly Make[] = GUESTS
	) {
		this.object.name = 'stadium';
		setDown(this.object);
		this.building = new Building(kit.renderer);
		this.object.add(this.building.object, this.shades.mesh);
		this.work = this.raise();
	}

	private *raise(): Generator<unknown> {
		yield* this.building.raise();
		for (const make of this.makes) {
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
	/** Builds all of it now, for whoever may take a while. */
	*whole(): Generator<void, void> {
		while (this.work && !this.work.next().done) yield;
		this.work = undefined;
	}

	private first<T>(ask: (g: Guest) => T | undefined): T | undefined {
		for (const g of [...this.guests, ...came]) {
			const answer = ask(g);
			if (answer !== undefined) return answer;
		}
		return undefined;
	}

	update(frame: Frame, quick: boolean): void {
		const began = performance.now();
		// A film that cuts here wants everything at once; whoever walks up gets a little per frame.
		while (this.work && (!frame.dt || !quick || performance.now() - began < BUDGET))
			if (this.work.next().done) this.work = undefined;
		const look = lookOf(frame, this.eye);
		flood.uFlood.value = look.flood;
		const { hour } = look;
		this.lawn.update(frame, this.eye.x, this.eye.y, this.eye.z);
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

type Stands = Part & { indoors: Indoors; ready(): boolean };
export function* buildStadium(
	kit: Pick<Kit, 'renderer' | 'height' | 'comes'>
): Generator<void, Stands> {
	const object = new Group();
	object.name = 'Stadium on Grünwalder Straße';
	let place: Stadium | null = null;
	const stands = (makes?: readonly Make[]) => {
		place = new Stadium(kit, makes);
		object.add(place.object, place.lawn.object);
		return place;
	};
	/** What stands there for whoever is far away, and until the real one is raised. */
	let small: Mesh | undefined;
	if (kit.comes?.has('Stadium on Grünwalder Straße')) yield* stands([]).whole();
	else object.add((small = speck()));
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
			if (!place && far < BUILT) stands();
			if (small) small.visible = !place?.done || far >= BUILT * 2.2;
			if (!place) return;
			// The city skips a hidden part for good, so only what is inside it hides.
			place.object.visible = far < BUILT * 2.2;
			// While it is built for later the ground does not make room for it yet.
			stadiumSeam.uStadiumThere.value = place.object.visible && object.parent ? 1 : 0;
			if (place.object.visible) place.update(frame, true);
			else {
				flood.uFlood.value = 0;
				place.lawn.object.visible = false;
			}
			if (small && place.done && place.object.visible) small.visible = false;
		},
		dispose() {
			stadiumSeam.uStadiumThere.value = 0;
			small?.geometry.dispose();
			(small?.material as MeshStandardMaterial | undefined)?.dispose();
			place?.dispose();
		}
	};
}
