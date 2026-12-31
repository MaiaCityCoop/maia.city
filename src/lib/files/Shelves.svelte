<script lang="ts">
	// Everything we store at a glance: a card for each type, with its share of the space and its tags.
	import Card from '../brand/Card.svelte';
	import { bytes, count, plural } from '../format';
	import Icon from '../Icon.svelte';
	import { type Shelf, shelved } from './files';
	import { open } from './open.svelte';

	let { rows }: { rows: Shelf[] } = $props();
	const shelves = $derived(shelved(rows));
	const files = $derived(shelves.reduce((n, s) => n + s.files, 0));
	const size = $derived(shelves.reduce((n, s) => n + s.size, 0));
</script>

<p class="sum text-lg">{plural(files, 'file')}, {bytes(size)}</p>
<div class="shelves">
	{#each shelves as s (s.type)}
		<Card class="shelf">
			<button type="button" class="open ghost" onclick={() => open.go(s.type)}>
				<span class="icon radius-sm"><Icon name={s.icon} size={24} /></span>
				<strong class="text-xl">{s.name}</strong>
				<span class="much text-2xl">{count(s.files)}</span>
			</button>
			<div class="groove"><span style:width="{Math.max((s.size / size) * 100, 1)}%"></span></div>
			<p class="hint text-sm">
				{bytes(s.size)},
				{s.size / size < 0.01 ? 'under 1%' : `${Math.round((s.size / size) * 100)}%`} of the space
			</p>
			<ul class="list">
				{#each s.tags as t (t.tag)}
					<li>
						<button type="button" class="chip" onclick={() => open.go(s.type, t.tag)}>
							{t.tag} <span>{count(t.files)}</span>
						</button>
					</li>
				{/each}
			</ul>
		</Card>
	{/each}
</div>

<style>
	.sum {
		margin: 0 0 var(--space-5);
	}
	.shelves {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
		gap: var(--card-gap);
	}
	.open {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 3rem;
		aspect-ratio: 1;
		background: var(--sand);
	}
	strong,
	.much {
		font-family: var(--heading);
		font-weight: 600;
	}
	.much {
		margin-left: auto;
		padding-right: var(--space-2);
		font-variant-numeric: tabular-nums;
	}
	.groove {
		margin-top: var(--space-4);
		height: 6px;
		border-radius: var(--radius-pill);
		background: var(--sand);
	}
	.groove span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, var(--light), var(--warm));
	}
	.hint {
		margin: var(--space-2) 0 var(--space-4);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.chip {
		min-height: 2rem;
	}
	.chip:hover {
		background: var(--sand-2);
	}
	.chip span {
		color: var(--ink);
	}
</style>
