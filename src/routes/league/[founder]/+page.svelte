<script lang="ts">
	import FounderPage from '#lib/league/FounderPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.founder.short} · Solarpunk League</title></svelte:head>

<FounderPage founder={data.founder} />
