// I-180: errors that are never silent. The four measures of I-175's third slice each find every shape
// they count on a throwaway tree (and none of the allowed forms), then hold on this repository; the
// one logger writes one JSON line per event, spells errors out and hides sensitive fields.
import { describe, expect, test } from 'bun:test';
import { log } from '../api/log';
import { measure, on } from './helpers/measure';

describe('rules 24 and 28: no error dropped without a word', () => {
	test('silent swallows are found; said ones are not', () => {
		const r = on(
			{
				'api/a.ts': [
					'try { go(); } catch {}',
					'const x = await go().catch(() => null);',
					'// Unreachable: the default stands.',
					'const y = await go().catch(() => null);',
					'const z = await go().catch(() => []); // a missing list is an empty one',
					'go().then(ok, () => {});',
					'const w = await go().catch((e) => fail(e));'
				].join('\n')
			},
			'silent-catch'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('api/a.ts:1 an empty catch');
		expect(r.log).toContain('api/a.ts:2 a swallowed rejection');
		expect(r.log).toContain('api/a.ts:6 a swallowed rejection');
	});
	test('this repository has none (locked at 0 by I-244)', () =>
		expect(measure('silent-catch').count).toBe(0));
});

describe('rule 25: no floating promise', () => {
	test('an unhandled promise statement is found; awaited, voided and handled ones are not', () => {
		const r = on(
			{
				'api/tsconfig.json': JSON.stringify({
					compilerOptions: { strict: true, target: 'ES2022', module: 'ESNext', lib: ['ES2022'] },
					include: ['./**/*.ts']
				}),
				'api/a.ts': [
					'const go = async () => 1;',
					'export async function f() {',
					'\tgo();',
					'\tawait go();',
					'\tvoid go();',
					'\tgo().catch(() => 0);',
					'\tgo().then(() => 1, () => 0);',
					'\tgo().then(() => 1);',
					'}'
				].join('\n')
			},
			'floating-promises'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/a.ts:3 leaves a promise floating');
		expect(r.log).toContain('api/a.ts:8 leaves a promise floating');
	});
	test('this repository has none', () => expect(measure('floating-promises').count).toBe(0));
});

describe('rule 31: only Errors are thrown', () => {
	test('strings, objects and other non-errors are found; errors and rethrows are not', () => {
		const r = on(
			{
				'api/a.ts': [
					"throw 'nope';",
					'throw { code: 1 };',
					'throw `late ${x}`;',
					"throw new OpError(404, 'not_found');",
					"throw new Error('fault');",
					'throw e;'
				].join('\n')
			},
			'thrown-non-errors'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('api/a.ts:1 throws something that is not an Error');
		expect(r.log).toContain('api/a.ts:3 throws something that is not an Error');
	});
	test('this repository has none', () => expect(measure('thrown-non-errors').count).toBe(0));
});

describe('rule 32: one structured logger', () => {
	test('console outside api/log.ts and the terminal entry points is found', () => {
		const r = on(
			{
				'api/log.ts': 'console.error(line);\n',
				'api/dev.ts': "console.log('listening');\n",
				'api/ops/a.ts': "console.error(e);\n// console.log('fine in a comment')\n"
			},
			'unstructured-logs'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('api/ops/a.ts:1 logs with console');
	});
	test('this repository has none', () => expect(measure('unstructured-logs').count).toBe(0));

	test('log() writes one JSON line: level, event, fields, the error spelled out, secrets hidden', () => {
		const lines: string[] = [];
		const keep = console.error;
		console.error = (line: string) => void lines.push(line);
		try {
			log('error', 'request.failed', {
				path: '/api/op/x',
				error: new Error('boom'),
				headers: { authorization: 'Bearer made-up', accept: 'json' },
				userEmail: 'someone@example.org'
			});
		} finally {
			console.error = keep;
		}
		expect(lines.length).toBe(1);
		const entry = JSON.parse(lines[0]);
		expect(entry).toMatchObject({
			level: 'error',
			event: 'request.failed',
			path: '/api/op/x',
			error: { name: 'Error', message: 'boom' },
			headers: { authorization: '[redacted]', accept: 'json' },
			userEmail: '[redacted]'
		});
		expect(lines[0]).not.toContain('made-up');
		expect(lines[0]).not.toContain('someone@example.org');
	});
});
