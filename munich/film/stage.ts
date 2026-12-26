// The capture tool's page: the live engine with one door to put a shot at a second and draw it.
import { City, type Files } from '../engine/city';
import { place } from '../engine/zoom';
import { hourAt, poseAt } from './path';
import { SERIES } from './series';
import { Subtitles } from './subtitles';
import type { Layer, World } from './types';
import type { View } from '../engine/zoom';

const canvas = document.querySelector('canvas')!;
const city = new City(canvas);
const subtitles = new Subtitles(document.body);

export const stage = {
	open: (files: Files, width: number, height: number) => {
		city.size(width, height);
		return city.open(files);
	},
	draw: (shotId: string, seconds: number) => {
		const shot = SERIES.flatMap((e) => e.shots).find((s) => s.id === shotId);
		if (!shot) throw new Error(`no shot named ${shotId}`);
		city.show(shot.layers);
		city.set(shot.world, hourAt(shot, seconds));
		city.aim(poseAt(shot, seconds));
		subtitles.show(shot, seconds);
		return city.draw(seconds);
	},
	/** A free look for whoever builds a part: a view, a world and the layers to show. */
	look: (view: View, world: World, layers: Layer[], seconds: number) => {
		city.show(layers);
		city.set(world, world.hour);
		city.stand(place(view, city.height, city.walls));
		// A few frames, so what builds up over time has settled.
		for (let i = 6; i > 0; i--) city.draw(seconds - i / 30, 1 / 30);
		return city.draw(seconds, 1 / 30);
	}
};
(globalThis as unknown as { stage: typeof stage }).stage = stage;
