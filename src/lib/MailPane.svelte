<script lang="ts">
	import Card from './brand/Card.svelte';
	// I-370: the reading pane of the inbox. One mail whole: its subject, who sent it to whom and
	// when, its flow and status, the delivery events as a small timeline, attachments as chips and
	// the text at a readable width. Read-only (I-148): a mail's HTML is never rendered, only its text.
	import { bytes, longStamp, stamp } from './format';
	import { loudStatus } from './mail';

	export type FullMail = {
		id: string;
		direction: 'in' | 'out';
		from: string;
		to: string;
		subject: string;
		flow: string | null;
		status: string | null;
		created_at: string;
		text: string;
		html: string | null;
		attachments: { name: string; type: string; size: number }[];
		events: { type: string; at: string | null }[];
	};
	let { mail, loading }: { mail: FullMail | null; loading: boolean } = $props();
	const loud = $derived(mail && loudStatus(mail.status));
</script>

<Card as="div" class="pane"
	><article aria-label="Mail" aria-busy={loading}>
		{#if mail}
			<header>
				<h2 class="text-xl">{mail.subject || '(no subject)'}</h2>
				<dl class="text-sm">
					<dt>From</dt>
					<dd>{mail.from}</dd>
					<dt>To</dt>
					<dd>{mail.to}</dd>
					<dt>Date</dt>
					<dd><time datetime={mail.created_at}>{longStamp(mail.created_at)}</time></dd>
				</dl>
				<p class="tags text-xs">
					<span class="chip">{mail.direction === 'out' ? 'Sent' : 'Received'}</span>
					{#if mail.flow}
						<span class="chip">{mail.flow}</span>
					{/if}
					{#if mail.status}
						<span class="chip" class:loud>{mail.status}</span>
					{/if}
				</p>
			</header>
			{#if mail.events.length}
				<ol class="events text-xs" aria-label="Delivery">
					{#each mail.events as e, i (i)}
						<li>
							<b>{e.type}</b>
							{#if e.at}
								<time datetime={e.at}>{stamp(e.at)}</time>
							{/if}
						</li>
					{/each}
				</ol>
			{/if}
			{#if mail.attachments.length}
				<ul class="chips text-xs" aria-label="Attachments">
					{#each mail.attachments as a, i (i)}
						<li class="chip">{a.name || 'unnamed'} <span>{a.type} {bytes(a.size)}</span></li>
					{/each}
				</ul>
			{/if}
			<div class="body">{mail.text || '(no text)'}</div>
			{#if mail.html}
				<p class="note text-sm">An HTML part is kept; only the text is shown.</p>
			{/if}
		{:else if loading}
			<p class="quiet" role="status">Opening…</p>
		{:else}
			<p class="quiet">Pick a mail to read it.</p>
		{/if}
	</article></Card
>

<style>
	:global(.card.pane) {
		min-height: 0;
		padding: 0;
	}
	/* The mail scrolls inside its card, so the ring stays whole. */
	article {
		height: 100%;
		overflow-y: auto;
		padding: var(--space-5) var(--space-6);
		box-sizing: border-box;
	}
	header {
		background: var(--dots);
		padding-bottom: var(--space-3);
		margin-bottom: var(--space-3);
	}
	h2 {
		margin: 0 0 var(--space-3);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.15rem var(--space-3);
		margin: 0;
	}
	dt {
		color: var(--ink-2);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.tags,
	.chips,
	.events {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.loud {
		background: var(--serious);
		color: var(--paper);
	}
	.chip span {
		font-weight: 400;
	}
	.events {
		color: var(--ink-2);
		gap: var(--space-1) var(--space-4);
	}
	.events b {
		margin-right: var(--space-1);
		color: var(--ink);
		font-weight: 600;
	}
	.body {
		max-width: 70ch;
		margin-top: var(--space-4);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		line-height: 1.55;
	}
	.note,
	.quiet {
		color: var(--ink-2);
	}
	.quiet {
		margin: var(--space-6) auto;
		text-align: center;
	}
</style>
