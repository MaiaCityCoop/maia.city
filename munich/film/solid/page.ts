// The page of the scan (film/solid.ts): looks straight down on a tile through a slab from the knee
// to the eyes, so that whatever is drawn there stands in somebody's way, and holds it against what
// the walker is stopped by. It asks the depth alone, so no shader has to know of it.
import type { Object3D } from 'three';
import { City, type Files } from '../../engine/city';
import { Moving } from '../../engine/move';
import type { Space } from '../../engine/move/space';
import { bodiesOf } from '../../engine/solid/register';
import { around, type Named } from '../../engine/body';
import type { Season } from '../types';
import { compare, type Fault } from './faults';
import { Slab } from './slab';

/** Metres over the tile from which the city is asked to dress itself for a visitor. */
const OVER = 34;
/** Whoever moves, and what stops nobody: by the names of the drawn things. */
const SOFT =
	/people|crowd|folk|guest|rider|fellow|company|crew|match|bather|swim|surf|player|bird|duck|drake|mallard|boat|afloat|leaves|litter|blade|grass|meadow|flower|weeds|undergrowth|reeds|water|rivers|ripple|halo|shadow|shine|glow|smoke|weather|sky|stars|train|tram\b|vehicles|traffic of|spray|foam|churn|wake|cards|feet|roofscape|suburbs|speck/i;
/** Two groups hold whoever moves together with what stands: of them only this is looked at. */
const MIXED = /^(people|traffic)$/;
const STANDS = /furniture|overhead/;

let city: City;
let moving: Moving;
let slab: Slab;
let bodies: { body: Named; x: number; z: number; r: number }[];

const pathOf = (o: Object3D): string => o.name || o.type;
/** What is drawn, down to so many steps under the scene, without what is soft. */
function pieces(root: Object3D, deep: number): Object3D[] {
	return root.children.flatMap((o) => {
		if (MIXED.test(o.name) && o.visible)
			return o.children.filter((c) => c.visible && STANDS.test(c.name));
		if (!o.visible || SOFT.test(o.name)) return [];
		return deep && o.children.length && !('geometry' in o) ? pieces(o, deep - 1) : [o];
	});
}
const withShown = (shown: readonly Object3D[], run: () => void): void => {
	const was: Object3D[] = [];
	const keep = new Set<Object3D>();
	for (const o of shown) {
		o.traverseAncestors((a) => void keep.add(a));
		o.traverse((c) => void (SOFT.test(c.name) || keep.add(c)));
	}
	city.scene.traverse((o) => {
		if (!o.visible || keep.has(o) || !('isObject3D' in o) || 'isLight' in o) return;
		was.push(o);
	});
	for (const o of was) o.visible = false;
	run();
	for (const o of was) o.visible = true;
};

export const scan = {
	open: async (files: Files) => {
		const canvas = document.querySelector('canvas')!;
		city = new City(canvas);
		// Nobody looks at this picture: it only makes the parts build what is near.
		city.size(64, 36);
		await city.open(files);
		moving = new Moving(city, { x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 });
		slab = new Slab(city.renderer, city.scene);
		const { height } = moving.town.space;
		const list = city.walls?.list ?? [];
		bodies = bodiesOf({ height, list, baked: city.kit?.baked }).map((body) => ({
			body,
			...around(body)
		}));
		return bodies.length;
	},
	/** The names of what hangs in the scene, for whoever writes SOFT. */
	names: () => {
		const out: string[] = [];
		const walk = (o: Object3D, path: string, deep: number) => {
			for (const c of o.children) {
				const name = `${path}/${pathOf(c)}`;
				out.push(`${SOFT.test(c.name) ? '-' : c.visible ? '+' : ' '} ${name}`);
				if (deep) walk(c, name, deep - 1);
			}
		};
		walk(city.scene, '', 2);
		return [...new Set(out)];
	},
	tile: (x: number, z: number, size: number, season: Season): Fault[] => {
		const { space } = moving.town;
		city.show(['map', 'blocks', 'trees', 'facades', 'traffic', 'people', 'rooms']);
		city.set({ hour: 12, season, weather: 'clear' }, 12);
		space.season(season);
		const y = space.height(x, z);
		// Twice: some parts dress in the frame after the one that brought them near.
		for (let i = 0; i < 2; i++) {
			city.stand({ eye: [x, y + OVER, z + 1], look: [x, y, z], fov: 72 });
			moving.update(5);
			city.draw(5, 0);
		}
		const all = pieces(city.scene, 0);
		let drawn!: Float32Array;
		withShown(all, () => {
			drawn = slab.look(x, z, size, space.height).slice();
		});
		const reach = size * 0.71;
		const near = bodies.filter((b) => Math.hypot(b.x - x, b.z - z) < reach + b.r + 1);
		const faults = compare({ drawn, x, z, size, space: space as Space, near });
		if (faults.some((f) => f.kind === 'ghost')) blame(all, faults, x, z, size);
		return faults;
	}
};

/** Whose the drawn things are: every part alone once more, and then what it is made of. */
function blame(all: Object3D[], faults: Fault[], x: number, z: number, size: number): void {
	const { height } = moving.town.space;
	const ghosts = faults.filter((f) => f.kind === 'ghost');
	const ask = (list: Object3D[], path: string, some: Fault[], deep: number): void => {
		for (const o of list) {
			withShown([o], () => {
				const own = slab.look(x, z, size, height, some);
				const his = some.filter((f) => f.cells!.some((c) => own[c]! > 0));
				if (!his.length) return;
				for (const f of his) f.of = `${path}${pathOf(o)}`;
			});
			const his = some.filter((f) => f.of === `${path}${pathOf(o)}`);
			if (his.length && deep && o.children.length > 1)
				ask(pieces(o, 0), `${path}${pathOf(o)} / `, his, deep - 1);
		}
	};
	ask(all, '', ghosts, 2);
}
(globalThis as unknown as { scan: typeof scan }).scan = scan;
