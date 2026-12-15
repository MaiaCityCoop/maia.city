<script lang="ts">
	import { op } from './data.svelte';
	import { chatError } from './maia-errors';
	import Icon from './Icon.svelte';
	// Talk to avenMAIA (I-30). The one deliberate text input in the app (G-5 allows exactly this
	// file): everything she does goes through maia.chat, as you, marked as agent avenMAIA.
	// Her work streams (I-33): steps as they start and end, text as she writes it, unverified
	// until its receipt checks out; the plain op is the fallback when the stream cannot open.
	import { ApiError, opStream } from './api.ts';
	import { changeLine } from './maia-calls.ts';
	import ChatSteps from './ChatSteps.svelte';
	import { streamText, tidy } from './maia-stream.ts';
	import VoiceInput from './VoiceInput.svelte';
	import ChatImages from './ChatImages.svelte';
	import ChatThinking from './ChatThinking.svelte';
	import Logo from './Logo.svelte';
	import { sendsOnEnter } from './chat-keys';
	import { addImages, MAX_IMAGES, type Attached } from './maia-images';

	/** ok is undefined while the step runs. */
	type Step = { tool: string; input: string; ok?: boolean; changed?: string[] };
	/** One message of the conversation kept on live (I-35), with her tool steps in summary. */
	type Msg = { role: 'user' | 'assistant'; content: string; steps?: Step[]; images?: Attached[] };
	type Reply = { reply: string; steps: Step[]; receipts: string[] };
	type History = { messages: Msg[] };

	let { onClose }: { onClose: () => void } = $props();
	let messages = $state<Msg[]>([]);
	/** The conversation is loaded from live when the chat opens (I-35). */
	let loading = $state(true);
	$effect(() => {
		op<History>('maia.history')
			.then((h) => (messages = h.messages))
			// no history yet (or not readable): the chat starts empty
			.catch(() => {})
			.finally(() => (loading = false));
	});
	let draft = $state('');
	/** I-232: images stored for the message being written, sent with it by hash. */
	let attached = $state<Attached[]>([]);
	let picker: HTMLInputElement | undefined = $state();
	let field: HTMLTextAreaElement | undefined = $state();
	/** I-283: the composer is one row until there is something in it. */
	const open = $derived(draft !== '' || attached.length > 0);
	/** The field grows with its lines; its max-height caps it, then it scrolls. */
	$effect(() => {
		void draft;
		if (!field) return;
		field.style.height = 'auto';
		field.style.height = `${field.scrollHeight}px`;
	});
	const full = $derived(attached.length >= MAX_IMAGES);
	const attach = async (files: Iterable<File>) =>
		({ images: attached, error } = await addImages(attached, files));
	let busy = $state(false);
	let error = $state<string | null>(null);
	/** The answer being written: its text per model round, and which rounds are verified. */
	let rounds = $state<{ text: string; verified: boolean }[]>([]);
	let liveSteps = $state<Step[]>([]);
	const liveText = $derived(streamText(rounds));
	const unverified = $derived(rounds.some((r) => r.text && !r.verified));
	let log: HTMLElement | undefined = $state();
	/** I-235: one rule keeps the newest message in view. An effect runs after the DOM is updated, so
	 *  it scrolls to the real bottom, whatever grew the log: history, a message, a step, the stream. */
	$effect(() => {
		void [messages.length, liveText, liveSteps.length, busy, error, loading];
		log?.scrollTo({ top: log.scrollHeight });
	});

	/** Applies one streamed event to the answer being written. */
	function onEvent(event: string, d: Record<string, unknown>) {
		const round = Number(d.round ?? 0);
		const r = (rounds[round] ??= { text: '', verified: false });
		if (event === 'text-delta') r.text += String(d.text ?? '');
		if (event === 'verified') r.verified = true;
		if (event === 'withdrawn') r.text = '';
		if (event === 'step-started')
			liveSteps = [...liveSteps, { tool: String(d.tool), input: String(d.input ?? '') }];
		if (event === 'step-done') {
			const i = liveSteps.findLastIndex((s) => s.tool === d.tool && s.ok === undefined);
			if (i >= 0) liveSteps[i] = { ...liveSteps[i], ok: d.ok === true };
		}
	}

	/** Streams the answer; falls back to the plain op only if the stream never opened. */
	async function ask(text: string, sent: Attached[]): Promise<Reply> {
		const images = sent.map((i) => i.hash);
		const input = images.length ? { message: text, images } : { message: text };
		try {
			return await opStream<Reply>('maia.chat', input, onEvent);
		} catch (e) {
			if (!(e instanceof ApiError) || e.code !== 'stream_unavailable') throw e;
			return op<Reply>('maia.chat', input);
		}
	}

	async function send() {
		const text = draft.trim();
		if (!text || busy) return;
		const images = attached;
		messages = [...messages, { role: 'user', content: text, images }];
		draft = '';
		attached = [];
		busy = true;
		error = null;
		rounds = [];
		liveSteps = [];
		try {
			const r = await ask(text, images);
			messages = [...messages, { role: 'assistant', content: r.reply, steps: r.steps }];
		} catch (e) {
			const said = chatError(e instanceof ApiError ? e.code.split(':')[0] : '');
			error = said.text;
			// I-121: the message goes back into the field, ready to send again.
			if (said.keep) {
				messages = messages.slice(0, -1);
				draft = text;
				attached = images;
			}
		} finally {
			busy = false;
			rounds = [];
			liveSteps = [];
		}
	}

	function onKey(e: KeyboardEvent) {
		if (sendsOnEnter(e, matchMedia('(pointer: coarse)').matches)) {
			e.preventDefault();
			send();
		}
		if (e.key === 'Escape') onClose();
	}
