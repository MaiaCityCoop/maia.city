// A browser may take the GPU away in the middle of a film (its GPU process ends, a computer sleeps):
// the film is put up anew and goes on, but not for ever where it is the film that ends the GPU.
import { expect, test } from 'bun:test';
import { Again } from '../src/lib/engine/again';

test('what loses its GPU is put up again, three times in five minutes at most', () => {
	const again = new Again();
	expect([1_000, 2_000, 3_000, 4_000].map((at) => again.may(at))).toEqual([
		true,
		true,
		true,
		false
	]);
	// Later it may again: a computer that slept overnight has not worn it out.
	expect(again.may(302_500)).toBe(true);
	expect(again.may(302_600)).toBe(true);
	expect(again.may(302_700)).toBe(false);
});
