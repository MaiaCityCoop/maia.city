<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon, { type IconName } from './Icon.svelte';
	import { R, ROW, tilePath, social } from './landing-socials';
	let {
		onSignIn,
		snap,
		socialEl = $bindable()
	}: { onSignIn: () => void; snap: { x: number; y: number }; socialEl?: HTMLElement } = $props();
	type Social = { name: string; icon: IconName; href: string | null };
	/** @MaiaCityCoop everywhere; an entry without a URL is not shown. */
	const socials: Social[] = [
		{ name: 'YouTube', icon: 'youtube', href: 'https://www.youtube.com/@MaiaCityCoop' },
		{ name: 'TikTok', icon: 'tiktok', href: 'https://www.tiktok.com/@MaiaCityCoop' },
		{ name: 'Instagram', icon: 'instagram', href: 'https://www.instagram.com/maiacitycoop/' },
		{ name: 'X', icon: 'x', href: 'https://x.com/MaiaCityCoop' },
		{ name: 'LinkedIn', icon: 'linkedin', href: 'https://www.linkedin.com/company/maiacitycoop/' }
	];
	const shown = socials.filter((s): s is Social & { href: string } => s.href !== null);
</script>

<div class="corner">
	<p class="brand">
		<span class="name text-md">Maia City</span
		><span class="tag text-2xs tracking-label"> Capital of Abundance </span>
	</p>
	<nav class="legal text-xs tracking-button" aria-label="Account and legal">
		<a href={resolve('site-notice/')}>Site notice</a>
		<a href={resolve('privacy-policy/')}>Privacy</a>
		<button type="button" class="pill tracking-button" onclick={onSignIn}>Sign in</button>
	</nav>
</div>
{#if shown.length}
	<nav
		class="socials"
		aria-label="Social media"
		bind:this={socialEl}
		style="width: {social.width}px; height: {social.height}px; transform: translate({snap.x}px, {snap.y}px)"
	>
		{#each shown as s, i (s.name)}
			<a
				href={s.href}
				aria-label="Maia City on {s.name}"
				target="_blank"
				rel="noopener"
				style="left: {social.left(i)}px; top: {social.top(i)}px; width: {2 * R}px; height: {ROW}px"
			>
				<svg class="social-shape" viewBox="{-R} {-ROW / 2} {2 * R} {ROW}" aria-hidden="true">
					<path d={tilePath} />
				</svg>
				<span class="social-icon"><Icon name={s.icon} size={22} /></span>
			</a>
		{/each}
	</nav>
{/if}

<style>
	.corner {
		position: absolute;
		left: 0;
		bottom: 2px;
		display: flex;
		flex-direction: column;
		gap: 7px;
	}
	.brand {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 5px;
		font-family: var(--display);
		line-height: 1;
	}
	.name {
		font-weight: 600;
	}
	.tag {
		font-weight: 300;
		text-transform: uppercase;
		color: var(--gold);
	}

	.legal {
		display: flex;
		align-items: center;
		gap: 18px;
		font-family: var(--mono);
		text-transform: uppercase;
	}
	.legal a,
	.legal button {
		padding: 0;
		border: 0;
		background: none;
		color: color-mix(in srgb, var(--cream) 55%, transparent);
		font: inherit;
		text-transform: inherit;
		text-decoration: none;
	}
	.legal a:hover,
	.legal button:hover {
		color: var(--cream);
	}
	.legal .pill {
		height: 26px;
		padding: 0 12px;
		border: 1.5px solid color-mix(in srgb, var(--cream) 35%, transparent);
		color: var(--cream);
	}
	.legal .pill:hover {
		border-color: var(--cream);
	}
	.socials {
		position: absolute;
		right: 0;
		top: 50%;
		margin-top: -14px;
	}
	.socials a {
		position: absolute;
		display: grid;
		place-items: center;
		color: var(--cream);
		transition: color 0.2s;
	}
	.social-shape {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.social-shape path {
		fill: transparent;
		stroke: color-mix(in srgb, var(--cream) 35%, transparent);
		stroke-width: 1.5;
		transition:
			fill 0.2s,
			stroke 0.2s;
	}
	.socials a:hover,
	.socials a:focus-visible {
		color: var(--ground);
		outline: none;
	}
	.socials a:hover .social-shape path,
	.socials a:focus-visible .social-shape path {
		fill: var(--gold);
		stroke: var(--gold);
	}
	.social-icon {
		position: relative;
		display: flex;
		width: 22px;
		height: 22px;
	}

	@media (max-width: 1000px) {
		.socials {
			position: relative;
			top: auto;
			right: auto;
			margin-top: 0;
		}
		.corner {
			position: static;
			order: 3;
			align-items: center;
			text-align: center;
		}
		.brand {
			align-items: center;
		}
	}
</style>
