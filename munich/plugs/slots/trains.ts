// The trains under the city as numbers: how a carriage is cut, where its doors are, what it is
// made of. Shown in daylight, as at a depot: the tunnels' own light needs a station around it.
import { DoubleSide, Mesh, MeshStandardMaterial } from 'three';
import { weathered } from '../../engine/surface';
import type { Look } from '../../engine/under/cars';
import type { Stuff } from '../../engine/under/form';
import { buildCarriage } from '../../engine/under/trains/body';
import { type Make, MAKES } from '../../engine/under/trains/makes';
import { ROWS, signSheet } from '../../engine/under/trains/sheet';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { alone, ask, free, listOf, once } from './alone';

const STUFFS = [
	...(['low', 'band', 'high', 'leaf', 'face', 'mask'] as const),
	...(['inner', 'seat', 'ground', 'pole'] as const)
];
type Part = (typeof STUFFS)[number];
/** What a part is made of: linear red, green and blue, how rough, and how much of a metal. */
export type Train = Omit<Make, Part> & Record<Part, number[]>;

const rowOf = (make: Make): Train => ({
	...make,
	...(Object.fromEntries(
		STUFFS.map((p) => [p, [...make[p].colour, make[p].rough, make[p].metal ?? 0]])
	) as Record<Part, number[]>)
});
/** What a stuff does besides its colour, such as glow or grain, stays as the train has it. */
const makeOf = (look: Look, row: Train): Make => ({
	...row,
	...(Object.fromEntries(
		STUFFS.map((p): [Part, Stuff] => {
			const [r, g, b, rough, metal] = row[p] as [number, number, number, number, number];
			return [p, { ...MAKES[look][p], colour: [r, g, b], rough, ...(metal && { metal }) }];
		})
	) as Record<Part, Stuff>)
});

const pair = (low: number, high: number) => listOf([low, high], 2);
const limits: Limits = {
	long: [8, 30],
	profile: listOf(pair(0, 5), 4, 16),
	floor: [0.3, 1.4],
	ceiling: [2.2, 4.6],
	glass: pair(1, 4),
	doors: listOf([-14, 14], 0, 6),
	wide: [0.7, 2.4],
	cab: [0, 5],
	lean: [0, 3],
	sweep: [0, 2],
	...Object.fromEntries(STUFFS.map((p) => [p, listOf([0, 1], 5)]))
};

const HEAD = /* glsl */ `varying vec3 vMade; varying vec4 vStuff; varying vec2 vHow; varying vec2 vSign;
uniform sampler2D uSheet; uniform float uGoal;`;
/** At a depot no line is on the sign: which there are, the baked timetable tells the city. */
const letters = once(() => signSheet([{ line: '', to: 'Betriebsfahrt' }]));

/** The attributes of under/form.ts read by the city's own daylight material. */
function skin(goal: number): MeshStandardMaterial {
	const material = weathered(new MeshStandardMaterial({ side: DoubleSide }), {
		...{ soak: 0.08, film: 0.1, snow: false, head: HEAD },
		colour: 'diffuseColor.rgb = vMade;',
		rough: 'roughnessFactor = vStuff.x;',
		// Tubes along the ceiling, headlights, and the board; the carriage is lit from inside.
		glow: `int shines = int(vStuff.z + 0.5);
			if (vHow.x > 0.5) totalEmissiveRadiance += vMade * vec3(0.5, 0.48, 0.44);
			if (shines == 1) totalEmissiveRadiance += vMade * 2.0;
			if (shines == 2) totalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * 2.0;
			if (shines == 4) totalEmissiveRadiance +=
				texture2D(uSheet, vec2(vSign.x, (uGoal + 1.0 - vSign.y) / ${ROWS.toFixed(1)})).rgb;`
	});
	const base = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		base.call(material, shader, renderer);
		Object.assign(shader.uniforms, { uSheet: { value: letters() }, uGoal: { value: goal } });
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				attribute vec3 aColour; attribute vec4 aStuff; attribute vec2 aHow;
				varying vec3 vMade; varying vec4 vStuff; varying vec2 vHow; varying vec2 vSign;`
			)
			.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nvMade = aColour; vStuff = aStuff; vHow = aHow; vSign = uv;'
			);
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <metalnessmap_fragment>',
			'#include <metalnessmap_fragment>\nmetalnessFactor = vStuff.y;'
		);
	};
	material.customProgramCacheKey = () => 'library train';
	return material;
}

export const trains: Family<Train> = {
	name: 'under.train',
	version: 1,
	about: {
		family: 'trains',
		grown: 'all',
		from: 'length, half the cut, floor, ceiling, windows, doors, cab, slant of the face and ten stuffs (engine/under/trains/makes.ts); in the city line and goal come from the baked timetable',
		lacks:
			'a carriage is what its make says, and every seed gives the same; the board is written with the browser’s own typeface and names no line at the depot; shown in daylight, because the tunnels’ light is baked with a station; no train runs above ground yet',
		alike: true
	},
	says: 'In: metres from the rails up and from the middle outwards; ten stuffs as linear colour, roughness, metal. Out: one carriage, body and panes. A plug changes every carriage of its make.',
	own: Object.fromEntries(Object.entries(MAKES).map(([look, make]) => [look, rowOf(make)])),
	limits,
	wrong: ({ profile, glass, floor, ceiling, doors, wide, long }) => [
		...(profile.every(([, y], i) => !i || y > profile[i - 1]![1])
			? []
			: ['the profile does not climb from the sill to the roof']),
		...(floor < glass[0] && glass[0] < glass[1] && glass[1] < ceiling + 0.4
			? []
			: ['floor, panes and ceiling are not in order']),
		...(doors.every((d) => Math.abs(d) + wide / 2 < long / 2) ? [] : ['a door ends outside'])
	],
	most: { calls: 2, triangles: 45_000, mb: 10 },
	cost: (thing, key) => ask(trains.show!(thing, 1, key)),
	show(thing, _seed, key) {
		const { body, panes } = buildCarriage(makeOf(key as Look, thing));
		const goal = 0;
		const glass = new MeshStandardMaterial({ color: 0x0c1012, roughness: 0.05 });
		Object.assign(glass, { transparent: true, opacity: 0.45, side: DoubleSide });
		const meshes = [new Mesh(body, skin(goal)), new Mesh(panes, glass)];
		for (const mesh of meshes) mesh.castShadow = mesh.receiveShadow = true;
		return alone(meshes, { dispose: () => free(meshes) }, { goal });
	}
};
