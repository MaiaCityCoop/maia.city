<script lang="ts">
	import SignedIn from '#lib/SignedIn.svelte';
	import Munich from '../../../munich/ui/Munich.svelte';
</script>

<svelte:head>
	<title>Munich in 3D</title>
</svelte:head>

<SignedIn>
	<Munich view="explore" />
</SignedIn>
