// I-283: the avenMAIA chat on a phone (Samuel, 2026-12-10, from an iPhone). The message field had a
// quarter of the width beside Send and Image; an attached image ran over the conversation;
// and the close tab hung below the card as a dark half circle on the backdrop. Now, at 390 px, the
// composer follows the Claude app's: one rounded container holding everything you send. Idle it is
// one row (attach, the field taking the width left, send), the buttons round icons with labels
// and 44 px targets; with text or images it grows into a card, the thumbnails at its top, the field
// across it, the buttons in a row below. The conversation scrolls above it (it may shrink, the
// composer not). On a phone return is a new line. The close tab is the card's own: its colour, an ink
// cross, a bulge of its outline at the bottom centre, and from its lower edge to the nav pill is the
// bar's own gap. Escape and the backdrop still close it. Renders the chat and its thumbnail row (compiled for the server
// from their own sources) for the structure; computes the geometry from the styles and tokens.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile, compileModule } from 'svelte/compiler';
import { render } from 'svelte/server';
import { sendsOnEnter } from '../src/lib/chat-keys';

const root = new URL('../', import.meta.url).pathname;
/** Builds a component of src/lib with everything it imports, compiled for the server; SvelteKit's
 *  $app modules are stood in for by empty values (no environment is read while rendering). */
