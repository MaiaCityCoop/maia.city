<script lang="ts">
	// /profile/ is the profile page's own address. The page is drawn in the one app shell on
	// /, where the nav pill lives, so this address opens it there.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	onMount(() => goto(`${resolve('/')}?v=profile`, { replaceState: true }));
</script>

<p role="status">Opening your profile…</p>
