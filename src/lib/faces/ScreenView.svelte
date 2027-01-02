<script lang="ts">
	// A screen avenMAIA shows in the chat: its components one under the other, halves beside each
	// other where there is room. A component that is still a draft says so, and its maker may share it.
	import { pickWords, type Pick, type Screen } from '../../../api/shared';
	import Button from '../brand/Button.svelte';
	import { action } from '../data.svelte';
	import { approve, drafts, readDrafts } from './drafts.svelte';
	import FaceView from './FaceView.svelte';

	let {
		screen,
		onpick,
		ondrawn,
		busy
	}: {
		screen: Screen;
		onpick: (pick: Pick, words: string) => void;
		ondrawn: () => void;
		busy: boolean;
	} = $props();

	$effect(() => {
		if (!screen.cells.some((c) => c.draft)) return;
		void readDrafts().catch(() => {}); // without the list none is marked; the screen still shows
	});
	const sharing = action(approve);
	function pick(cell: number, item: string) {
		const words = pickWords(screen, { cell, item });
		if (words) onpick({ screen: screen.id, cell, item }, words);
	}
</script>

<section class="screen" aria-label={screen.title}>
	{#each screen.cells as cell, n (n)}
		<div class="cell radius-sm" class:half={cell.half}>
			<FaceView
				link={{ doc: cell.doc, at: cell.at }}
				data={cell.data}
				{busy}
				{ondrawn}
				onpick={(item) => pick(n, item)}
			/>
			{#if cell.draft && drafts.has(cell.doc, cell.draft)}
				<div class="draft text-xs">
					<span>New: {cell.title}. Only you see this component.</span>
					<Button small disabled={sharing.busy} onclick={() => sharing.run(cell.doc, cell.draft!)}>
						Share it
					</Button>
				</div>
			{/if}
		</div>
	{/each}
</section>
{#if sharing.error}
	<p class="error" role="alert">{sharing.error}</p>
{/if}

<style>
	.screen {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
		margin: var(--space-2) 0;
	}
	.cell {
		grid-column: span 2;
		overflow: hidden;
		border: 1px solid var(--sand-2);
		background: var(--paper);
	}
	.cell.half {
		grid-column: span 1;
	}
	.draft {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4) var(--space-3);
		color: var(--ink-2);
	}
	@media (max-width: 30rem) {
		.cell.half {
			grid-column: span 2;
		}
	}
</style>
