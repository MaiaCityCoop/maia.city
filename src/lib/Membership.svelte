<script lang="ts">
	import Card from './brand/Card.svelte';
	import Button from './brand/Button.svelte';
	// I-135: your membership, self-served here: subscribe, see where it stands, cancel at the end of
	// the period or keep it, change plan, and what you paid for with its invoice. Buttons
	// only (G-5); Polar is reached only through the billing.* ops, never its portal.
	import { action, op } from './data.svelte';
	import * as b from './billing-view';

	let { onGame, onJourney }: { onGame: () => void; onJourney: () => void } = $props();

	let m = $state<b.Membership | null>(null);
	/** I-159: where you stand in the onboarding; paying waits for level 3. */
	let onboarding = $state<b.Onboarding | null>(null);
	const step = $derived(onboarding && b.nextStep(onboarding, new Date()));
	let orders = $state<b.Order[]>([]);
	// I-329: the loads and each change are actions (data.svelte.ts); the page shows the last error.
	const load = action(() =>
		Promise.all([
			op<b.Membership>('billing.membership').then((r) => (m = r)),
			op<b.Onboarding>('onboarding.status').then((r) => (onboarding = r))
		])
	);
	/** Orders live in Polar; where it is not set up they are simply left out. */
	const loadOrders = () =>
		op<{ orders: b.Order[] }>('billing.orders').then(
			(r) => (orders = r.orders),
			() => {}
		);
	$effect(() => {
		load.run();
		loadOrders();
	});

	const change = action(async (a: b.Action) => {
		if (a.kind === 'subscribe') {
			const { url } = await op<{ url: string }>('billing.checkout', {
				product: a.plan.id,
				origin: location.origin
			});
			location.assign(url);
			return;
		}
		if (a.kind === 'cancel') m = await op<b.Membership>('billing.cancel');
		if (a.kind === 'resume') m = await op<b.Membership>('billing.resume');
		if (a.kind === 'change')
			m = await op<b.Membership>('billing.change_plan', { product: a.plan.id });
	});
	const act = (a: b.Action) => change.run(a);
	const busy = $derived(change.busy);

	const invoice = action(async (order: string) => {
		const { url } = await op<{ url: string }>('billing.invoice', { order });
		open(url, '_blank', 'noopener');
	});
	const download = (order: string) => invoice.run(order);
	const error = $derived(change.error ?? invoice.error ?? load.error);

	const label = (a: b.Action) =>
		a.kind === 'subscribe'
			? `Become a citizen: ${b.money(a.plan.amount, a.plan.currency, a.plan.interval)}`
			: a.kind === 'cancel'
				? 'Cancel at the end of the period'
				: a.kind === 'resume'
					? 'Keep my membership'
					: `Change to ${a.plan.name}`;
</script>

<div class="narrow">
	<Card aria-label="Membership">
		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}
		{#if m}
			<h2 class="text-2xl">{b.standing(m)}</h2>
			{#if m.subscription?.amount != null && m.subscription.currency}
				<p class="hint text-sm">
					{m.subscription.product} ·
					{b.money(m.subscription.amount, m.subscription.currency, m.subscription.interval)}
				</p>
			{/if}
			{#if !m.citizen && step}
				<!-- I-159: your level and the one step before you can pay. -->
				<p class="hint text-sm">Level {step.level}. {step.text}</p>
			{/if}
			<div class="actions">
				<!-- I-136: a citizen goes on to the game. -->
				{#if m.citizen}
					<Button variant="primary" onclick={onGame}>Open the game</Button>
				{/if}
				{#if !m.citizen && step && !step.canPay}
					<Button variant="primary" onclick={onJourney}>Your journey</Button>
				{/if}
				{#each b.actions(m, !!step?.canPay) as a (a.kind + ('plan' in a ? a.plan.id : ''))}
					<Button
						variant={a.kind === 'subscribe' ? 'primary' : 'quiet'}
						disabled={busy}
						onclick={() => act(a)}
					>
						{label(a)}
					</Button>
				{/each}
			</div>
		{:else if !error}
			<p class="empty" role="status">Loading…</p>
		{/if}
	</Card>

	{#if orders.length}
		<Card aria-label="Payments">
			<h3 class="eyebrow">Payments</h3>
			<ul class="list dotted">
				{#each orders as o (o.id)}
					<li>
						<span>{b.orderLine(o)}</span>
						{#if o.invoice}
							<Button onclick={() => download(o.id)}>Invoice</Button>
						{/if}
					</li>
				{/each}
			</ul>
		</Card>
	{/if}
</div>

<style>
	h2 {
		margin: 0.3rem 0 0.4rem;
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.9rem;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		padding: 0.35rem 0;
		overflow-wrap: anywhere;
	}
</style>
