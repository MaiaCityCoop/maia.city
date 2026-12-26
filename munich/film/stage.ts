// The capture tool's page: the live engine with one door to put a shot at a second and draw it.
import { City, type Files } from '../engine/city';
import { place } from '../engine/zoom';
import { film, mixesOf } from './screen';
import { SERIES } from './series';
import { Subtitles } from './subtitles';
import type { Layer, Shot, World } from './types';
import type { View } from '../engine/zoom';

const canvas = document.querySelector('canvas')!;
const city = new City(canvas);
const subtitles = new Subtitles(document.body);

export const stage = {
	open: (files: Files, width: number, height: number) => {
		city.size(width, height);
		return city.open(files);
	},
	/** A shot of the series by its name, or any shot written out in full. */
	draw: async (wanted: string | Shot, seconds: number) => {
		const known = SERIES.flatMap((e) => e.shots).find((s) => s.id === wanted);
		const shot = typeof wanted === 'string' ? known : wanted;
		if (!shot) throw new Error(`no shot named ${wanted}`);
		await city.prepare(mixesOf(shot));
		subtitles.show(shot, seconds);
		return film(city, shot, seconds, seconds, 0);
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
