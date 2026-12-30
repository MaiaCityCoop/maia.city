<script lang="ts">
	// Signing in, on glass before the league's garden.
	import Auth from '../Auth.svelte';
	import LegalLinks from '../LegalLinks.svelte';
	import Header from './Header.svelte';
	import { PICTURES } from './league';
	import Stage from './Stage.svelte';

	let { onSignedIn }: { onSignedIn: () => Promise<void> } = $props();
</script>

<Header />
<Stage face picture={PICTURES.garden}
	><div class="glass"><Auth {onSignedIn} /></div></Stage
>
<LegalLinks />

<style>
	.glass {
		width: min(30rem, 100%);
		box-sizing: border-box;
		padding: clamp(var(--space-5), 4vw, 2.5rem);
	}
</style>
