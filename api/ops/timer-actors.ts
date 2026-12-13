import { defineActor, registerActor, tickPayload } from '../actors';

export const thumbnailsActor = defineActor({
	kind: 'thumbnails',
	description:
		'Backfills image thumbnails: every ten minutes its tick makes the missing ones, a few at a time.',
	initial: 'running',
	data: {},
	states: ['running'],
	transitions: [],
	messages: { tick: tickPayload },
	effects: ['thumbnails'],
	tick: { every_s: 600 },
	story: {
		summary:
			'Every ten minutes a schedule wakes the backfill, and Live makes a few missing image thumbnails.',
		lanes: ['Live'],
		steps: [
			{
				id: 'wake',
				lane: 'Live',
				title: 'A schedule wakes the backfill',
				when: { schedule: true },
				states: ['running']
			},
			{
				id: 'make',
				lane: 'Live',
				title: 'Live makes missing thumbnails',
				detail: 'a few at a time',
				when: { event: 'tick' },
				via: 'thumbnails'
			}
		]
	},
	handle: () => ({ effects: [{ adapter: 'thumbnails', write: { kind: 'backfill' } }] })
});

registerActor(thumbnailsActor);
