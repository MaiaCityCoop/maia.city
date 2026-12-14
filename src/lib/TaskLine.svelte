<script lang="ts">
	// I-459: which agent has an intent, in one line, from the facts live pushes.
	import { localTime } from './format';
	import { silentSince, taskText, type TaskFacts } from '../../api/shared';

	let { task, now }: { task: TaskFacts; now: number } = $props();

	const text = $derived(taskText(task, now, localTime));
</script>

{#if text}
	<span
		class="task text-compact"
		title={task.asked_by ? `Asked by ${task.asked_by}` : undefined}
		data-task={task.kind}
		class:silent={silentSince(task, now)}
		>{text}</span
	>
{/if}

<style>
	.task {
		color: var(--amber-ink);
	}
	.silent {
		color: var(--red);
	}
</style>
