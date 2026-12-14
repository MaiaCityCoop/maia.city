<script lang="ts">
	// I-448: one badge for the board's facts: an icon, a short word or both. The label says the fact
	// in full, as tooltip and accessible name. With href or onclick it is a link or a button whose
	// tap target is at least 32px, larger than the badge looks.
	import Icon, { type IconName } from './Icon.svelte';
	import type { Tone } from './stages';

	let {
		label,
		text = '',
		icon,
		tone = 'quiet',
		href,
		onclick
	}: {
		label: string;
		text?: string;
		icon?: IconName;
		tone?: Tone;
		href?: string;
		onclick?: () => void;
	} = $props();
</script>

{#snippet face()}
	{#if icon}
		<Icon name={icon} size={11} />
	{/if}
	{text}
{/snippet}

{#if href}
	<a
		class="badge fact tap"
		data-tone={tone}
		{href}
		target="_blank"
		rel="noreferrer"
		title={label}
		aria-label={label}
		>{@render face()}</a
	>
{:else if onclick}
	<button
		type="button"
		class="badge fact tap"
		data-tone={tone}
		{onclick}
		title={label}
		aria-label={label}
	>
		{@render face()}
	</button>
{:else}
	<span class="badge fact" data-tone={tone} role="img" title={label} aria-label={label}
		>{@render face()}</span
	>
{/if}

<style>
	.fact {
		--tone: var(--muted);
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		min-height: 1.15rem;
		box-sizing: border-box;
		/* Words that do not fit the column wrap inside the badge. */
		max-width: 100%;
		white-space: normal;
		padding: 0 0.4rem;
		/* A bare button inherits its text size; this one keeps the badge's. */
		font-size: var(--text-2xs);
		font-weight: 500;
		letter-spacing: var(--tracking-compact);
		color: var(--tone);
		border-color: color-mix(in srgb, var(--tone) 35%, transparent);
		background: color-mix(in srgb, var(--tone) 8%, transparent);
	}
	.fact[data-tone='good'] {
		--tone: var(--green);
	}
	.fact[data-tone='busy'] {
		--tone: var(--amber-dark);
	}
	.fact[data-tone='bad'] {
		--tone: var(--red);
	}
	.tap {
		position: relative;
		z-index: var(--z-raised);
		justify-content: center;
		min-width: 2rem;
		text-decoration: none;
	}
	/* The area that takes the tap: 32px high around the smaller badge. */
	.tap::after {
		content: '';
		position: absolute;
		inset: 50% 0 auto;
		height: 2rem;
		transform: translateY(-50%);
	}
	.tap:hover {
		border-color: currentColor;
	}
	.tap:focus-visible {
		outline: 2px solid var(--amber);
		outline-offset: 1px;
	}
</style>
