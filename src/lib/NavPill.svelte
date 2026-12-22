<script lang="ts">
	import Icon from './Icon.svelte';
	import pillRing from './assets/pill-ring.svg';
	import Button from './brand/Button.svelte';
	import Logo from './Logo.svelte';
	// The bottom navigation pill (I-30): home, avenMAIA (the star) and who you are. I-195: everyone
	// sees the star; only admins are handed onMaia, so for anyone else it is there but disabled.
	// I-71: the right wing is the account: the signed-in person's initial; it opens a small panel
	// centred above the logo (I-89) with name, role, the profile page (I-236) and Sign out. A click
	// outside or Escape closes it; the panel is kept inside the screen.
	import { resolve } from '$app/paths';
	import { ENV_NAME } from './api';

	let {
		me,
		onHome,
		onMaia,
		onSignOut
	}: {
		me: { name: string; role: string };
		onHome: () => void;
		onMaia?: () => void;
		onSignOut: () => void;
	} = $props();
	const initial = $derived((me.name.trim()[0] ?? '?').toUpperCase());

	let open = $state(false);
	let button = $state<HTMLButtonElement>();
	let star = $state<HTMLButtonElement>();
	let panel = $state<HTMLDivElement>();
	let left = $state(0);
	const MARGIN = 12;

	/** Centres the panel over the logo (I-89), then keeps it inside the viewport. */
	function place() {
		if (!button || !panel) return;
		const b = (star ?? button).getBoundingClientRect();
		const w = panel.offsetWidth;
		const centred = b.left + b.width / 2 - w / 2;
		left = Math.max(MARGIN, Math.min(centred, window.innerWidth - w - MARGIN));
	}
	function toggle() {
		open = !open;
		if (open) queueMicrotask(place);
	}
	function outside(e: PointerEvent) {
		const t = e.target as Node;
		if (open && !panel?.contains(t) && !button?.contains(t)) open = false;
	}
	function key(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			open = false;
			button?.focus();
		}
	}
	$effect(() => {
		if (open) place();
	});
</script>

<svelte:window onpointerdown={outside} onkeydown={key} onresize={() => open && place()} />

<nav class="pill control" aria-label="Quick">
	<!-- The brand's ring, wrapping the pill and the star as one shape. -->
	<img class="outline" src={pillRing} alt="" />
	<button type="button" class="home" aria-label="Home" onclick={onHome}>
		<Icon name="home" size={19} />
	</button>
	<button
		type="button"
		bind:this={star}
		class="star"
		aria-label={onMaia ? 'Talk to avenMAIA' : 'avenMAIA (admins only)'}
		title={onMaia ? undefined : 'avenMAIA is for admins for now'}
		disabled={!onMaia}
		onclick={onMaia}
	>
		<Logo size="82%" star />
	</button>
	<button
		type="button"
		bind:this={button}
		class="me text-lg"
		aria-label={`Account: ${me.name}`}
		aria-haspopup="menu"
		aria-expanded={open}
		onclick={toggle}
	>
		{initial}
	</button>
</nav>

{#if open}
	<div
		class="account sheet"
		role="menu"
		aria-label="Account"
		bind:this={panel}
		style:left={`${left}px`}
	>
		<p class="name">{me.name}</p>
		<p class="role text-sm"><strong class={me.role}>{me.role}</strong> · {ENV_NAME}</p>
		<Button small role="menuitem" href={resolve('profile/')}>Profile</Button>
		<Button small role="menuitem" onclick={onSignOut}>Sign out</Button>
		<!-- I-196: the bottom bar holds the screen's edge, so the legal links live here. -->
		<p class="legal text-sm">
			<a role="menuitem" href={resolve('site-notice/')}>Site notice</a>
			<a role="menuitem" href={resolve('privacy-policy/')}>Privacy</a>
		</p>
	</div>
{/if}

<style>
	.pill {
		--unit: calc(1 / 60 * var(--pill-height));
		position: relative;
		height: var(--pill-height);
		box-sizing: border-box;
		display: flex;
		align-items: center;
		z-index: var(--z-nav);
	}
	/* Drawn on the pill's own plan (228 by 60, the ring 24 outside), so it scales with the pill. */
	.outline {
		position: absolute;
		left: calc(var(--unit) * -24);
		top: calc(var(--unit) * -24);
		width: calc(var(--unit) * 276);
		height: calc(var(--unit) * 108);
		max-width: none;
		pointer-events: none;
	}
	button {
		display: grid;
		place-items: center;
		flex: none;
	}
	.home,
	.me {
		width: calc(var(--unit) * 76);
		height: var(--pill-height);
	}
	.star {
		flex: none;
		width: calc(var(--unit) * 76);
		height: calc(var(--unit) * 76);
		aspect-ratio: 1;
		border-radius: var(--radius-pill);
		background: var(--ink-lift);
	}
	.star:disabled {
		opacity: 1;
	}
	.star :global(img) {
		transition: transform 0.5s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.star:hover:not(:disabled) :global(img) {
		transform: scale(0.9) rotate(6deg);
	}
	.me {
		font-family: var(--heading);
		font-weight: 600;
	}
	.pill button:focus-visible {
		outline-color: var(--sun);
		border-radius: var(--radius-pill);
	}
	.account {
		position: fixed;
		bottom: calc(var(--pill-safe) + var(--pill-height) + 2rem);
		width: 15rem;
		max-width: calc(100vw - 24px);
		box-sizing: border-box;
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
		z-index: var(--z-nav-menu);
	}
	.account p {
		margin: 0;
	}
	.name {
		font-weight: 600;
	}
	.role {
		color: var(--ink-2);
	}
	.legal {
		display: flex;
		gap: var(--space-4);
		justify-content: center;
		color: var(--ink-2);
	}
</style>
