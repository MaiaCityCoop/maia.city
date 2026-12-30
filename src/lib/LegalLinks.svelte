<script lang="ts">
	// The two links the law wants on every page a visitor sees.
	import { resolve } from '$app/paths';
</script>

<nav class="text-sm" aria-label="Legal">
	<a href={resolve('site-notice/')}>Site notice</a>
	<a href={resolve('privacy-policy/')}>Privacy</a>
</nav>

<style>
	nav {
		display: flex;
		justify-content: center;
		gap: var(--space-5);
		padding: var(--space-4) var(--space-5) calc(var(--space-4) + var(--under, 0px));
	}
</style>
