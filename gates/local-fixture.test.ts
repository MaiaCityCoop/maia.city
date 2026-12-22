// I-311. Apply the same rule to every tracked test, including future suites.
import { expect, test } from 'bun:test';
import { measure } from '../test/helpers/measure';
import { useLocal } from '../test/helpers/local';

test('all suites use shared fixtures, scanner discovery and API definitions', () => {
	const result = measure('test-setup-copies');
	expect(result.log).toBe('');
	expect(result.count).toBe(0);
});

const { run, sql, ctx, actors } = useLocal('local-fixture');

test('useLocal runs ops as its actor and SQL on its own database', async () => {
	const { id } = await run('artifact.add', {
		kind: 'other',
		title: 'Fixture',
		url: 'https://example.com/fixture'
	});
	const [row] = await sql('SELECT title FROM artifact WHERE id = $1', [id]);
	expect(row.title).toBe('Fixture');
	expect(ctx.user).toEqual(actors.admin);
	await expect(run('members.list', {}, actors.traveler)).rejects.toThrow();
});
