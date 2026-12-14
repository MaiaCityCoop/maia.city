<script lang="ts">
	// I-459: the one field in which a person answers an agent's question in their own words. G-5 names
	// this file (Samuel, 2026-12-14: answer agents' questions on the board).
	let { busy, onAnswer }: { busy: boolean; onAnswer: (words: string) => void } = $props();
	let words = $state('');
</script>

<form
	onsubmit={(e) => {
		e.preventDefault();
		if (words.trim()) onAnswer(words.trim());
	}}
>
	<input
		bind:value={words}
		aria-label="Your own answer"
		placeholder="Your own answer"
		maxlength={280}
		autocomplete="off"
	/>
	<button type="submit" disabled={busy || !words.trim()}>Answer</button>
</form>

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	input {
		flex: 1 1 8rem;
		min-width: 0;
	}
	button {
		flex: 1 0 auto;
		min-height: 2.75rem;
	}
</style>
