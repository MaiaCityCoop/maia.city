// Grass through the year, and the four mixtures that grow in the city. Both are rows of numbers in
// engine/meadow; blades, flowers and the colour of the ground all follow from them.
import type { Material, Mesh } from 'three';
import type { Season } from '../../film/types';
import { KINDS, type Meadow } from '../../engine/meadow';
import { SWARD_GLSL } from '../../engine/meadow/sward';
import { YEAR, type Year } from '../../engine/meadow/seasons';
import type { Frame } from '../../engine/part';
import type { Family } from '../families';
import { graft } from '../shader';
import { ask, lend, listOf } from './alone';
import { green, round, type Turf } from './green';

const ABOUT = {
	family: 'grass',
	grown: 'all',
	lacks:
		'nothing of its own; the ground between the blades still takes a photographed lawn from engine/materials until that is grown as well'
} as const;
const RADIUS = 3.2;
const colour = listOf([0, 1], 3);

const numbers = <T extends object>(row: T): T =>
	Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])) as T;
/** Lists of three numbers, as a menu hands them back. */
export type GrassYear = Omit<Year, 'leaf' | 'through' | 'poor' | 'straw'> &
	Record<'leaf' | 'through' | 'poor' | 'straw', number[]>;

export const years: Family<GrassYear> = {
	name: 'meadow.year',
	version: 1,
	about: {
		...ABOUT,
		from: 'light a leaf reflects and lets through, dryness, height, share laid flat, fallen leaves and flowers per square metre for each season (engine/meadow/seasons.ts)'
	},
	says: 'In: linear colours, shares, flowers per square metre. Out: uniforms for blades, flowers and ground, so a slider acts at the next frame. The seed moves the edge and the trodden way.',
	own: Object.fromEntries(
		Object.entries(YEAR).map(([season, row]) => [season, numbers(row) as unknown as GrassYear])
	),
	limits: {
		...{ leaf: colour, through: colour, poor: colour, straw: colour },
		...{ dry: [0, 1], tall: [0, 2.5], laid: [0, 1], fallen: [0, 1] },
		...{ daisy: [0, 150], dandelion: [0, 60], clock: [0, 40], clover: [0, 60], sown: [0, 90] }
	},
	most: { calls: 28, triangles: 700_000, mb: 40 },
	cost: (row, key) => ask(years.show!(row, 1, key)),
	show(row, seed, key) {
		const season = key as Season;
		const shown = green(round(RADIUS, { meadow: 1 }, seed), RADIUS);
		const update = shown.update!;
		// The meadow reads its year at every frame, so the row is lent for each one.
		shown.update = (frame: Frame) =>
			lend(YEAR, season, row as unknown as Year, () =>
				update({ ...frame, air: { ...frame.air, season } })
			);
		Object.assign(shown.userData, { row });
		return shown;
	}
};

export type Mixture = Record<'tall' | 'uneven' | 'wide' | 'stalks' | 'litter', number>;
type Kind = keyof typeof KINDS;
const WORDS = ['tall', 'uneven', 'wide', 'stalks', 'litter'] as const;

/** engine/meadow/sward.ts writes its table into the shader like this; no number may move there. */
const inShader = (all: Record<Kind, Mixture>, word: (typeof WORDS)[number]) =>
	`${all.lawn[word].toFixed(4)} * lawn
		+ dot(vec3(${[all.meadow, all.flowers, all.bank].map((k) => k[word].toFixed(4)).join(', ')}), g.kind)`;

/** The same meadow with one mixture's numbers changed in all its shaders. */
function mixed(meadow: Meadow, kind: Kind, row: Mixture): Meadow {
	if (WORDS.every((word) => KINDS[kind][word] === row[word])) return meadow;
	if (!WORDS.every((word) => SWARD_GLSL.includes(inShader(KINDS, word))))
		throw new Error(
			'engine/meadow/sward.ts writes its numbers differently than plugs/slots/grass.ts'
		);
	const all = { ...KINDS, [kind]: row };
	const change = (text: string) =>
		WORDS.reduce((out, word) => out.replace(inShader(KINDS, word), inShader(all, word)), text);
	const turn = <M extends Material>(material: M): M =>
		graft(material, (shader) => {
			shader.vertexShader = change(shader.vertexShader);
			shader.fragmentShader = change(shader.fragmentShader);
		});
	const seen = new Set<Material>();
	meadow.object.traverse((o) => {
		for (const m of [(o as Mesh).material ?? []].flat()) if (!seen.has(m)) turn(m);
		for (const m of [(o as Mesh).material ?? []].flat()) seen.add(m);
	});
	const { onGreen } = meadow;
	return Object.assign(meadow, {
		onGreen: ((material, own) => turn(onGreen(material, own))) as Meadow['onGreen']
	});
}

const TURF: Record<Kind, Turf> = {
	lawn: { mow: 0.4 },
	meadow: { meadow: 1 },
	flowers: { flowers: 1 },
	bank: { bank: 1, damp: 0.7 }
};

export const mixtures: Family<Mixture> = {
	name: 'meadow.kind',
	version: 1,
	about: {
		...ABOUT,
		from: 'height, unevenness, width of a blade, stalks and dead leaves for lawn, meadow, wildflowers and bank (engine/meadow/contract.ts)'
	},
	says: 'In: metres and shares. Out: the mixture in every shader that asks for grass. The numbers stand in the GLSL text, so another row means a new program: about a second, once.',
	own: Object.fromEntries(Object.entries(KINDS).map(([kind, row]) => [kind, { ...row }])),
	limits: {
		tall: [0.01, 0.9],
		uneven: [0, 1.2],
		wide: [0.001, 0.012],
		stalks: [0, 0.4],
		litter: [0, 1]
	},
	most: { calls: 28, triangles: 700_000, mb: 40 },
	cost: (row, key) => ask(mixtures.show!(row, 1, key)),
	show(row, seed, key) {
		const kind = key as Kind;
		const same = WORDS.every((word) => row[word] === KINDS[kind][word]);
		const shown = green(round(RADIUS, TURF[kind], seed), RADIUS, (m) =>
			same ? m : mixed(m, kind, row)
		);
		Object.assign(shown.userData, { row });
		return shown;
	}
};
