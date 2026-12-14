<script lang="ts">
	// I-459: which agent has an intent, in one line, from the facts live pushes.
	import { taskText, type TaskFacts } from '../../api/shared';

	let { task, now }: { task: TaskFacts; now: number } = $props();

	const text = $derived(taskText(task, now));
</script>

{#if text}
	<span class="task text-compact" data-task={task.kind}>{text}</span>
{/if}

<style>
	.task {
		color: var(--amber-ink);
	}
</style>
