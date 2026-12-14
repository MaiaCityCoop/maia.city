// I-459: avenMAIA's record of a turn names the intents a list really delegated, and nothing else.
import { expect, test } from 'bun:test';
import { changeNote, changesOf } from '../api/maia-ground';

const delegate = (input: object, result: unknown) =>
	changesOf(
		[{ op: 'intent.delegate', input: { ...input } }],
		[{ op: 'intent.delegate', ok: true, result }],
		() => true
	);

test('a call that delegated nothing changed nothing', () => {
	const error = 'question: it waits';
	const none = delegate(
		{ intents: ['I-1', 'I-2'] },
		{
			results: [
				{ intent: 'I-1', error },
				{ intent: 'I-2', error }
			]
		}
	);
	expect(changeNote(none)).toBe('Nothing was changed.');
	// Already delegated: nothing was written.
	expect(delegate({ intent: 'I-1' }, { id: 'x', txid: null, says: 'Already' })).toEqual([]);
	const some = {
		results: [
			{ intent: 'I-1', error },
			{ intent: 'I-2', txid: '7' },
			{ intent: 'I-3', txid: null }
		]
	};
	expect(delegate({ intents: ['I-1', 'I-2', 'I-3'] }, some)).toEqual(['intent.delegate I-2']);
	expect(delegate({ intent: 'I-4' }, { id: 'x', txid: '8' })).toEqual(['intent.delegate I-4']);
});
