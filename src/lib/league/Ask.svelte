<script lang="ts">
	// One question on the screen, one large field, and on.
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Button from '../brand/Button.svelte';

	type Props = {
		label: string;
		hint?: string;
		value: string;
		long?: boolean;
		go?: string;
		busy?: boolean;
		error?: string | null;
		field: Pick<
			HTMLInputAttributes,
			'type' | 'placeholder' | 'maxlength' | 'autocomplete' | 'inputmode'
		>;
		onnext: () => void;
		onskip?: () => void;
		onback?: () => void;
	};
	let {
		label,
		hint,
		value = $bindable(),
		long = false,
		go = 'Next',
		busy = false,
		error,
		field,
		onnext,
		onskip,
		onback
	}: Props = $props();

	const focus = (node: HTMLElement) => node.focus({ preventScroll: true });
	/** Enter goes on, in the field for a sentence too. */
	function enter(e: KeyboardEvent) {
		if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
		e.preventDefault();
		if (!busy) onnext();
	}
</script>

<form
	onsubmit={(e) => {
		e.preventDefault();
		onnext();
	}}
>
	<h1 class="text-2xl"><label for="answer">{label}</label></h1>
	{#if hint}
		<p class="text-lg">{hint}</p>
	{/if}
	{#if long}
		<textarea
			id="answer"
			class="text-xl"
			rows="2"
			placeholder={field.placeholder}
			maxlength={field.maxlength}
			bind:value
			onkeydown={enter}
			{@attach focus}
		></textarea>
	{:else}
		<input id="answer" class="text-xl" {...field} bind:value {@attach focus} />
	{/if}
	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}
	<div class="ways">
		<Button type="submit" disabled={busy}>{go}</Button>
		{#if onskip}
			<Button onclick={onskip} disabled={busy}>I don’t know</Button>
		{/if}
		{#if onback}
			<Button onclick={onback} disabled={busy}>Back</Button>
		{/if}
	</div>
</form>

<style>
	form {
		display: grid;
		gap: var(--space-4);
	}
	h1,
	p {
		margin: 0;
	}
	:is(input, textarea) {
		width: 100%;
		padding: var(--space-4) var(--space-5);
		resize: none;
		background: color-mix(in srgb, var(--paper) 80%, transparent);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
	}
</style>
