// People, and the street's furniture they use.
import { Group, type IUniform, Vector3 } from 'three';
import type { Season } from '../../film/types';
import type { Build } from '../parts';
import { crowdAt, SCENES } from './crowd';
import { farPeople, footShadows, Shown } from './far';
import { halos, LampLight } from './lamplight';
import { Library, table } from './library';
import { bakePoses, ROWS, WIDTH } from './motion/clips';
import { Near, wear } from './near';
import { pictureNumber, takePictures } from './pictures';
import { populate } from './plan';
import { People } from './table';
import { Things } from './things';
import { lookOf, Wardrobe } from './wardrobe';

export const buildPeople: Build = (kit) => {
	const { ways, people: list, things: placed, floor } = populate(kit);
	const people = new People(list, ways, kit.height);
	const library = new Library();
	const wardrobe = new Wardrobe(library);
	const dress = (season: Season) => {
		const looks = list.map((p) => lookOf(p, season));
		looks.forEach((look, i) => {
			const wet = list[i]!.loop ? 'rainy' : 'rainyStill';
			people.dress(i, look, pictureNumber(look.picture), pictureNumber(wet));
		});
		people.texture.needsUpdate = true;
		return wear(looks, list.length, wardrobe);
	};
	const poses = table(bakePoses(), WIDTH, ROWS);
	const crowd = new Float32Array(SCENES.length);
	const uniforms: Record<string, IUniform> = {
		uLibrary: { value: null },
		uPeople: { value: people.texture },
		uWays: { value: people.ways },
		uPoses: { value: poses },
		uRain: { value: 0 },
		uCrowd: { value: crowd },
		uEye: { value: new Vector3() }
	};
	const things = new Things(placed, library, floor, kit.height, uniforms);
	uniforms.uLibrary!.value = library.texture();
	const pictures = takePictures(kit.renderer, library, wardrobe, uniforms);
	const near = new Near(people, library, dress('summer'), uniforms, wardrobe.id('umbrella'));
	const object = new Group();
	object.name = 'people';
	const shown = new Shown(people);
	const far = farPeople(shown, pictures, uniforms);
	const feet = footShadows(shown, uniforms);
	const shine = halos(things);
	object.add(near.object, far, feet, things.object, shine);
	kit.pass(new LampLight(things, () => object.visible));
	let season: Season = 'summer';
	return {
		layer: 'people',
		object,
		update(frame) {
			if (frame.air.season !== season) near.outfits = dress((season = frame.air.season));
			const rain = frame.air.rain + frame.air.snowfall * 0.25;
			uniforms.uRain!.value = rain;
			(uniforms.uEye!.value as Vector3).copy(frame.camera.position);
			crowdAt(frame.air, crowd);
			near.update(frame, crowd, rain);
			shown.update(frame, crowd);
			things.update(frame);
			shine.visible = frame.air.night > 0.02;
		},
		dispose() {
			near.dispose();
			things.dispose();
			for (const mesh of [far, feet, shine]) {
				mesh.geometry.dispose();
				mesh.customDepthMaterial?.dispose();
			}
			pictures.dispose();
			people.dispose();
			poses.dispose();
		}
	};
};
