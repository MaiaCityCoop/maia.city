<script lang="ts">
	// The home of a signed-in person who is not an admin: there is nothing to do here yet.
	import Logo from './Logo.svelte';

	let { name }: { name: string } = $props();
</script>

<section>
	<Logo size="3.4rem" />
	<h2 class="text-2xl">Welcome, {name}</h2>
	<p>You have your key to Maia City. We are still building, and open one door at a time.</p>
</section>

<style>
	section {
		display: grid;
		justify-items: center;
		gap: var(--space-4);
		max-width: 30rem;
		margin: var(--space-6) auto;
		text-align: center;
	}
	h2,
	p {
		margin: 0;
	}
</style>
