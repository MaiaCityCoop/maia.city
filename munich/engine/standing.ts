// Who stands in the city right now, and who of them is to be seen: layers a picture asks for, parts
// that are not ready yet, places too far away for the eye. Most parts come once and stay; what a
// phone's city streams (engine/stream/sites.ts) comes to a city that stands, and leaves it again.
import type { Object3D, Scene } from 'three';
import type { Layer, Mix } from '../film/types';
import { wanted } from './mixer';
import type { Comings } from './move/comings';
import type { Member } from './move/offers';
import type { Frame, Part } from './part';
import type { Place } from './parts';
import type { Arrival } from './render/arrival';
import { outOfSight } from './sight';

export class Standing implements Comings {
	readonly parts: Member[] = [];
	/** Who wants to hear that a part has come to the standing city, or has gone. */
	readonly comings: Comings['comings'] = new Set();
	private layers: readonly Layer[] = [];
	private mix: Mix = {};
	/** Parts that stand in one place, and whether the eye is too far away for them right now. */
	private readonly homes = new Map<Object3D, { at: Place; far: boolean }>();

	constructor(
		private readonly scene: Scene,
		private readonly arrival: Arrival
	) {}

	/** Adds a part to the city; it is told about every frame from now on. */
	join<P extends Member>(part: P, at?: Place): P {
		this.parts.push(part);
		this.arrival.hide(part.object);
		this.scene.add(part.object);
		if (at) this.homes.set(part.object, { at, far: false });
		return part;
	}

	/** Adds one that is ready to be seen, to a city somebody is in. */
	come(part: Member): void {
		this.parts.push(part);
		this.scene.add(part.object);
		for (const told of this.comings) told(part, true);
	}
	go(part: Part): void {
		this.parts.splice(this.parts.indexOf(part), 1);
		part.object.removeFromParent();
		for (const told of this.comings) told(part, false);
	}

	/** Whether a layer is asked for. */
	has(layer: Layer): boolean {
		return this.layers.includes(layer);
	}
	/** The same before anybody has asked for anything: then all of it is. */
	may(layer: Layer): boolean {
		return !this.layers.length || this.has(layer);
	}

	show(layers: readonly Layer[], mix: Mix): void {
		[this.layers, this.mix] = [layers, mix];
		this.rest(false);
	}

	/** From the street nobody sees a lake two kilometres away. */
	look({ camera, above, dt }: Pick<Frame, 'camera' | 'above' | 'dt'>): void {
		for (const home of this.homes.values())
			home.far = outOfSight(home.at, camera.position, above, home.far && !!dt);
	}

	/** Inside a room the city rests, all but the sky: its light still falls through the windows.
	 * A cut shows whatever stands, ready or not. */
	rest(quiet: boolean, cut = false): void {
		const { mix, arrival } = this;
		for (const { layer, object } of this.parts) {
			const asked = this.has(layer) && !wanted(mix, layer);
			const stands = asked && (!quiet || layer === 'weather') && (cut || !arrival.hides(object));
			// The map of heights still counts what is only far away (render/heights.ts).
			object.userData.far = stands && !!this.homes.get(object)?.far;
			object.visible = stands && !object.userData.far;
		}
	}
}
