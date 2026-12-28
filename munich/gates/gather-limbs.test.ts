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

test('of whoever walks, one foot stands still while the body goes on', () => {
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

test('the arms swing as they do on the card', () => {
	// limbs.ts has the same numbers; whoever changes one of these has to change it there as well.
	for (const line of [
		'if (bone >= 3 && bone <= 5) own = p.holds / 16;',
		'else if (bone >= 6 && bone <= 8) own = p.umbrella ? 1 : p.holds % 16;',
		'if (p.clip > 2 || bone < 3 || bone > 8) return m;',
		'float calm = 1.05 * fract(p.looks.x * 57.0) - 0.25 + (bone < 6 ? 0.18 : -0.18) * (fract(p.looks.x * 23.0) - 0.5);',
		'p.phase : p.phase * clip.z / arms.z;',
		'return moving(clip, p.phase, 1) * moving(arms, beat, bone);'
	])
		expect(PERSON_VERTEX).toContain(line);
});
