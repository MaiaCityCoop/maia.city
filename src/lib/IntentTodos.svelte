<script lang="ts">
	import Icon from './Icon.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import type { Todo } from './intents.svelte';

	let { todos, done }: { todos: Todo[]; done: number } = $props();
</script>

<AsideSection heading="Todos">
	<div class="record-head">
		<span class="numeral">{done}<small class="text-md">/{todos.length}</small></span>
	</div>
	<ul class="todos list text-copy">
		{#each todos as t (t.id)}
			<li class:done={t.done}>
				<span class="box radius-circle">
					{#if t.done}
						<Icon name="check" size={13} />
					{/if}
				</span>
				<span>
					{t.title}
					{#if t.dropped}
						<span class="dropped text-sm">Dropped: {t.dropped}</span>
					{/if}
				</span>
			</li>
		{:else}
			<li class="empty flush">No todos yet.</li>
		{/each}
	</ul>
</AsideSection>

<style>
	.numeral {
		font-family: var(--serif);
		font-size: var(--text-numeral);
		line-height: 1;
		color: var(--green);
	}
	.numeral small {
		color: var(--muted);
	}
	.todos li {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
		padding: 0.25rem 0;
		color: var(--ink);
	}
	.box {
		flex: none;
		width: 1.1rem;
		height: 1.1rem;
		margin-top: 0.1rem;
		border: 1.5px solid var(--line);
		display: grid;
		place-items: center;
	}
	.todos li.done {
		color: var(--muted);
		text-decoration: line-through;
	}
	/* inline-block: the done line-through does not cross the reason. */
	.todos .dropped {
		display: inline-block;
	}
	.todos li.done .box {
		background: var(--green);
		border-color: var(--green);
		color: var(--white);
	}
</style>
