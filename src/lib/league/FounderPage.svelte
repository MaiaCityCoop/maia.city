<script lang="ts">
	// One nominee's own page: the short, who they are, what they build and what it is good for.
	import { resolve } from '$app/paths';
	import Button from '../brand/Button.svelte';
	import { count } from '../format';
	import Film from './Film.svelte';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';
	import {
		CATEGORIES,
		type Founder,
		FOUNDERS,
		MONTH,
		PICTURES,
		PLATFORMS,
		ranked,
		shorts
	} from './league';
	import { OPEN } from './open';
	import Shorts from './Shorts.svelte';
	import Stage from './Stage.svelte';

	let { founder }: { founder: Founder } = $props();
	const entry = $derived(ranked(FOUNDERS).find((e) => e.founder.id === founder.id));
</script>

<Header />
<main>
	<Stage picture={founder.picture}>
		<div class="both">
			<div class="film">
				<Film
					{founder}
					href={OPEN ? `${resolve('/')}?v=timelines` : undefined}
					label={`Play ${founder.title}`}
				/>
			</div>
			<article class="glass">
				<p class="text-md">{OPEN ? `Place ${entry?.place} · ${MONTH}` : 'First nominee'}</p>
				<h1 class="text-2xl">{founder.names}</h1>
				<p class="text-lg"><strong>{founder.startup}</strong>, {founder.country}</p>
				<p class="line text-xl">{founder.line}</p>
				{#each founder.brief as part (part)}
					<p>{part}</p>
				{/each}
				<ul class="list good" aria-label="What it is good for">
					{#each founder.categories as c (c)}
						<li class="edged text-sm">{CATEGORIES[c]}</li>
					{/each}
				</ul>
				{#if OPEN}
					<dl>
						<div>
							<dt class="text-sm">All likes</dt>
							<dd class="text-2xl">{count(entry?.votes ?? 0)}</dd>
						</div>
						{#each PLATFORMS as platform, i (platform)}
							<div>
								<dt class="text-sm">{platform}</dt>
								<dd class="text-lg">{count(founder.likes[i])}</dd>
							</div>
						{/each}
					</dl>
				{/if}
				<p class="text-sm">
					{OPEN ? 'Sample numbers. ' : ''}Nominated by Maia; they did not apply themselves.
					{OPEN ? 'The short plays for the team in Timelines until it is out.' : ''}
				</p>
				<Button href={`${resolve('league/')}#board`}
					>{OPEN ? 'Back to the leaderboard' : 'Back to the nominees'}</Button
				>
			</article>
		</div>
	</Stage>
	<Stage picture={founder.picture === PICTURES.city ? PICTURES.hall : PICTURES.city}>
		<Shorts title="More founders to meet" of={shorts(FOUNDERS, founder.id)} />
	</Stage>
</main>
<Footer sources={founder.sources} />

<style>
	.both {
		display: grid;
		grid-template-columns: minmax(0, 22rem) minmax(0, 36rem);
		justify-content: center;
		align-items: center;
		gap: var(--space-6);
	}
	article {
		padding: clamp(var(--space-5), 3vw, 2.25rem);
	}
	h1,
	p {
		margin: 0 0 var(--space-3);
	}
	.line {
		font-family: var(--heading);
		font-weight: 600;
	}
	.good {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin: var(--space-4) 0;
	}
	.good li {
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-pill);
		font-weight: 600;
		--edge: var(--paper);
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3) var(--space-5);
		margin: 0 0 var(--space-4);
	}
	dd {
		margin: 0;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	@media (max-width: 800px) {
		.both {
			grid-template-columns: minmax(0, 36rem);
		}
		.film {
			width: min(18rem, 100%);
			margin: 0 auto;
		}
	}
</style>
