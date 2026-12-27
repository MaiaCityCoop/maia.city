// Somebody to measure by: 1.76 m, at ease, in plain clay like the figures beside an architect's
// model. It is the city's own body (engine/people/models), so a door that is too low shows here.
import { Float32BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { armsOf, legsOf, trunkOf } from '../../engine/people/models/body';
import { hairOf, headOf } from '../../engine/people/models/head';
import { solve } from '../../engine/people/motion/bones';
import { STANCES } from '../../engine/people/motion/stances';
import { weathered } from '../../engine/surface';

/** At ease: the weight on one leg, as people in the street stand (engine/people/motion). */
const EASE = STANCES.find(({ name }) => name === 'stand')!.at(0.1);

export function person(): Mesh<BufferGeometry, MeshStandardMaterial> {
	const parts = [
		trunkOf('jacket', true),
		legsOf('trousers', true),
		armsOf('long', true),
		headOf(true),
		hairOf('short', true)
	];
	const bones = solve(EASE);
	const [places, normals]: [number[], number[]] = [[], []];
	const [a, b] = [new Vector3(), new Vector3()];
	for (const { p, n, hold } of parts.flatMap((part) => part.corners)) {
		const [first, second, share] = hold;
		const from = bones[first]!;
		const to = bones[second]!;
		a.set(...p)
			.applyMatrix4(from)
			.lerp(b.set(...p).applyMatrix4(to), share);
		places.push(a.x, a.y, a.z);
		a.set(...n)
			.transformDirection(from)
			.lerp(b.set(...n).transformDirection(to), share)
			.normalize();
		normals.push(a.x, a.y, a.z);
	}
	const shape = new BufferGeometry();
	shape.setAttribute('position', new Float32BufferAttribute(places, 3));
	shape.setAttribute('normal', new Float32BufferAttribute(normals, 3));
	shape.computeBoundingBox();
	// The lower foot stands on the ground, whatever the pose did to the hips.
	shape.translate(0, -shape.boundingBox!.min.y, 0);
	const clay = new MeshStandardMaterial({ color: 0xa39c92, roughness: 0.82 });
	const mesh = new Mesh(shape, weathered(clay, { soak: 0.25 }));
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.name = 'person';
	return mesh;
}
