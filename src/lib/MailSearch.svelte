<script lang="ts">
	// The inbox's one input (the no-inputs rule allows this file by name): a search over the addresses and
	// the subject, run on the server by mail.list. It waits for a pause in typing before it asks.
	let { onSearch }: { onSearch: (q: string) => void } = $props();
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
	aria-label="Search mail by address or subject"
	placeholder="Search address or subject"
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
