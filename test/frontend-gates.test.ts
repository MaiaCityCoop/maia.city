// I-184: the frontend's gates (I-175 slice 7, rules 29, 34, 36 to 39). Each measure finds every shape
// it counts on a throwaway tree, and none of the allowed forms; then this repository holds its rule.
import { describe, expect, test } from 'bun:test';
import { measure, on } from './helpers/measure';

const lines = (...xs: string[]) => xs.join('\n');

describe('rule 29: what a component starts it stops', () => {
	test('an unremoved listener, an uncleared interval and an unclosed stream are found', () => {
		const r = on(
			{
				'src/lib/A.svelte': lines(
					"addEventListener('popstate', go);",
					'const t = setInterval(go, 1000);',
					'const s = new EventSource(url);'
				),
				'src/lib/B.ts': lines(
					"addEventListener('x', go);",
					"removeEventListener('x', go);",
					"addEventListener('y', go, { signal });",
					'const t = setInterval(go, 1);',
					'clearInterval(t);'
				)
			},
			'listener-cleanup'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('src/lib/A.svelte:1 addEventListener');
		expect(r.log).toContain('src/lib/A.svelte:2 setInterval');
		expect(r.log).toContain('src/lib/A.svelte:3 a stream');
	});
	test('this repository has none', () => expect(measure('listener-cleanup').count).toBe(0));
});

describe('rule 34: colors and type from tokens', () => {
	test('hand-written colors and font stacks are found; tokens, entities and var() are not', () => {
		const r = on(
			{
				'src/lib/A.svelte': lines(
					'<p>&#215;</p>',
					'<style>',
					'  --night: #0c1830;',
					'  a { color: #fff; }',
					'  b { color: rgba(0, 0, 0, 0.5); }',
					'  i { color: var(--night); font-family: var(--mono); }',
					"  u { font-family: 'IBM Plex Mono', monospace; }",
					'  s { font-family: inherit; }',
					'</style>'
				),
				'src/lib/assets/scene.svg': '<svg fill="#fff"></svg>'
			},
			'style-literals'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('src/lib/A.svelte:4 a color');
		expect(r.log).toContain('src/lib/A.svelte:5 a color');
		expect(r.log).toContain('src/lib/A.svelte:7 a font stack');
	});
	test('this repository stays within its ratchet', () =>
		expect(measure('style-literals').count).toBeLessThanOrEqual(21));
});

describe('rule 36: one stacking scale', () => {
	test('a z-index number is found; the scale and its uses are not', () => {
		const r = on(
			{
				'src/lib/a.css': lines(
					':root { --z-nav: 40; }',
					'.a { z-index: 3; }',
					'.b { z-index: var(--z-nav); }',
					'.c { z-index:-1; }'
				)
			},
			'z-index-literals'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('src/lib/a.css:2');
		expect(r.log).toContain('src/lib/a.css:4');
	});
	test('this repository has none', () => expect(measure('z-index-literals').count).toBe(0));
});

describe('rule 37: every control has a name', () => {
	test('icon-only controls without a label are found; labelled and worded ones are not', () => {
		const r = on(
			{
				'src/lib/A.svelte': lines(
					'<script>import Icon from "./Icon.svelte";</script>',
					'<button onclick={x}><Icon name="x" /></button>',
					'<button aria-label="Close"><Icon name="x" /></button>',
					'<a href="/a"><svg viewBox="0 0 1 1"></svg></a>',
					'<button>{label}</button>',
					'<div role="button" tabindex="0"><span aria-hidden="true">x</span></div>',
					'{#if open}<button title="Open"><Icon name="arrow" /></button>{/if}',
					'<a href="/b">Back</a>'
				)
			},
			'unlabeled-controls'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('src/lib/A.svelte:2 a <button>');
		expect(r.log).toContain('src/lib/A.svelte:4 a <a>');
		expect(r.log).toContain('src/lib/A.svelte:6 a <div>');
	});
	test('this repository has none', () => expect(measure('unlabeled-controls').count).toBe(0));
});

describe('rule 38: icons are drawn once, in Icon.svelte', () => {
	test('a fixed-box inline svg is found; Icon.svelte and data-sized charts are not', () => {
		const r = on(
			{
				'src/lib/A.svelte': lines(
					'<svg viewBox="0 0 24 24"><path d="M0 0" /></svg>',
					'<svg class="spark" viewBox={`0 0 ${w} ${h}`}><polyline /></svg>'
				),
				'src/lib/Icon.svelte': '<svg viewBox="0 0 24 24"></svg>'
			},
			'inline-icons'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('src/lib/A.svelte:1 an inline icon');
	});
	test('this repository has none', () => expect(measure('inline-icons').count).toBe(0));
});

describe('rule 39: a fetching component shows waiting and failure', () => {
	test('missing error and loading states are found; present or explained ones are not', () => {
		const r = on(
			{
				'src/lib/A.svelte': "<script>op('x.list');</script>",
				'src/lib/B.svelte': lines(
					"<script>fetch('/a');</script>",
					'<div aria-busy={!a}></div>',
					'<p role="alert">{e}</p>'
				),
				'src/lib/C.svelte': lines(
					'<script>',
					'// no error state: decoration. no loading state: it fades in.',
					"fetch('/scene.svg');",
					'</script>'
				),
				'src/lib/D.svelte': '<p>No fetch here.</p>'
			},
			'data-states'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('src/lib/A.svelte:1 fetches but has no error state');
		expect(r.log).toContain('src/lib/A.svelte:1 fetches but has no loading state');
	});
	test('this repository stays within its ratchet', () =>
		expect(measure('data-states').count).toBeLessThanOrEqual(15));
});
