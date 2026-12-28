// People, and the street's furniture they use.
import { Group, type IUniform, type Material, Vector3 } from 'three';
import type { Season } from '../../film/types';
import type { Stands } from '../mould';
import type { Frame, Part } from '../part';
import type { Build, Kit } from '../parts';
import type { Ask } from '../sound/asks/ask';
import { yardLife } from '../yards/life';
import { Guests, guests } from '../yards/life/guests';
import { yardSounds } from '../yards/life/sound';
import type { Thing } from './catalog';
import { crowdAt, SCENES } from './crowd';
import { farPeople, footShadows, Shown } from './far';
import { outIn, THIRD } from './few';
import { halos, LampLight, lampsOf } from './lamplight';
import { Library, SHELF, table } from './library';
import { bakePoses, ROWS, WIDTH } from './motion/clips';
import { Near, wear } from './near';
import { pictureNumber, takePictures } from './pictures';
import { Courtesy, Standing } from './plan/courtesy';
import { townOf } from './plan/kept';
import { inBlocks, People } from './table';
import type { Floor } from './floor';
import { Things } from './things';
import { lookOf, Wardrobe } from './wardrobe';

/** Everybody on their way, and how much of the crowd is out at this hour. */
type Walkers = { people: People; out: Float32Array };

/** Without its gateways nobody gets into a yard. */
const SHUT: ReturnType<typeof yardLife> = { people: [], things: [], doors: [] };

/** Who lives behind the gateways, and all who are about in this city, those among them. */
function everybody(kit: Kit, { ways, people, floor }: ReturnType<typeof townOf>) {
	const yards = kit.left?.has('gateways and yards') ? SHUT : yardLife(kit, ways, floor);
	return { yards, about: outIn([...people, ...yards.people], kit.small) };
}

type With = {
	library: Library;
	floor: Floor;
	uniforms: Record<string, IUniform>;
	/** Whether the layer is on: the light of its lamps lies on the whole picture. */
	on(): boolean;
};
/** What stands along the streets, with the light of its lamps. */
function furnish(kit: Kit, list: Thing[], { library, floor, uniforms, on }: With) {
	const things = new Things(list, library, floor, kit.height, uniforms);
	const lamps = lampsOf(things);
	const shine = halos(lamps);
	const object = new Group();
	object.name = 'furniture';
	object.add(things.object, shine);
	// Without a lamp there is no step for their light either.
	if (lamps.count) kit.pass(new LampLight(lamps, on));
	return {
		object,
		update(frame: Frame) {
			things.update(frame);
			shine.visible = frame.air.night > 0.02;
		},
		dispose() {
			things.dispose();
			shine.geometry.dispose();
			(shine.material as Material).dispose();
		}
	};
}

export const buildPeople: Build = (kit) => {
	const town = townOf({ ...kit, list: kit.walls.list });
	const { ways, things: placed, floor } = town;
	const { yards, about } = everybody(kit, town);
	const list = inBlocks([...about, ...guests()]);
	const people = new People(list, ways, kit.height);
	const seated = new Guests(people, kit.scene);
	const courtesy = new Courtesy(people, town);
	const standing = new Standing(about, kit.height);
	const library = new Library(SHELF);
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
	const [poses, crowd] = [table(bakePoses(), WIDTH, ROWS), new Float32Array(SCENES.length)];
	const uniforms: Record<string, IUniform> = {
		uLibrary: { value: null },
		uPeople: { value: people.texture },
		uWays: { value: people.ways },
		uPoses: { value: poses },
		uRain: { value: 0 },
		uCrowd: { value: crowd },
		uEye: { value: new Vector3() }
	};
	const on = () => object.visible;
	// The panes and cats of the yards belong to whoever lives there.
	const all = [...(kit.furnished ? [] : placed), ...yards.things];
	const furniture = furnish(kit, all, { library, floor, uniforms, on });
	floor.rest();
	uniforms.uLibrary!.value = library.texture();
	const pictures = takePictures(kit.renderer, library, wardrobe, uniforms);
	const near = new Near(people, library, dress('summer'), uniforms, wardrobe.id('umbrella'));
	const object = new Group();
	object.name = 'people';
	const shown = new Shown(people);
	const far = farPeople(shown, pictures, uniforms);
	const feet = footShadows(shown, uniforms);
	object.add(near.object, far, feet, furniture.object);
	let season: Season = 'summer';
	const part: Part & Stands & { asks: readonly Ask[]; walkers: Walkers } = {
		indoors: standing.indoors,
		// Whoever walks stops whoever runs into them (move/passers.ts).
		walkers: { people, out: crowd },
		asks: [yardSounds(yards.doors)],
		layer: 'people',
		object,
		update(frame) {
			if (frame.air.season !== season) near.outfits = dress((season = frame.air.season));
			const rain = frame.air.rain + frame.air.snowfall * 0.25;
			uniforms.uRain!.value = rain;
			(uniforms.uEye!.value as Vector3).copy(frame.camera.position);
			crowdAt(frame.air, crowd);
			// A weak card gets a third of them; whoever is out stays the same person.
			if (frame.quality === 'low') for (let i = 0; i < crowd.length; i++) crowd[i]! *= THIRD;
			seated.update();
			standing.update(crowd);
			courtesy.update(frame);
			near.update(frame, crowd, rain);
			shown.update(frame, crowd);
			furniture.update(frame);
		},
		dispose() {
			near.dispose();
			furniture.dispose();
			for (const mesh of [far, feet]) {
				mesh.geometry.dispose();
				mesh.customDepthMaterial?.dispose();
			}
			for (const kept of [pictures, people, poses, uniforms.uLibrary!.value]) kept.dispose();
		}
	};
	return part;
};
