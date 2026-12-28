// What lies on the gravel for good, as the seven numbers of a file and as a thing of the shore.
import { PROPS } from '../../water/file';
import type { Thing } from '../../water/strewn';
import { THING } from './data';

export const told = (things: readonly Thing[]): Float32Array =>
	Float32Array.from(
		things.flatMap(({ kind, x, y, z, size, roll, wet }) => [
			PROPS.indexOf(kind as (typeof PROPS)[number]),
			...[x, y, z, size, roll, wet]
		])
	);

export const thingsIn = (numbers: Float32Array): Thing[] =>
	Array.from({ length: numbers.length / THING }, (_, i) => {
		const [kind, x, y, z, size, roll, wet] = numbers.subarray(
			i * THING,
			(i + 1) * THING
		) as never as [...[number, number, number, number, number, number, number]];
		return { kind: PROPS[kind]!, x, y, z, size, roll, wet, down: roll * 6.283 };
	});