async function built(name: string) {
	const outdir = join(root, `node_modules/.cache/gate-chat-phone-${process.pid}`);
	const out = await Bun.build({
		entrypoints: [join(root, `src/lib/${name}`)],
		target: 'bun',
		outdir,
		plugins: [
			{
				name: 'svelte-server',
				setup(b) {
					b.onResolve({ filter: /^\$app\// }, (a) => ({ path: a.path, namespace: 'app' }));
					b.onLoad({ filter: /.*/, namespace: 'app' }, () => ({
						contents: `export const PUBLIC_API_URL = '', PUBLIC_AUTH_URL = 'http://localhost',
							PUBLIC_ENV_NAME = 'test', PUBLIC_LIVE_APP_URL = '', PUBLIC_SIGNIN = '',
							PUBLIC_REALTIME_URL = ''; export const resolve = (p) => p;`,
						loader: 'js'
					}));
					b.onLoad({ filter: /\.svelte$/ }, async (a) => ({
						contents: compile(await Bun.file(a.path).text(), {
							generate: 'server',
							filename: a.path
						}).js.code,
						loader: 'js'
					}));
					b.onLoad({ filter: /\.svelte\.ts$/ }, async (a) => {
						const js = new Bun.Transpiler({ loader: 'ts' }).transformSync(
							await Bun.file(a.path).text()
						);
						return {
							contents: compileModule(js, { generate: 'server', filename: a.path }).js.code,
							loader: 'js'
						};
					});
				}
			}
		]
	});
	expect(out.logs.map(String)).toEqual([]);
	return import(join(outdir, `${name.replace(/\.(svelte|ts)$/, '')}.js`));
}
/** The chat as the server draws it when it opens. */
const drawn = render((await built('MaiaChat.svelte')).default, {
	props: { onClose: () => {}, onIntent: () => {} }
}).body;
/** The class list of the rendered element that opens at `at`, without Svelte's scoping class. */
const classAt = (html: string, at: number) =>
	(/^<[a-z]+[^>]*?class="([^"]*)"/.exec(html.slice(at))?.[1] ?? '').replace(/\s*svelte-\w+/g, '');

const read = (f: string) => readFileSync(`src/${f}`, 'utf8');
const brand = read('lib/brand/brand.css');
const bar = read('lib/shell/BottomBar.svelte');
const chat = read('lib/MaiaChat.svelte');
const markup = chat.slice(chat.indexOf('</script>'), chat.indexOf('<style>'));

/** The declarations of the first rule whose selector is exactly `sel`. */
function rule(src: string, sel: string) {
	const style = src.slice(src.indexOf('<style>'));
	const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return style.match(new RegExp(`\\n\\t+${esc} \\{([^}]*)\\}`))?.[1] ?? '';
}
const decl = (body: string, prop: string) =>
	body.match(new RegExp(`(?:^|\\s)${prop}:\\s*([^;]+);`))?.[1]?.trim();

const PHONE = 390;
const REM = 16;
const tokens: Record<string, number> = {
	'pill-height': Number(brand.match(/--pill-height:\s*([\d.]+)rem;/)?.[1]) * REM,
	// a phone without a home indicator; the safe area moves the bar and the chat alike
	'pill-safe': 0
};
/** A length of the sources in px on the phone: rem, px, vw, var(), +, - and / n inside calc(). */
function px(v: string | undefined): number {
	const expr = (v ?? '')
		.replace(/^calc\((.*)\)$/, '$1')
		.replace(/var\(--([\w-]+)\)/g, (_, n: string) => String(tokens[n] ?? NaN))
		.replace(/([\d.]+)rem/g, (_, n: string) => String(Number(n) * REM))
		.replace(/([\d.]+)vw/g, (_, n: string) => String((Number(n) * PHONE) / 100))
		.replace(/([\d.]+)px/g, '$1');
	if (!/^[\d.\s+\-*/]+$/.test(expr)) return NaN;
	// terms joined by + and -, each numbers multiplied or divided left to right
	return expr
		.replace(/\s+/g, '')
		.split(/(?=[+-])/)
		.reduce((sum, term) => {
			const [first, ...rest] = term.split(/(?=[*/])/);
			const factor = (v: number, f: string) =>
				f[0] === '*' ? v * Number(f.slice(1)) : v / Number(f.slice(1));
			return sum + rest.reduce(factor, Number(first));
		}, 0);
}

/** The rendered element that opens at `at`, up to its own closing tag (no nesting of the same tag). */
const element = (html: string, at: number, tag: string) =>
	html.slice(at, html.indexOf(`</${tag}>`, at) + tag.length + 3);
const form = element(drawn, drawn.indexOf('<form'), 'form');
const button = (label: string) => {
	const at = form.search(new RegExp(`<button[^>]*aria-label="${label}"`));
	return at < 0 ? '' : element(form, at, 'button');
};

test('one composer holds the field and its two buttons, as labelled icons', () => {
	expect(classAt(drawn, drawn.indexOf('<form')).split(' ')).toContain('composer');
	expect(drawn.match(/<form/g)?.length).toBe(1);
	expect(form).toContain('aria-label="Message avenMAIA"');
	for (const label of ['Attach image', 'Send']) {
		const b = button(label);
		expect(b, label).toContain('<svg');
		// an icon, no words: nothing but the drawing inside the button
		expect(b.replace(/<!--[\s\S]*?-->/g, '').replace(/<svg[\s\S]*<\/svg>/, ''), label).toMatch(
			/^<button[^>]*>\s*<\/button>$/
		);
	}
	expect(button('Send')).toMatch(/type="submit"/);
	expect(button('Send')).toMatch(/disabled/);
});

test('idle it is one row; the field takes the width the buttons leave', () => {
	const c = rule(chat, '.composer');
	expect(decl(c, 'grid-template-columns')).toBe('auto 1fr auto');
	expect(decl(c, 'grid-template-areas')).toBe("'add field send'");
	expect(decl(rule(chat, 'textarea'), 'grid-area')).toBe('field');
	expect(decl(rule(chat, '.add'), 'grid-area')).toBe('add');
	expect(decl(rule(chat, '.send'), 'grid-area')).toBe('send');
	// Each button is a 44 px target.
	const tool = rule(chat, '.tool');
	expect(px(decl(tool, 'width'))).toBeGreaterThanOrEqual(44);
	expect(px(decl(tool, 'height'))).toBeGreaterThanOrEqual(44);
	// At 390 px the card is 358 px; the field keeps at least half of it beside the two buttons.
	const card = Math.min(40 * REM, PHONE - 2 * REM);
	expect(decl(rule(chat, '.chat'), 'width')).toBe('min(40rem, calc(100vw - 2rem))');
	const margin = decl(c, 'margin')?.split(/\s+/) ?? [];
	const inner = card - 2 * px(margin[1] ?? margin[0]) - 2 * px(decl(c, 'padding')) - 2;
	const fieldWidth = inner - 2 * px(decl(tool, 'width')) - 2 * px(decl(c, 'gap'));
	expect(fieldWidth).toBeGreaterThanOrEqual(card / 2);
});

test('with text or images it grows into a card: thumbnails on top, the field, then the buttons', async () => {
	expect(chat).toContain("const open = $derived(draft !== '' || attached.length > 0);");
	expect(markup).toContain('<form class="composer radius" class:open');
	expect(decl(rule(chat, '.composer.open'), 'grid-template-areas')?.replace(/\s+/g, ' ')).toBe(
		"'images images images' 'field field field' 'add . send'"
	);
	expect(chat).toMatch(/\.composer :global\(\.images\) \{\s*grid-area: images;/);
	// The thumbnails of the message being written are inside the composer, and only there.
	const src = markup.slice(markup.indexOf('<form'), markup.indexOf('</form>'));
	expect(src.indexOf('<ChatImages bind:images={attached} removable />')).toBeGreaterThan(-1);
	expect(markup.match(/bind:images=\{attached\}/g)?.length).toBe(1);
	// Drawn full: every thumbnail, each with a round x to remove it.
	const { MAX_IMAGES } = await built('maia-images.ts');
	const full: { hash: string; src: string }[] = Array.from({ length: MAX_IMAGES }, (_, i) => ({
		hash: `${i}`.padStart(64, '0'),
		src: `data:image/png;base64,${i}`
	}));
	const row = render((await built('ChatImages.svelte')).default, {
		props: { images: full, removable: true }
	}).body;
	expect(classAt(row, row.indexOf('<div'))).toBe('images pending');
	expect(row.match(/<img /g)?.length).toBe(MAX_IMAGES);
	expect(row.match(/aria-label="Remove image \d+"[^>]*>\s*<svg/g)?.length).toBe(MAX_IMAGES);
	expect(decl(rule(read('lib/ChatImages.svelte'), '.images.pending'), 'margin')).toBe('0');
	// The field grows with its lines up to a cap, then scrolls.
	expect(decl(rule(chat, 'textarea'), 'max-height')).toMatch(/rem$/);
	expect(decl(rule(chat, 'textarea'), 'overflow-y')).toBe('auto');
	expect(chat).toContain('field.style.height = `${field.scrollHeight}px`;');
});

test('the conversation scrolls above the composer, which never shrinks under it', () => {
	expect(decl(rule(chat, '.log'), 'min-height')).toBe('0');
	expect(decl(rule(chat, '.log'), 'overflow-y')).toBe('auto');
	expect(decl(rule(chat, '.composer'), 'flex')).toBe('none');
	const log = drawn.indexOf('<div class="log');
	expect(log).toBeGreaterThan(-1);
	expect(log).toBeLessThan(drawn.indexOf('<form'));
});

test("the close tab is the card's own: its colour, an ink cross, a bulge at its edge", () => {
	expect(markup).toMatch(
		/<button type="button" class="close-tab" aria-label="Close" onclick=\{onClose\}>/
	);
	// Drawn: right after the composer, the last thing in the card, not a dark control.
	const tab = drawn.lastIndexOf('<button');
	expect(classAt(drawn, tab)).toBe('close-tab');
	expect(drawn.slice(drawn.lastIndexOf('</form>'), tab)).toMatch(/^<\/form>\s*$/);
	expect(drawn).toMatch(/<button type="button" class="close-tab svelte-\w+" aria-label="Close">/);
	expect(drawn).not.toMatch(/class="[^"]*control[^"]*close-tab/);
	const look = rule(chat, '.close-tab');
	expect(decl(look, 'background')).toBe('var(--paper)');
	expect(markup).toContain('class="chat sheet"');
	expect(brand).toMatch(
		/\n\.sheet \{[^}]*background: var\(--paper\);[^}]*box-shadow: var\(--shadow\);/
	);
	expect(decl(look, 'box-shadow')).toBe('var(--shadow)');
	expect(decl(look, 'height')).toBe('calc(var(--pill-height) / 2)');
	// It hangs from the card's bottom centre, and its shadow is cut where it joins the card.
	expect(decl(look, 'top')).toBe('100%');
	expect(decl(look, 'left')).toBe('50%');
	expect(decl(look, 'clip-path')).toMatch(/^inset\(0 -/);
});

test("from the card's lowest edge to the nav pill is the bar's own gap", () => {
	const chatBottom = px(decl(rule(chat, '.chat'), 'bottom'));
	const tabHeight = tokens['pill-height']! / 2;
	const b = rule(bar, '.bar');
	const pillTop = px(decl(b, 'bottom')) + px(decl(b, 'height'));
	const gap = px(decl(b, 'gap'));
	expect(Number.isFinite(chatBottom)).toBe(true);
	expect(gap).toBeGreaterThan(0);
	expect(chatBottom - tabHeight - pillTop).toBeCloseTo(gap, 3);
});

test('return sends on a wide screen, is a new line on a phone; Escape and the backdrop close', () => {
	const enter = { key: 'Enter', shiftKey: false };
	expect(sendsOnEnter(enter, false)).toBe(true);
	expect(sendsOnEnter({ ...enter, shiftKey: true }, false)).toBe(false);
	expect(sendsOnEnter(enter, true)).toBe(false);
	expect(sendsOnEnter({ key: 'a', shiftKey: false }, false)).toBe(false);
	expect(chat).toContain("if (sendsOnEnter(e, matchMedia('(pointer: coarse)').matches)) {");
	// I-360: the backdrop is a button out of the tab order (Biome's a11y rules), still closing on a click.
	expect(markup).toMatch(
		/<button\s+type="button"\s+class="backdrop"\s+aria-label="[^"]+"\s+tabindex="-1"\s+onclick=\{onClose\}\s*><\/button>/
	);
	expect(chat).toMatch(/if \(e\.key === 'Escape'\) onClose\(\);/);
});
