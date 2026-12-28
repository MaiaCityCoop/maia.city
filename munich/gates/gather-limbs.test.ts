// The card moves people by itself; where frames are gathered, the page works out once more how the
// arms and legs of the nearest stand (engine/people/limbs.ts). The two have to agree: a foot on the
// ground stays where it is while the body goes on over it, or the way back would be a wrong one.
import { expect, test } from 'bun:test';
import { Matrix4, Vector3 } from 'three';
import { Walls } from '../city/outlines';
import type { Kit } from '../engine/parts';
import { Limbs } from '../engine/people/limbs';
import { JOINT } from '../engine/people/motion/bones';
import { bakePoses } from '../engine/people/motion/clips';
import { PERSON_VERTEX } from '../engine/people/people-glsl';
import { populate } from '../engine/people/plan';
import { People } from '../engine/people/table';
import type { Movers } from '../engine/render/gather/movers';
import { asset, ground, outlines } from './read';

const DT = 1 / 30;
/** The parts `tell` counts through: the shins, and the joint below each. */
const SHINS = [
	[6, JOINT.footL],
	[8, JOINT.footR]
] as const;

/** The people of the town, and the parts that were told of the last one of them. */
function lays() {
	const height = ground();
	const names = ['ground', 'buildings', 'props', 'streets', 'lines'];
	const baked = Object.fromEntries(names.map((name) => [name, asset(name)]));
	const town = populate({ baked, height, walls: new Walls(outlines().list) } as unknown as Kit);
	const people = new People(town.people, town.ways, height);
	const told = new Map<number, number[]>();
	const movers = {
		wants: () => true,
		tell: (_id: number, _far: number, m: number[], part: number) => told.set(part, [...m])
	} as unknown as Movers;
	const limbs = new Limbs(movers, people, bakePoses());
	return { limbs, people, told, town };
}
let laid: ReturnType<typeof lays> | undefined;
const crowd = () => (laid ??= lays());

test('of whoever walks, one foot stands still while the body goes on', () => {
	const { limbs, people, told, town } = crowd();
	const at = { x: 0, y: 0, z: 0, heading: 0 };
	const stand = (i: number, time: number) => {
		limbs.tell(i, 3, time, false, people.whereIs(i, time, at), new Matrix4());
		const feet = SHINS.map(([part, joint]) =>
			new Vector3(...joint).applyMatrix4(new Matrix4().fromArray(told.get(part)!))
		);
		return { feet, body: new Vector3(at.x, at.y, at.z), parts: told.size };
	};
	const slips: number[] = [];
	for (let i = 0; i < town.people.length && slips.length < 400; i += 7) {
		const time = 100 + i * 0.013;
		const [a, b] = [stand(i, time), stand(i, time + DT)];
		expect(a.parts).toBe(9);
		const gone = b.body.distanceTo(a.body);
		if (gone < 0.9 * DT || gone > 2 * DT) continue;
		slips.push(Math.min(...a.feet.map((foot, k) => foot.distanceTo(b.feet[k]!))) / gone);
		// And both are where feet are.
		for (const foot of a.feet) expect(foot.distanceTo(a.body)).toBeLessThan(0.9);
	}
	slips.sort((a, b) => a - b);
	expect(slips.length).toBeGreaterThan(200);
	// While the weight goes from one foot to the other, both roll a little.
	expect(slips[slips.length >> 1]!).toBeLessThan(0.2);
	expect(slips[Math.floor(slips.length * 0.9)]!).toBeLessThan(0.7);
}, 180000);

test('whoever lets a tram pass comes to a stand with arms and legs', () => {
	const { limbs, people, told, town } = crowd();
	const at = { x: 0, y: 0, z: 0, heading: 0 };
	let seen = 0;
	for (let i = 0; i < town.people.length && seen < 200; i += 7) {
		if (!people.walks(i)) continue;
		seen++;
		const pace = people.speed(i);
		// The same step of the same walk, further and further into standing.
		const [walks, halfway, stands] = [0, 0.5, 1].map((still) => {
			people.pace(i, pace, 0, still);
			told.clear();
			limbs.tell(i, 3, 100, false, people.whereIs(i, 100, at), new Matrix4());
			return [...told.values()].flat();
		}) as [number[], number[], number[]];
		people.pace(i, pace, 0, 0);
		expect(halfway.length).toBe(9 * 16);
		for (let k = 0; k < halfway.length; k++)
			expect(halfway[k]!).toBeCloseTo((walks[k]! + stands[k]!) / 2, 4);
		expect(stands.some((v, k) => Math.abs(v - walks[k]!) > 0.05)).toBe(true);
	}
	expect(seen).toBe(200);
}, 180000);

test('the arms swing as they do on the card', () => {
	// limbs.ts has the same numbers; whoever changes one of these has to change it there as well.
	for (const line of [
		'if (bone >= 3 && bone <= 5) own = p.holds / 16;',
		'else if (bone >= 6 && bone <= 8) own = p.umbrella ? 1 : p.holds % 16;',
		'if (p.clip > 2 || bone < 3 || bone > 8) return m;',
		'float calm = 1.05 * fract(p.looks.x * 57.0) - 0.25 + (bone < 6 ? 0.18 : -0.18) * (fract(p.looks.x * 23.0) - 0.5);',
		'p.phase : p.phase * clip.z / arms.z;',
		'return goes(p, 1) * moving(arms, beat, bone);',
		'mat4 m = moving(CLIPS[p.clip], p.phase, bone);',
		'return m + (moving(rest, uTime / rest.z + p.looks.x, bone) - m) * p.still;'
	])
		expect(PERSON_VERTEX).toContain(line);
});