</script>

<!-- A click on the backdrop closes the chat; out of the tab order, as Escape and the close tab are the keyboard's. -->
<button type="button" class="backdrop" aria-label="Close" tabindex="-1" onclick={onClose}></button>
<div class="chat card" role="dialog" aria-label="avenMAIA" aria-modal="true" tabindex="-1">
	<div class="log" bind:this={log}>
		{#if loading}
			<p class="hint">Loading your conversation with avenMAIA.</p>
		{:else if messages.length === 0}
			<p class="hint">Tell avenMAIA what you want: a new idea, a memory, or a story to tell.</p>
		{/if}
		{#each messages as m, i (i)}
			<p class="msg radius-sm {m.role}">{tidy(m.content)}</p>
			{#if m.images?.length}
				<ChatImages images={m.images} />
			{/if}
			{#if m.steps?.length}
				<ChatSteps steps={m.steps} />
			{/if}
			<!-- I-55: what changed is read from the ops that ran, not from her words. -->
			{@const changed = m.role === 'assistant' ? changeLine(m.steps) : null}
			{#if changed}
				<p class="changed text-xs" class:none={changed.startsWith('Nothing')}>
					{changed}
				</p>
			{/if}
		{/each}
		{#if busy && liveSteps.length}
			<ChatSteps steps={liveSteps} />
		{/if}
		{#if busy && liveText}
			<!-- pre-wrap: the bubble holds the text alone; its note goes under it (I-360). -->
			<p class="msg assistant streaming radius-sm" class:unverified>{liveText}</p>
			{#if unverified}
				<p class="pending text-xs">unverified, checking the receipt</p>
			{/if}
		{/if}
		{#if busy}
			<div class="msg assistant thinking radius-sm" role="status" aria-live="polite">
				<Logo size={22} class="spark" /><ChatThinking />
			</div>
		{/if}
		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}
	</div>
	<!-- I-283: one composer, after the Claude app's (Samuel, 2026-12-10): idle, one pill row of
	     attach, the field and voice and send; with text or images it grows into a card, the images
	     at its top, the field across it, the buttons in a row below. The log scrolls above it. -->
	<form class="composer radius-lg" class:open onsubmit={(e) => (e.preventDefault(), send())}>
		<ChatImages bind:images={attached} removable />
		<textarea
			bind:this={field}
			bind:value={draft}
			onkeydown={onKey}
			onpaste={(e) => e.clipboardData?.files.length && attach(e.clipboardData.files)}
			rows="1"
			placeholder="Message avenMAIA"
			aria-label="Message avenMAIA"
		></textarea>
		<!-- I-232: images go with the message (pasted ones too), stored first with blob.put. -->
		<input
			bind:this={picker}
			type="file"
			accept="image/png,image/jpeg,image/webp,image/gif"
			multiple
			hidden
			aria-label="Attach images"
			onchange={(e) => (attach(e.currentTarget.files ?? []), (e.currentTarget.value = ''))}
		/>
		<button
			type="button"
			class="tool add"
			aria-label="Attach image"
			disabled={busy || full}
			onclick={() => picker?.click()}
		>
			<Icon name="plus" size={20} />
		</button>
		<!-- I-39: speech becomes the prompt, sent the same way as typed text. -->
		<VoiceInput disabled={busy} onTranscript={(text) => ((draft = text), send())} />
		<button type="submit" class="tool send" aria-label="Send" disabled={busy || !draft.trim()}>
			<Icon name="arrow-up" size={20} />
		</button>
	</form>
	<!-- I-235: no header; the chat is closed by the one close tab, a half circle at its bottom centre.
	     I-283: the card's own, a bulge of its outline in its colour, not a dark control. -->
	<button type="button" class="close-tab down" aria-label="Close" onclick={onClose}>
		<Icon name="x" size={16} />
	</button>
</div>

<style>
	.backdrop {
		all: unset;
		position: fixed;
		inset: 0;
		background: color-mix(in srgb, var(--ink) 25%, transparent);
		z-index: var(--z-modal);
	}
	.chat {
		position: fixed;
		left: 50%;
		/* I-235: a little larger than 36rem x 40rem. I-283: its lowest edge, the close tab's, keeps the
		   bar's own gap (0.5rem) above the pill, which stands 0.5rem plus its height off the bottom;
		   the tab is half the pill's height. */
		bottom: calc(var(--pill-safe) + 1rem + var(--pill-height) * 1.5);
		transform: translateX(-50%);
		width: min(40rem, calc(100vw - 2rem));
		max-height: min(76vh, 44rem);
		display: flex;
		flex-direction: column;
		/* the global .card gives its corners; its colour and shadow are named here for the tab */
		background: var(--card);
		box-shadow: var(--shadow);
		z-index: var(--z-modal-top);
	}
	/* Slides up from the bar; the tab moves with it. */
	.chat {
		animation: rise 0.22s ease-out;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translate(-50%, 1.5rem);
		}
	}
	.close-tab {
		position: absolute;
		top: 100%;
		left: 50%;
		transform: translateX(-50%);
		background: var(--card);
		color: var(--navy);
		box-shadow: var(--shadow);
		/* its shadow is cut where it joins the card, so the two read as one outline */
		clip-path: inset(0 -2rem -2rem -2rem);
	}
	.log {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 0.8rem 1rem 0;
	}
	.hint {
		color: var(--muted);
	}
	.msg {
		white-space: pre-wrap;
		margin: 0.5rem 0;
		padding: 0.55rem 0.8rem;
	}
	.msg.user {
		background: var(--card-2);
		margin-left: 3rem;
	}
	.msg.assistant {
		background: color-mix(in srgb, var(--navy) 8%, transparent);
		margin-right: 3rem;
	}
	.thinking {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.thinking :global(.spark) {
		flex: none;
		animation: spark 1.6s ease-in-out infinite;
	}
	@keyframes spark {
		0%,
		100% {
			transform: scale(0.85) rotate(0deg);
			opacity: 0.6;
		}
		50% {
			transform: scale(1.1) rotate(45deg);
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chat,
		.thinking :global(.spark) {
			animation: none;
		}
	}
	.changed,
	.pending {
		margin: -0.2rem 3rem 0.6rem 0;
		color: var(--green);
	}
	.changed.none,
	.pending {
		color: var(--muted);
	}
	.streaming.unverified {
		opacity: 0.7;
	}
	/* I-283: one rounded container on the card's raised surface; the log above it may shrink, it may not. */
	.composer {
		flex: none;
		display: grid;
		grid-template-columns: auto 1fr auto auto;
		grid-template-areas: 'add field voice send';
		align-items: end;
		gap: 0.15rem;
		margin: 0.6rem 0.75rem 0.75rem;
		padding: 0.2rem;
		border: 1px solid var(--line);
		background: var(--card-2);
	}
	.composer:focus-within {
		border-color: var(--navy);
	}
	.composer.open {
		grid-template-areas:
			'images images images images'
			'field field field field'
			'add . voice send';
	}
	.composer :global(.images) {
		grid-area: images;
		padding: 0.4rem 0.4rem 0;
	}
	.composer :global(.voice) {
		grid-area: voice;
	}
	.composer :global(.voice-error) {
		grid-column: 1 / -1;
		padding: 0 0.6rem 0.4rem;
	}
	textarea {
		grid-area: field;
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		max-height: 10rem;
		overflow-y: auto;
		resize: none;
		line-height: 1.4;
		padding: 0.65rem 0.4rem;
		border: 0;
		outline: none;
		background: transparent;
		color: var(--text);
	}
	/* Round icon buttons, a 44 px tap target each. */
	.tool {
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		display: grid;
		place-items: center;
	}
	.add {
		grid-area: add;
		border-color: transparent;
		background: transparent;
		color: var(--navy);
	}
	.send {
		grid-area: send;
	}
</style>
