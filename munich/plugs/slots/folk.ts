// Somebody standing alone: the crowd's own table with one row in it, their clothes and their pose.
import { Box3, type IUniform, Vector3 } from 'three';
import type { Season } from '../../film/types';
import type { Frame } from '../../engine/part';
import { type Person, SCENES } from '../../engine/people/crowd';
import { Library, table } from '../../engine/people/library';
import { bakePoses, ROWS, WIDTH } from '../../engine/people/motion/clips';
import { Near, wear } from '../../engine/people/near';
import { People } from '../../engine/people/table';
import { type Look, Wardrobe } from '../../engine/people/wardrobe';
import type { Shown } from '../families';
import { alone, once } from './alone';

/** Every garment and pose once, however many people are looked at: about half a second of work. */
const closet = once(() => {
	const library = new Library();
	const wardrobe = new Wardrobe(library);
	return { library, wardrobe, pictures: once(() => library.texture()) };
});
const poses = once(() => table(bakePoses(), WIDTH, ROWS));
/** Everybody is out: what is shown here does not wait for the busy hours. */
const CROWD = new Float32Array(SCENES.length).fill(1);

/** People and their looks, one for one. `rain` opens the umbrellas of those who carry one. */
export function people(list: Person[], looksIn: (season: Season) => Look[], rain?: number): Shown {
	const { library, wardrobe, pictures } = closet();
	const crowd = new People(list, { at: [], loops: [] }, () => 0);
	const dressed = (season: Season) => {
		const looks = looksIn(season);
		looks.forEach((look, i) => crowd.dress(i, look, 0, 0));
		crowd.texture.needsUpdate = true;
		return wear(looks, list.length, wardrobe);
	};
	const uniforms: Record<string, IUniform> = {
		uLibrary: { value: pictures() },
		uPeople: { value: crowd.texture },
		uWays: { value: crowd.ways },
		uPoses: { value: poses() },
		uRain: { value: 0 },
		uCrowd: { value: CROWD },
		uEye: { value: new Vector3() }
	};
	let worn: Season = 'summer';
	const near = new Near(crowd, library, dressed(worn), uniforms, wardrobe.id('umbrella'));
	const box = new Box3();
	const looks = looksIn(worn);
	list.forEach(({ x, y, z, kind }, i) => {
		const tall = (kind === 'dog' ? 0.8 : 1.78) * looks[i]!.scale;
		box.expandByPoint(new Vector3(x - 0.45, y, z - 0.45));
		box.expandByPoint(new Vector3(x + 0.45, y + tall, z + 0.45));
	});
	for (const mesh of [near.bodies, near.shadows]) mesh.geometry.boundingBox = box;
	const shown = alone([near.object], {
		update(frame: Frame) {
			if (frame.air.season !== worn) near.outfits = dressed((worn = frame.air.season));
			const falls = rain ?? frame.air.rain + frame.air.snowfall * 0.25;
			uniforms.uRain!.value = falls;
			(uniforms.uEye!.value as Vector3).copy(frame.camera.position);
			near.update(frame, CROWD, falls);
			shown.userData.rows = [...crowd.rows.slice(0, list.length * 24)];
		},
		dispose() {
			near.dispose();
			crowd.dispose();
		}
	});
	return shown;
}
