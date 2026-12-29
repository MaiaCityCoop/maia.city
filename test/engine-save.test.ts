// A film saved as a video file: every picture of it once, its words broken into lines as the page
// breaks them, and an honest guess at how long it still takes.
import { expect, test } from 'bun:test';
import { type Kept, lit, pictures, remains, saved } from '../src/lib/engine/save';
import { broken, placedText } from '../src/lib/engine/written';

/** Every letter as wide as every other. */
const wide = (text: string) => text.length * 10;

test('words that fit stay in one line, and others break into lines of about the same length', () => {
	expect(broken('Except her.', wide, 200)).toEqual(['Except her.']);
	// One word alone in the last line is what a page avoids too.
	expect(broken('one two three four five', wide, 190)).toEqual(['one two three', 'four five']);
	expect(broken('', wide, 100)).toEqual([]);
	expect(broken('Unbreakable', wide, 20)).toEqual(['Unbreakable']);
});

test('a text lies where its anchor puts it; one line is as wide as its words, more are as wide as allowed', () => {
	const said = { place: [0.5, 0.9], anchor: [0.5, 1] } as const;
	const one = placedText(said, { width: 300, high: 50 }, [1000, 500]);
	expect([one.middle, one.top]).toEqual([500, 400]);
	const left = placedText(
		{ place: [0.1, 0], anchor: [0, 0] },
		{ width: 300, high: 50 },
		[1000, 500]
	);
	expect([left.middle, left.top]).toEqual([250, 0]);
});

test('a film has sixty pictures a second, and none after its end', () => {
	expect(pictures(2)).toBe(120);
	expect(pictures(1.001)).toBe(61);
	expect(pictures(0)).toBe(1);
});

test('what is left is guessed from the pictures made so far, and not from the first few', () => {
	expect(remains({ done: 5, all: 600 }, 1000)).toBeNull();
	expect(remains({ done: 100, all: 600 }, 10_000)).toBe(50);
});

/** A recorder that notes what it is given. */
function kept(fail?: number) {
	const got: string[] = [];
	const one: Kept = {
		add: async (second) => {
			if (got.length === fail) throw new Error('full');
			got.push(second.toFixed(3));
		},
		end: async () => new Blob(['film']),
		stop: async () => void got.push('stopped')
	};
	return { got, one };
}

test('every picture is drawn in order and waits for the one before; stopping ends it there', async () => {
	const { got, one } = kept();
	const order: string[] = [];
	const draw = async (second: number) => {
		order.push(`draw ${second.toFixed(3)}`);
		return () => void order.push(`show ${second.toFixed(3)}`);
	};
	const told: number[] = [];
	const file = await saved({ seconds: 0.05, draw, kept: one, tell: (n) => told.push(n) });
	expect(file?.size).toBe(4);
	expect(got).toEqual(['0.000', '0.017', '0.033']);
	expect(order.filter((o) => o.startsWith('show'))).toEqual([
		'show 0.000',
		'show 0.017',
		'show 0.033'
	]);
	expect(told).toEqual([1, 2, 3]);

	const half = kept();
	const stopping = new AbortController();
	const none = await saved({
		...{ seconds: 1, draw, kept: half.one, signal: stopping.signal },
		tell: (n) => n === 2 && stopping.abort()
	});
	expect(none).toBeNull();
	expect(half.got).toEqual(['0.000', '0.017', 'stopped']);
});

test('a picture that fails ends the file and says why', async () => {
	const { got, one } = kept(1);
	const draw = async () => () => {};
	await expect(saved({ seconds: 1, draw, kept: one, tell: () => {} })).rejects.toThrow('full');
	expect(got.at(-1)).toBe('stopped');
});

test('a browser that hands out only black pictures is found out within a second', () => {
	const looks = lit(3);
	const black = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
	looks(black);
	looks(black);
	expect(() => looks(black)).toThrow('black');
	// One pixel that is not black is enough, and then it is not looked at again.
	const fine = lit(1);
	fine(new Uint8ClampedArray([0, 0, 0, 255, 0, 2, 0, 255]));
	expect(() => fine(black)).not.toThrow();
});
