<script lang="ts">
	// The one card: a soft paper surface with its line of light. `as` names
	// the element (a section, a list item, a button that is a whole card).
	import type { Snippet } from 'svelte';
	import type { ClassValue, HTMLButtonAttributes } from 'svelte/elements';

	let {
		as = 'section',
		class: cls,
		children,
		...rest
	}: {
		as?: 'section' | 'div' | 'li' | 'header' | 'main' | 'button';
		class?: ClassValue;
		children: Snippet;
	} & Omit<HTMLButtonAttributes, 'class' | 'children'> = $props();
</script>

<svelte:element
	this={as}
	type={as === 'button' ? 'button' : undefined}
	{...rest}
	class={['card', cls]}
>
	{@render children()}
</svelte:element>
