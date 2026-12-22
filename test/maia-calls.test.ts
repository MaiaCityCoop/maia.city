// The chat names the real ops avenMAIA runs, with a short summary of each input.
import { expect, test } from 'bun:test';
import { describeCall } from '../src/lib/maia-calls';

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
