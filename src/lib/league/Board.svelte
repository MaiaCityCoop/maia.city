<script lang="ts">
	// The leaderboard of the month: each row leads to a founder's own page.
	import { resolve } from '$app/paths';
	import { count } from '../format';
	import { FOUNDERS, MONTH, ranked } from './league';
	import { OPEN } from './open';

	const board = ranked(FOUNDERS);
</script>

<div class="board glass">
	{#if OPEN}
		<h2 class="text-2xl">Founder of the Month</h2>
		<p class="text-md">{MONTH}. A like on any platform is a vote. Sample numbers for now.</p>
	{:else}
		<h2 class="text-2xl">First nominees</h2>
		<p class="text-md">Picked by Maia. Voting opens soon.</p>
	{/if}
	<ol class="list">
		{#each board as { founder, place, votes, share } (founder.id)}
			<li>
				{#if OPEN}
					<span class="place text-xl">{place}</span>
				{/if}
				<a
					class="entry edged"
					class:won={OPEN && place === 1}
					href={resolve(`league/${founder.id}/`)}
				>
					<img class="radius-xs" src={founder.cover} alt="" loading="lazy" />
					<span class="who">
						<strong class="text-lg">{founder.short}</strong>
						<span class="text-sm">{founder.startup}, {founder.country}</span>
					</span>
					{#if OPEN}
						<span class="votes text-lg">{count(votes)}</span>
					{/if}
					<span class="about text-sm">
						<span>{founder.what}</span>
						{#if OPEN}
							<span class="groove"><span style:width="{share * 100}%"></span></span>
						{/if}
					</span>
				</a>
			</li>
		{/each}
	</ol>
</div>

<style>
	.board {
		width: min(44rem, 100%);
		box-sizing: border-box;
		margin: 0 auto;
		padding: var(--space-6) clamp(var(--space-4), 4vw, var(--space-6));
	}
	h2,
	p {
		margin: 0;
		text-align: center;
	}
	ol {
		display: grid;
		gap: var(--space-4);
		margin-top: var(--space-5);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}
	.place {
		flex: none;
		width: 1.5rem;
		text-align: center;
		font-family: var(--heading);
		font-weight: 700;
	}
	.entry {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template: 'cover who votes' 'cover about about' / auto 1fr auto;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-3) var(--space-4) var(--space-3) var(--space-3);
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--paper) 25%, transparent);
		text-decoration: none;
		--edge: var(--paper);
	}
	.entry:hover {
		background: color-mix(in srgb, var(--paper) 65%, transparent);
	}
	.won {
		box-shadow:
			0 0 0 1.5px var(--paper),
			0 0 14px var(--warm);
		background: color-mix(in srgb, var(--warm) 80%, transparent);
	}
	.won:hover {
		background: color-mix(in srgb, var(--warm) 95%, transparent);
	}
	img {
		grid-area: cover;
		align-self: start;
		width: 4rem;
		aspect-ratio: 3 / 4;
		object-fit: cover;
	}
	.who,
	.about {
		min-width: 0;
		display: grid;
		gap: var(--space-1);
	}
	.about {
		grid-area: about;
	}
	.groove {
		margin-top: var(--space-1);
		height: 5px;
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--ink) 16%, transparent);
	}
	.groove span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--light-ink);
	}
	.won .groove span {
		background: var(--paper);
	}
	.votes {
		grid-area: votes;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	/* On a phone the words get the whole width, below the picture. */
	@media (max-width: 40rem) {
		li {
			gap: var(--space-2);
		}
		.entry {
			grid-template: 'cover who votes' 'about about about' / auto 1fr auto;
			column-gap: var(--space-3);
		}
		img {
			width: 3rem;
		}
	}
</style>
