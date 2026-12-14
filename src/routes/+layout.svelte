<script lang="ts">
	import '@fontsource/dm-serif-display/400.css';
	import '@fontsource-variable/dm-sans/index.css';
	import '#lib/steps.css';
	import favicon from '#lib/assets/singularity.svg';
	import { resolve } from '$app/paths';
	import { chrome } from '#lib/chrome.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Maia City</title>
</svelte:head>

<!-- I-104: the one container every route is drawn in; it never pans sideways (see .page). -->
<div class="page">
	{@render children()}
	{#if chrome.footer}
		<footer>
			<a href={resolve('site-notice/')}>Site notice</a>
			<a href={resolve('privacy-policy/')}>Privacy</a>
		</footer>
	{/if}
</div>

<style>
	/* Design tokens: warm cream paper, navy ink, amber actions. */
	:global(:root) {
		--bg: #f4eee2;
		--card: #fbf7ef;
		--card-2: #fffdf8;
		--ink: #16294a;
		--text: #2b3448;
		--muted: #6f7482;
		--line: #e6dece;
		--navy: #17345f;
		--navy-ink: #f4eee2;
		--amber: #f2b33d;
		--amber-ink: #16294a;
		--amber-dark: #9a6a0b;
		--green: #3e8a3a;
		--red: #b8432f;
		--serif: 'DM Serif Display', Georgia, serif;
		--sans: 'DM Sans Variable', system-ui, sans-serif;
		--radius: 20px;
		--radius-sm: 12px;
		/* I-326: the radii beyond the card's: a chip or a small tile, a field, a pill. */
		--radius-xs: 8px;
		--radius-field: 14px;
		--radius-pill: 999px;
		/* I-329: the large round corner of a sheet or the chat's composer. */
		--radius-lg: 28px;
		/* I-326: the type scale, picked from the sizes the views use (0.72, 0.8, 0.9, 1.1 and
		   1.5rem cover most of them), and the space scale. A component names a step, never a size. */
		--text-xs: 0.72rem;
		--text-sm: 0.8rem;
		--text-md: 0.9rem;
		--text-lg: 1.1rem;
		--text-xl: 1.5rem;
		/* I-329: the night views' steps: the smallest caption, and the display sizes of the
		   landing and sign-in headlines, fluid so a phone needs no size of its own. */
		--text-2xs: 0.6rem;
		--text-2xl: clamp(1.25rem, 5vw, 1.875rem);
		--text-3xl: clamp(1.75rem, 7vw, 2.25rem);
		--text-display: clamp(2rem, 9vw, 2.875rem);
		--space-1: 0.25rem;
		--space-2: 0.5rem;
		--space-3: 0.75rem;
		--space-4: 1rem;
		--space-5: 1.5rem;
		--space-6: 2rem;
		/* the uppercase label's tracking (the eyebrow, a field's label) */
		--tracking-label: 0.14em;
		/* I-329: a button's caps, the wide kicker over a headline, a tight display headline */
		--tracking-button: 0.08em;
		--tracking-wide: 0.24em;
		--tracking-tight: -0.035em;
		--shadow: 0 1px 2px rgb(22 41 74 / 4%), 0 8px 24px rgb(22 41 74 / 6%);
		/* I-293: a shadow that reaches 11 px, for a box clipped close below (the board's columns on
		   a phone, in 0.75rem of padding). */
		--shadow-close: 0 1px 2px rgb(22 41 74 / 4%), 0 3px 8px rgb(22 41 74 / 6%);
		/* I-184: the night palette of the landing, the sign-in and the account sheet. A shade of a
		   token is color-mix(in srgb, var(--token) N%, transparent), never a literal (rule 34). */
		--night: #0c1830;
		--night-2: #121c40;
		--memory-link: #6e8cff;
		--shade: #060a1c;
		--cream: #fff4dc;
		--glow: #ffcf6b;
		--glow-soft: #ffdb8f;
		--ember: #f39a1e;
		--coral: #ff9a7a;
		--mint: #e2eedb;
		--white: #fff;
		/* I-290: the logo's disc (singularity.svg's navy), the fill behind it in the nav pill's ring. */
		--logo-disc: #1f2c4a;
		/* Type beyond the body and headings: the landing's display face, its grotesque, its mono. */
		--display: 'Unbounded Variable', sans-serif;
		--grotesque: 'Bricolage Grotesque Variable', system-ui, sans-serif;
		--mono: 'IBM Plex Mono', monospace;
		/* I-184: the one stacking scale (rule 36), lowest first. */
		--z-below: -1;
		--z-raised: 1;
		--z-sticky: 2;
		--z-pane: 20;
		--z-header: 30;
		--z-pane-over: 35;
		--z-nav: 40;
		--z-nav-menu: 41;
		--z-modal: 50;
		--z-modal-top: 51;
	}
	:global(body) {
		margin: 0;
		font-size: 15px;
		font-family: var(--sans);
		background: var(--bg);
		color: var(--text);
		-webkit-font-smoothing: antialiased;
	}
	:global(h1, h2) {
		font-family: var(--serif);
		font-weight: 400;
		color: var(--ink);
		letter-spacing: -0.01em;
	}
	:global(h3, h4) {
		color: var(--ink);
	}
	:global(.eyebrow) {
		font-size: 0.72rem;
		font-weight: 500;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--muted);
	}
	:global(button, input, select, textarea) {
		font: inherit;
	}
	/* I-316: iOS Safari zooms into a focused field under 16px and stays zoomed, which pushed the
	   bottom bar off screen. Every field is 16px or more; the body's size stays 15px. A component
	   never sets a field's font (G: fields-no-zoom), so this one rule holds. Pinch-zoom stays. */
	:global(input, select, textarea) {
		font-size: max(16px, 1em);
	}
	:global(a) {
		color: var(--navy);
	}
	/* I-104: never wider than the screen; what would stick out sideways is clipped, so no view
	   pans left and right on a phone. A wide part (the board's columns, the nav tabs) scrolls in
	   its own box. clip, not hidden: it makes no scroll container, so sticky headers still work. */
	/* I-119: the nav pill and the back button share their height and their distance from the
	   bottom: low, and clear of the phone's home indicator. */
	:global(:root) {
		--pill-height: 2.75rem;
		--pill-safe: max(0px, calc(env(safe-area-inset-bottom) - 1rem));
		/* I-196: the shell's asides (details a fifth wider), and the bottom bar's room. */
		--aside-width: 17rem;
		--details-width: 20.4rem;
		/* I-235: an aside as a drawer on a phone or tablet; its close tab slides to this edge. I-257:
		   a little wider than the column (80% of a 390 px phone), leaving room for the scrim, back
		   and the close tab side by side. */
		--drawer-width: min(20rem, 80vw);
		--bar-room: calc(var(--pill-height) + var(--pill-safe) + 1rem);
	}
	.page {
		box-sizing: border-box;
		padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		width: 100%;
		max-width: 100vw;
		overflow-x: clip;
		/* I-118: long words, paths and code names wrap instead of widening their box. */
		overflow-wrap: anywhere;
	}
	/* I-118: layout boxes may shrink below their content's width, so a grid or flex column never
	   grows past the screen (clip above would only hide it). Zero specificity: a component can
	   still give one of its boxes a minimum width. */
	:global(
		:where(main div, main section, main article, main aside, main li, main details, main figure)
	) {
		min-width: 0;
	}
	.page > :global(main) {
		flex: 1;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
	}
	/* I-48: a view that fits (the board) holds the page to the viewport, so it never scrolls. */
	.page:has(> :global(main.fit)) {
		height: 100dvh;
		min-height: 0;
	}
	footer {
		display: flex;
		justify-content: flex-end;
		gap: 2rem;
		max-width: 1400px;
		width: 100%;
		box-sizing: border-box;
		margin: 2rem auto 0;
		padding: 1.2rem 1.5rem;
		border-top: 1px solid var(--line);
	}
	footer a {
		color: var(--muted);
		font-size: 0.75rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		text-decoration: none;
	}
	footer a:hover {
		color: var(--ink);
	}
	:global(button) {
		cursor: pointer;
		border: 1px solid var(--line);
		background: var(--card-2);
		color: var(--ink);
		border-radius: 999px;
		padding: 0.3rem 0.8rem;
		font-weight: 500;
	}
	:global(button:hover:not(:disabled)) {
		border-color: var(--ink);
	}
	:global(button[type='submit'], button.primary) {
		background: var(--amber);
		border-color: var(--amber);
		color: var(--amber-ink);
	}
	:global(button.round) {
		width: 2rem;
		height: 2rem;
		padding: 0;
		display: inline-grid;
		place-items: center;
		background: var(--amber);
		border-color: var(--amber);
		color: var(--amber-ink);
		font-size: 1rem;
	}
	/* I-235: the one dark control of the bottom area: the bar's buttons, the nav pill and the close
	   tabs. After button.round, so it wins over the amber at the same weight. */
	:global(.control, button.control) {
		color: var(--navy-ink);
		background: var(--navy);
		border-color: var(--navy);
		box-shadow: var(--shadow);
	}
	:global(button.control:hover:not(:disabled)) {
		color: var(--white);
		border-color: var(--navy);
	}
	/* I-235: the close tab: a half circle on the edge of what it closes, bulging down under the
	   chat. I-292: a drawer's close button is its own round toggle, in the drawer's corner. */
	:global(button.close-tab) {
		padding: 0;
		border: 0;
		display: grid;
		place-items: center;
	}
	:global(.close-tab.down) {
		width: var(--pill-height);
		height: calc(var(--pill-height) / 2);
		border-radius: 0 0 999px 999px;
	}
	:global(button:disabled) {
		opacity: 0.4;
		cursor: default;
	}
	:global(input, select, textarea) {
		border: 1px solid var(--line);
		background: var(--card-2);
		color: var(--text);
		border-radius: 14px;
		padding: 0.5rem 0.8rem;
	}
	:global(input:focus, select:focus, textarea:focus, button:focus-visible) {
		outline: 2px solid var(--amber);
		outline-offset: 1px;
	}
	/* I-312, I-326: the global primitives. A component uses these classes and the tokens above; it
	   writes no font-size, letter-spacing or border-radius of its own, and no .error or .empty rule
	   (G-353). The state and box primitives have no weight (:where), so a view's own rule still
	   places them; the type steps and button variants win over the bare button above. */
	:global(:where(.error)) {
		color: var(--red);
	}
	:global(:where(.empty)) {
		color: var(--muted);
	}
	:global(:where(.empty.flush)) {
		margin: 0;
	}
	/* A card: the paper box of a view. --card-radius squares it where it meets a screen's edge. */
	:global(:where(.card)) {
		background: var(--card);
		border-radius: var(--card-radius, var(--radius));
		box-shadow: var(--shadow);
	}
	/* A card inside a card. */
	:global(:where(.card.inset)) {
		background: var(--card-2);
		border-radius: var(--radius-sm);
		box-shadow: none;
	}
	:global(:where(.list)) {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* The small uppercase label over a value. */
	:global(:where(.label)),
	:global(.md th) {
		font-size: var(--text-xs);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
		color: var(--muted);
	}
	:global(:where(.pill)) {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		border-radius: var(--radius-pill);
	}
	/* A small uppercase badge beside a title: a gate's status, a trace record's kind and outcome
	   (I-375). A view sets only its colours. */
	:global(:where(.badge)) {
		font-size: var(--text-2xs);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
		padding: 0.12rem 0.5rem;
		border-radius: var(--radius-pill);
		border: 1px solid var(--line);
		background: var(--card-2);
		color: var(--muted);
		white-space: nowrap;
	}
	:global(.text-xs) {
		font-size: var(--text-xs);
	}
	:global(.text-sm) {
		font-size: var(--text-sm);
	}
	:global(.text-md) {
		font-size: var(--text-md);
	}
	:global(.text-lg) {
		font-size: var(--text-lg);
	}
	:global(.text-xl) {
		font-size: var(--text-xl);
	}
	/* A link drawn as a button. */
	:global(.btn) {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		border: 1px solid var(--line);
		background: var(--card-2);
		color: var(--ink);
		border-radius: var(--radius-pill);
		padding: 0.3rem 0.8rem;
		font-weight: 500;
		text-decoration: none;
	}
	:global(.btn.primary) {
		background: var(--amber);
		border-color: var(--amber);
		color: var(--amber-ink);
	}
	/* A row of a list or a sub-nav: no border, shaded when hovered or chosen. */
	:global(button.ghost, .btn.ghost) {
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text);
		text-align: left;
		font-weight: 400;
	}
	:global(button.ghost:hover:not(:disabled), .btn.ghost:hover) {
		background: var(--card-2);
	}
	/* A button that draws nothing of its own: a scrim, a whole card that is clickable. */
	:global(button.plain, .plain) {
		border: 0;
		border-radius: 0;
		padding: 0;
		background: none;
		color: inherit;
		font-weight: inherit;
	}
</style>
