<script lang="ts">
	import AsideSection from './shell/AsideSection.svelte';
	// Who made an artifact, in order: each account it came from and the identity behind it,
	// which opens on the Identities page.
	import { PLATFORM_LABEL, type Platform } from '../../api/shared';

	export type Author = {
		account_id: string;
		platform: Platform;
		handle: string;
		identity_id: string;
		name: string;
	};

	let { authors, onIdentity }: { authors: Author[]; onIdentity: (id: string) => void } = $props();
</script>

{#if authors.length}
	<AsideSection heading={authors.length === 1 ? 'Author' : 'Authors'}>
		<ul>
			{#each authors as a (a.account_id)}
				<li>
					<button type="button" class="ref" onclick={() => onIdentity(a.identity_id)}>
						<span class="tag">{PLATFORM_LABEL[a.platform] ?? a.platform}</span>{a.name}
						<span class="in">{a.handle}</span>
					</button>
				</li>
			{/each}
		</ul>
	</AsideSection>
{/if}
