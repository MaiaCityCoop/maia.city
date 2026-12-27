<script lang="ts">
	import SignedIn from '#lib/SignedIn.svelte';
	import Munich from '../../../munich/ui/Munich.svelte';
</script>

<svelte:head>
	<title>Maia builds Munich</title>
</svelte:head>

<SignedIn>
	<Munich view="story" />
</SignedIn>
