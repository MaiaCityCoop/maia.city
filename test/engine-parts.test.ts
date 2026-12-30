// What a film, a world or an asset consists of, as the version aside lists it.
import { expect, test } from 'bun:test';
import { partsOf } from '../src/lib/engine/parts';

const doc = (id: string, kind: 'program' | 'asset' | 'world' | 'timeline', title: string) =>
	({ id, kind, title }) as never;

test('the parts are listed by kind and name, without what is in view itself', () => {
	const at = (id: string) => ({ hall: 'one-move', wood: '12@345' })[id] ?? 'main';
	const docs = [
		doc('film', 'timeline', 'The film'),
		doc('wood', 'program', 'Wood'),
		doc('hall', 'asset', 'Hall'),
		doc('candle', 'asset', 'Candle'),
		doc('play', 'world', 'Playground')
	];
	expect(partsOf(docs, 'film', at)).toEqual([
		{ heading: 'Worlds', parts: [{ id: 'play', title: 'Playground', at: '' }] },
		{
			heading: 'Assets',
			parts: [
				{ id: 'candle', title: 'Candle', at: '' },
				{ id: 'hall', title: 'Hall', at: 'one-move' }
			]
		},
		{ heading: 'Programs', parts: [{ id: 'wood', title: 'Wood', at: 'one version' }] }
	]);
	expect(partsOf([doc('film', 'timeline', 'The film')], 'film', at)).toEqual([]);
});
