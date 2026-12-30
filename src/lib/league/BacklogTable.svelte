<script lang="ts">
	// The backlog as a table: everything known about everybody, one row each.
	import { day } from '../format';
	import { host, kindOf, type Listed, nameOf, STAGES } from './backlog';
	import { CATEGORIES } from './league';

	let { list, onopen }: { list: Listed[]; onopen: (id: string) => void } = $props();
	/** So many rows at first, and more at each tap. */
	const STEP = 100;
	let most = $state(STEP);
	const HEAD = [
		'Startup',
		'Built by',
		'Kind',
		'Stage',
		'What it makes better',
		'Good for',
		'Country'
	];
</script>

<div class="sheet scroll">
	<table class="text-md">
		<thead>
			<tr>
				{#each [...HEAD, 'Website', 'From', 'When', 'Topics', 'Summary'] as h (h)}
					<th class="label" scope="col">{h}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each list.slice(0, most) as e (e.id)}
				<tr>
					<th scope="row">{e.startup ?? '–'}</th>
					<td>{e.founders ?? '–'}</td>
					<td>{kindOf(e)}</td>
					<td><span class="chip">{STAGES[e.stage]}</span></td>
					<td class="wide">{e.line ?? '–'}</td>
					<td class="wide">{e.categories.map((c) => CATEGORIES[c]).join(', ') || '–'}</td>
					<td>{e.country ?? '–'}</td>
					<td>
						{#if e.site}
							<a href={e.site} target="_blank" rel="noopener noreferrer external">{host(e.site)}</a>
						{:else}
							–
						{/if}
					</td>
					<td>{e.by ?? 'somebody'}{e.email ? `, ${e.email}` : ''}</td>
					<td>{day(e.created_at)}</td>
					<td class="wide">{e.topics.join(', ') || '–'}</td>
					<td>
						{#if e.told}
							<button
								type="button"
								class="read"
								aria-label={`Read the summary of ${nameOf(e)}`}
								onclick={() => onopen(e.id)}
							>
								Read
							</button>
						{:else}
							–
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
{#if list.length > most}
	<button type="button" class="read text-md" onclick={() => (most += STEP)}>
		Show more, {list.length - most} left
	</button>
{/if}

<style>
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	:is(th, td) {
		padding: var(--space-3);
		text-align: left;
		vertical-align: top;
		overflow-wrap: normal;
		white-space: nowrap;
	}
	tr {
		background: var(--hair);
	}
	.read {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	td.wide {
		min-width: 14rem;
		white-space: pre-line;
	}
</style>
