<script lang="ts">
	// I-87, I-104: an intent's progress as one line, the same on the board card and the intent page.
	// `value` is progress() of the intent's counts, 0..1.
	let {
		value,
		label = 'Gates and todos reached',
		class: cls = ''
	}: { value: number; label?: string; class?: string } = $props();
	const pct = $derived(Math.round(Math.max(0, Math.min(1, value)) * 100));
</script>

<span
	class="progress radius-pill {cls}"
	role="progressbar"
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={pct}
	aria-label={label}
>
	<span style:width={`${pct}%`}></span>
</span>

<style>
	.progress {
		display: block;
		height: var(--progress-height, 3px);
		background: var(--progress-track, var(--pale));
		overflow: hidden;
	}
	.progress > span {
		display: block;
		height: 100%;
		background: var(--progress-fill, var(--leaf));
		transition: width 0.6s ease;
	}
</style>
