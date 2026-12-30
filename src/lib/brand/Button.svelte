<script lang="ts">
	// The one button: a filled pill with its line of light. With `href` it is a link that looks the
	// same. A submit button is the form's main action, so it is primary unless told otherwise.
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Look = {
		variant?: 'primary' | 'quiet' | 'danger';
		small?: boolean;
		children: Snippet;
	};
	type Props = Look &
		(
			| ({ href: string } & HTMLAnchorAttributes)
			| ({ href?: undefined } & Omit<HTMLButtonAttributes, 'children'>)
		);
	let { variant, small = false, children, ...rest }: Props = $props();
	const look = $derived(
		variant ?? ('type' in rest && rest.type === 'submit' ? 'primary' : 'quiet')
	);
</script>

{#if rest.href !== undefined}
	<a {...rest} href={rest.href} class={['btn', look, { small }]}>{@render children()}</a>
{:else}
	<button type="button" {...rest} class={['btn', look, { small }]}>
		{@render children()}
	</button>
{/if}
