<script lang="ts">
	// Everything that was nominated, newest first, with all answers and who sent it. Admins only.
	import Card from '../brand/Card.svelte';
	import { op, query } from '../data.svelte';
	import { stamp } from '../format';
	import { CATEGORIES, type Category } from './league';

	type Nomination = {
		id: string;
		startup: string;
		country: string;
		line: string;
		categories: Category[];
		founders: string | null;
		site: string | null;
		created_at: string;
		by: string | null;
		email: string | null;
	};
	const list = query(
		() => op<{ nominations: Nomination[] }>('league.nominations', { limit: 500 }),
		{ every: 60_000 }
	);
	const all = $derived(list.value?.nominations);
</script>

{#if list.error}
	<p class="error" role="alert">{list.error}</p>
{/if}
{#if all?.length}
	<p class="hint">{all.length} so far, newest first.</p>
	<ul class="list">
		{#each all as n (n.id)}
			<li>
				<Card>
					<h2 class="text-xl">{n.startup}</h2>
					<p class="text-lg">{n.line}</p>
					<p class="good">
						{#each n.categories as c (c)}
							<span class="chip">{CATEGORIES[c]}</span>
						{/each}
					</p>
					<dl>
						<div>
							<dt class="label">Country</dt>
							<dd>{n.country}</dd>
						</div>
						<div>
							<dt class="label">Built by</dt>
							<dd>{n.founders ?? 'not known'}</dd>
						</div>
						<div>
							<dt class="label">Website</dt>
							<dd>
								{#if n.site}
									<a href={n.site} target="_blank" rel="noopener noreferrer external">{n.site}</a>
								{:else}
									not known
								{/if}
							</dd>
						</div>
						<div>
							<dt class="label">Sent by</dt>
							<dd>{n.by ?? 'somebody'}{n.email ? `, ${n.email}` : ''}</dd>
						</div>
						<div>
							<dt class="label">When</dt>
							<dd>{stamp(n.created_at)} UTC</dd>
						</div>
					</dl>
				</Card>
			</li>
		{/each}
	</ul>
{:else if all}
	<p class="empty">Nothing has been nominated yet.</p>
{:else if !list.error}
	<p class="empty" role="status">Loading…</p>
{/if}

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(24rem, 100%), 1fr));
		gap: var(--card-gap);
		margin: var(--space-5) 0;
	}
	h2,
	p,
	dl,
	dd {
		margin: 0 0 var(--space-3);
	}
	.good {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-5);
	}
</style>
