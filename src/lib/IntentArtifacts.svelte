<script lang="ts">
	// The aside of an intent page: its artifacts, and the intents that name it.
	import ArtifactChip from './ArtifactChip.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import type { IntentDetail } from './intents.svelte';

	let { intent, onIntent }: { intent: IntentDetail; onIntent: (name: string) => void } = $props();
</script>

<AsideSection heading="Artifacts">
	<ul class="artifacts list">
		{#each intent.artifacts as r (r.id)}
			<li>
				<ArtifactChip artifact={r} />
				{#if r.note}
					<p class="note text-aside">{r.note}</p>
				{/if}
			</li>
		{:else}
			<li class="empty flush">No artifacts yet.</li>
		{/each}
	</ul>
	<!-- I-88: the other side of a reference: intents that name this one. -->
	{#if intent.referenced_by?.length}
		<h4 class="eyebrow refby">Referenced by</h4>
		<ul class="artifacts list">
			{#each intent.referenced_by as other (other.id)}
				<li>
					<button type="button" class="gate" onclick={() => onIntent(other.name)}>
						{other.name}
						{other.title}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</AsideSection>

<style>
	.refby {
		margin: 0.9rem 0 0.4rem;
	}
	.artifacts p {
		margin: 0;
	}
	.gate {
		all: unset;
		cursor: pointer;
		color: var(--ink);
	}
	.gate:hover {
		text-decoration: underline;
	}
	.artifacts li {
		display: grid;
		gap: 0.2rem;
		padding: 0.3rem 0;
	}
	.artifacts li:last-child {
		border-bottom: none;
	}
	.artifacts .note {
		color: var(--muted);
		margin-top: 0.2rem;
	}
</style>
