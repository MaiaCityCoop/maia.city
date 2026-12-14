<script lang="ts">
	// A new delivery tool, signed on the board like a release. It judges every check, so it is never
	// part of a release. Live binds the passkey to the digest of the review shown here.
	import { startAuthentication } from '@simplewebauthn/browser';
	import { ApiError, ENV_NAME } from './api';
	import { action, op, query } from './data.svelte';
	import { REPO } from './intents.svelte';
	import { checkCode, effect, refusal, type Policy } from './policy-card';

	const waiting = query(
		() => (ENV_NAME === 'live' ? op<Policy | null>('policy.pending') : Promise.resolve(null)),
		{ every: 60_000 }
	);
	let dialog = $state<HTMLDialogElement>();
	/** What the owner reads: a later request never changes it under the passkey. */
	let shown = $state.raw<Policy | null>(null);
	let note = $state('');
	/** What went wrong with this reading; opening again starts clean. */
	let problem = $state('');
	const UNKNOWN =
		'No answer came back. Close this: the board shows the change again if it is not signed.';

	function open() {
		note = '';
		problem = '';
		shown = waiting.value ?? null;
		if (!shown || !dialog) return;
		dialog.showModal();
		dialog.scrollTop = 0;
	}
	const signing = action(async (selected: Policy) => {
		const { id, digest } = selected;
		problem = '';
		let sent = false;
		try {
			const optionsJSON = await op<
				Parameters<typeof startAuthentication>[0]['optionsJSON'] & { digest: string }
			>('policy.challenge', { id, digest });
			if (optionsJSON.digest !== digest) throw new ApiError('', 400, 'stale_review');
			const response = await startAuthentication({ optionsJSON }).catch((e: unknown) => {
				const canceled = e instanceof Error && e.name === 'NotAllowedError';
				problem = `The passkey was ${canceled ? 'not confirmed' : 'not available'}. Nothing was signed.`;
				return null;
			});
			if (!response) return;
			sent = true;
			const result = await op<{ receipt: string }>('policy.sign', { id, response });
			shown = null;
			if (/^[a-f0-9]{64}$/.test(result?.receipt ?? ''))
				note = 'Signed. The new tool works from the next verification on.';
			else problem = UNKNOWN;
		} catch (e) {
			// Once sent, a lost answer is read back from Live, never signed a second time.
			shown = null;
			const refused = e instanceof ApiError ? refusal(e.code, e.status) : null;
			problem = refused ?? (sent ? UNKNOWN : 'Live did not answer. Nothing was signed.');
		}
	});
	function close() {
		dialog?.close();
		void waiting.reload();
	}
</script>

{#if waiting.error}
	<p role="alert" class="error">{waiting.error}</p>
{/if}
{#if waiting.value}
	<button type="button" class="review text-sm" disabled={signing.busy} onclick={open}>
		Review new delivery tool
	</button>
{/if}
<dialog
	class="radius-card"
	bind:this={dialog}
	aria-labelledby="policy-title"
	oncancel={(e) => {
		e.preventDefault();
		if (!signing.busy) close();
	}}
>
	<button type="button" class="close" disabled={signing.busy} onclick={close}>Close</button>
	<h2 id="policy-title">New delivery tool</h2>
	{#if shown}
		{@const selected = shown}
		{#if selected.about.intent}
			<p><strong>{selected.about.intent.name} · {selected.about.intent.title}</strong></p>
			{#if selected.about.intent.description}
				<p>{selected.about.intent.description}</p>
			{/if}
		{/if}
		<p class="meta">{effect(selected)}</p>
		{#if selected.about.tool}
			<p>
				<a
					href={`${REPO}/compare/${selected.about.tool}...${selected.runner}`}
					target="_blank"
					rel="noreferrer"
					>Review diff</a
				>
			</p>
		{/if}
		<button
			type="button"
			class="primary"
			disabled={signing.busy}
			onclick={() => signing.run(selected)}
		>
			{signing.busy ? 'Signing…' : 'Sign with passkey'}
		</button>
		<details>
			<summary class="text-sm">Technical details · {checkCode(selected.digest)}</summary>
			<dl class="text-sm">
				{#each Object.entries({
					'Review digest': selected.digest,
					'Set of checks': selected.policy,
					Base: selected.base,
					'Tool today': selected.about.tool ?? 'None',
					'New tool': selected.runner,
					Request: selected.id
				}) as [label, value]}
					<dt>{label}</dt>
					<dd><code>{value}</code></dd>
				{/each}
			</dl>
		</details>
	{:else if note}
		<p role="status">{note}</p>
	{/if}
	{#if problem}
		<p role="alert" class="error">{problem}</p>
	{/if}
</dialog>

<style>
	.review {
		width: 100%;
		margin-bottom: 0.4rem;
	}
	dialog {
		width: min(40rem, 92vw);
		max-height: 85dvh;
		background: var(--card);
		color: var(--ink);
		border: none;
		overflow-wrap: anywhere;
		overscroll-behavior: contain;
	}
	dialog::backdrop {
		background: color-mix(in srgb, var(--ink) 45%, transparent);
	}
	.close {
		float: right;
	}
	.meta {
		color: var(--muted);
	}
	details {
		margin-top: 1rem;
	}
	summary {
		color: var(--muted);
		cursor: pointer;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0 0 0.4rem;
	}
</style>
