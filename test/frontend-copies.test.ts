import { expect, test } from 'bun:test';
import { on } from './helpers/measure';

function count(declaration: string) {
	const result = on(
		{
			'src/lib/Test.svelte': `<style>@media (min-width: 1px) { .test {${declaration}} }</style>`
		},
		'frontend-copies'
	);
	return result.count;
}

test('token and reset values have the same verdict with or without whitespace', () => {
	for (const gap of ['', ' ', '\n\t']) {
		expect(
			count(
				[
					`font-size:${gap}var(--text-sm)`,
					`letter-spacing:${gap}0`,
					`border-radius:${gap}var(--radius) var(--radius) 0 0`,
					`border-radius:${gap}var(--radius-sm) var(--radius) var(--radius) var(--radius-sm)`,
					`font-size:${gap}inherit`,
					`border-radius:${gap}50%`
				].join(';')
			)
		).toBe(0);
	}
	expect(count('font-size:var(--text, var(--text-md)); /* font-size: 4px; */')).toBe(0);
});

test('literal units, mixed corners and literal fallbacks are detected individually', () => {
	for (const value of [
		'font-size: 1rem',
		'letter-spacing:-0.01em',
		'border-radius:8px',
		'border-radius:var(--radius) 0 2px 0',
		'border-radius:50% 1px',
		'font-size:var(--text, 12px)',
		'font-size:var(--primary, var(--fallback, 1rem))',
		'font-size:clamp(1rem, 3vw, 2rem)',
		'letter-spacing: calc(var(--tracking) + 1px)'
	])
		expect(count(value), value).toBe(1);
});
