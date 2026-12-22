// I-316: a text field never zooms the page on iOS. iOS Safari zooms into a focused field whose
// text is under 16px and does not zoom back, which pushed the bottom bar (back, the nav pill) off
// screen. One rule in brand.css sets every input, select and textarea to 16px or more;
// no component rule sets a field's font smaller, nor resets it with the `font` shorthand (which
// would undo the global size). Pinch-zoom stays possible.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { bigEnough, BRAND, fieldClasses, smallFields } from '../scripts/field-sizes';

const GLOBAL_RULE = '\n\tfont: inherit;\n\tfont-size: max(16px, 1em);';

test('every field is 16px or more: one global rule, no component sets it smaller', () => {
	const fields = /\ninput,\nselect,\ntextarea \{([^}]*)\}/.exec(readFileSync(BRAND, 'utf8'))?.[1];
	// the size comes after the inherited font, so it wins
	expect(fields).toContain(GLOBAL_RULE);
	expect(smallFields()).toEqual([]);
});

test('the counter sees a small field and a reset font', () => {
	expect(bigEnough('15px')).toBe(false);
	expect(bigEnough('0.8rem')).toBe(false);
	expect(bigEnough('1em')).toBe(false);
	expect(bigEnough('18px')).toBe(true);
	expect(bigEnough('1rem')).toBe(true);
	expect(bigEnough(' max(16px, 1em)')).toBe(true);
	expect(
		fieldClasses('<input class="a b" /><textarea class:c={x}></textarea><div class="d">')
	).toEqual(new Set(['a', 'b', 'c']));
});

test('pinch-zoom stays and the browser test focuses a field on a phone', () => {
	const viewport = readFileSync('src/app.html', 'utf8');
	expect(viewport).not.toMatch(/user-scalable\s*=\s*(no|0)|maximum-scale/);
	expect(readFileSync('e2e/app.spec.ts', 'utf8')).toContain('I-316: fields never zoom');
});
