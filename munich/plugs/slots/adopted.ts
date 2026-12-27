// The slots that were there before the library asked anything of them: what each belongs to, and how
// one thing of it stands alone. Their own files stay as they are.
import type { BufferGeometry, Material, Mesh } from 'three';
import type { MaterialName } from '../../engine/materials/names';
import type { Species } from '../../engine/plants/species';
import { DAY } from '../../engine/sun';
import type { Family } from '../families';
import type { From } from '../slot';
import { clouds } from './clouds';
import { corner } from './corner';
import { grove, sizeOf } from './grove';
import { home, plotOf } from './house';
import { skinAlone } from './skins';
import { habitOf, type Tree } from './species';
import { type Brick, faces } from './wall';
import { airOf } from './weathers';

/** `most` where the slot itself draws nothing, but the thing it is shown on does. */
type Adopted = Pick<Family, 'about' | 'show'> & Partial<Pick<Family, 'most'>>;

const trees: Adopted = {
	about: {
		family: 'trees',
		grown: 'all',
		from: 'height, crown, limbs, angles, leader, droop, bark, outline of a leaf and four seasons for each of twelve kinds (engine/plants/species.ts); every twig from the seed',
		lacks:
			'leaves are drawn on a canvas when the page opens, so a gate without a browser never sees them'
	},
	show(tree: Tree, seed, key) {
		const kind = key as Species;
		const size = sizeOf(habitOf(tree), seed);
		return grove([{ kind, x: 0, z: 0, ...size }], seed, { kind, tree });
	}
};

const wall: Adopted = {
	about: {
		family: 'houses',
		grown: 'all',
		from: 'length, height, lap, joints, mortar and spread of a brick (plugs/slots/wall.ts)',
		lacks:
			'only the style brick has its bond as numbers; plaster, stone and glass are lines of GLSL in engine/facades/glsl/wall.ts'
	},
	show(brick: Brick, seed) {
		// wall.ts makes its material in steps that may wait; all of them are done within this turn,
		// long before anything is drawn. Until then the bricks are the city's own.
		const plot = plotOf('brick', seed);
		const house = home(plot, seed, undefined, brick);
		const update = house.update!;
		const from = {
			use: () => brick,
			make: async (make: (from: unknown) => unknown) => make(from)
		};
		const laid = faces(from as unknown as From);
		let hour: { value: number } | undefined;
		let gone = false;
		void laid.then(({ material, uniforms, dispose }) => {
			if (gone) return dispose();
			for (const mesh of house.children as Mesh<BufferGeometry, Material>[]) {
				mesh.material.dispose();
				mesh.material = material;
			}
			hour = uniforms.uHour;
		});
		house.update = (frame, renderer) => {
			update(frame, renderer);
			if (hour) hour.value = frame.air.hour;
		};
		const dispose = house.dispose!;
		house.dispose = () => {
			gone = true;
			dispose();
		};
		return house;
	}
};

const sky: Adopted = {
	about: {
		family: 'sky and clouds',
		grown: 'all',
		from: 'one function of place that says how thick a cloud is, over two noises made from a seed; cover, height and softness by the weather (engine/sky/cloudfield.ts)',
		lacks:
			'a cloud is lines of GLSL and not a row of numbers; haze, ozone and the colour of the air are constants in engine/sky/atmosphere.ts',
		stage: 'place'
	},
	show(lines: string[], seed) {
		if (lines.join('\n') !== clouds.own.field!.join('\n'))
			throw new Error('the sky takes no other clouds yet: buildSky(kit, field) is needed for it');
		const air = airOf({ cover: 0.5 }, 'summer', 16, 'cloudy');
		return corner({ air, day: DAY.summer }, seed);
	}
};

const surface: Adopted = {
	about: {
		family: 'materials',
		grown: 'part',
		from: 'sizes in metres, shares and colours, one row for each surface with its seed (engine/materials/grown/rows/); laid, coated, sawn, hammered or sown by the rules beside them',
		lacks:
			'the city itself is still drawn with the photographs named below this table; the average colour and shine of a surface come from engine/materials/names.ts and are no numbers of the row'
	},
	most: { calls: 2, triangles: 4_000, mb: 3.2 },
	show: (row: { seed: number }, seed, key) => skinAlone(key as MaterialName, row, seed)
};

export const ADOPTED: Record<string, Adopted> = {
	surface,
	'trees.species': trees,
	'facades.wall': wall,
	'weather.clouds': sky
};
