// The chat names the real ops avenMAIA runs, with a short summary of each input.
import { expect, test } from 'bun:test';
import { describeCall } from '../src/lib/maia-calls';
import { type Did, journey, nowDoing } from '../src/lib/maia-journey';

test('an execute shows each op with its input', () => {
	const args = JSON.stringify({
		calls: [
			{ op: 'intent.create', input: { title: 'Stream the chat' } },
			{ op: 'intent.delegate', input: { intent: 'I-33', to: 'claude' } }
		]
	});
	expect(describeCall('execute', args)).toEqual([
		{ op: 'intent.create', detail: 'title: Stream the chat' },
		{ op: 'intent.delegate', detail: 'intent: I-33, to: claude' }
	]);
});

test('a search shows its query; cut-off arguments still name their ops', () => {
	expect(describeCall('search', '{"query":"intent"}')).toEqual([
		{ op: 'search', detail: '"intent"' }
	]);
	expect(describeCall('execute', '{"calls":[{"op":"intent.get","input":{"inte')).toEqual([
		{ op: 'intent.get', detail: '' }
	]);
});

test('her way is told in plain words: what runs, what was wrong, what she writes', () => {
	const call = (op: string, input: object) => JSON.stringify({ calls: [{ op, input }] });
	const steps: Did[] = [
		{ tool: 'execute', input: call('face.find', { query: 'ring' }), ok: true },
		{ tool: 'execute', input: call('face.make', { id: 'ring', title: 'A "ring"' }), ok: true },
		{ tool: 'execute', input: call('artifact.list', {}), ok: false },
		{ tool: 'execute', input: call('face.show', { title: 'Progress' }) }
	];
	steps[1].again = true;
	expect(journey(steps).map((l) => `${l.state}: ${l.text}`)).toEqual([
		'done: Looked for a component that fits',
		'again: Built and tried “A "ring"”: not right yet, so she corrects it',
		'failed: Reading artifact data: that did not work',
		'now: Drawing “Progress”'
	]);
	expect(nowDoing([], null)).toBe('Reading your message');
	expect(nowDoing(steps, { op: 'face.make', lines: 40 })).toBe(
		'Writing the component: 40 lines so far'
	);
	expect(nowDoing(steps.slice(0, 2), null)).toBe('Working out what was wrong');
});
