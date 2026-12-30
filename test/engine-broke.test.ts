// A length that does not fit is a RangeError with the same words wherever it happens, in a program's
// answer or in what the kernel hands to the GPU: a run's report has to say which it was.
import { expect, test } from 'bun:test';
import { broke, leave } from '../src/lib/engine/broke';
import { open } from '../src/lib/engine/program';
import { answering } from './helpers/program';

test('an answer that points out of its memory is told as the answer of a program', async () => {
	// Kind 1 (places): a hundred thousand of them at 32, in a memory of 64 KB.
	const program = await open(answering([1, 100_000, 32]));
	expect(() => program({ seed: 1, tick: 0, params: {}, text: '' })).toThrow(
		/^A program's answer cannot be read \(kind 1, 100000 at 32, 65536 bytes\): /
	);
});

test('what broke in the kernel is told with what it was asked, and keeps its cause', () => {
	const cause = new RangeError('Length out of range of buffer');
	const told = broke('part grass, 48000000 bytes', cause);
	expect(told.message).toBe(
		'The kernel broke (part grass, 48000000 bytes): Length out of range of buffer'
	);
	expect(told.cause).toBe(cause);
});

test('a kernel that is left gives back its GPU, and one that broke does so too', () => {
	const freed: string[] = [];
	const gpu = { free: () => freed.push('gpu') };
	const kernel = { free: () => freed.push('kernel') };
	leave(kernel, gpu, null);
	expect(freed).toEqual(['kernel', 'gpu']);
	// What broke answers no more and cannot be freed: its GPU is not in it.
	leave(kernel, gpu, new Error('broke'));
	expect(freed).toEqual(['kernel', 'gpu', 'gpu']);
});
