// The capture tool's page: the live engine with one door to put a shot at a second and draw it.
import { City, type Files } from '../engine/city';
import { hourAt, poseAt } from './path';
import { SERIES } from './series';
import { Subtitles } from './subtitles';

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
	}
};
(globalThis as unknown as { stage: typeof stage }).stage = stage;
