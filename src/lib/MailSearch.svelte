<script lang="ts">
	// The inbox's one input (the no-inputs rule allows this file by name): a search over the addresses and
	// the subject, run on the server by mail.list; the league's list is searched with it too. It waits for a pause in typing before it asks.
	let {
		onSearch,
		value = '',
		label = 'Search mail by address or subject',
		hint = 'Search address or subject'
	}: { onSearch: (q: string) => void; value?: string; label?: string; hint?: string } = $props();
	let timer: ReturnType<typeof setTimeout> | undefined;

	function typed(e: Event) {
		const q = (e.currentTarget as HTMLInputElement).value;
		clearTimeout(timer);
		timer = setTimeout(() => onSearch(q.trim()), 250);
	}
	$effect(() => () => clearTimeout(timer));
</script>

<input
	type="search"
	{value}
	aria-label={label}
	placeholder={hint}
	autocomplete="off"
	spellcheck="false"
	oninput={typed}
/>

<style>
	input {
		width: 100%;
		box-sizing: border-box;
		min-width: 0;
	}
</style>
