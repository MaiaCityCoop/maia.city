<script lang="ts">
	// The way in: a name and a passkey, an email and its code, and with that the sign-up is done.
	// Then the nomination. One question fills the screen at a time.
	import { resolve } from '$app/paths';
	import { confirmEmail, type Me, sendEmailCode, SIGNIN, signUpWithPasskey } from '../api';
	import Auth from '../Auth.svelte';
	import Button from '../brand/Button.svelte';
	import { action, op, query } from '../data.svelte';
	import LegalLinks from '../LegalLinks.svelte';
	import ProgressBar from '../ProgressBar.svelte';
	import Ask from './Ask.svelte';
	import GoodFor from './GoodFor.svelte';
	import Header from './Header.svelte';
	import { type Category, PICTURES } from './league';
	import { type Answers, nomination, QUESTIONS, standing, taken } from './questions';
	import { OPEN } from './open';
	import Stage from './Stage.svelte';

	let { me, onSignedIn }: { me: Me | null; onSignedIn: () => Promise<void> } = $props();

	const status = query(async () =>
		me ? op<{ email: string | null }>('onboarding.status') : { email: null }
	);
	let [name, email, code] = $state(['', '', '']);
	let coded = $state(false);
	let answers = $state<Answers>({});
	let answered = $state(0);
	let typed = $state('');
	let chosen = $state<Category[]>([]);
	let wrong = $state<string | null>(null);
	let sent = $state(false);

	const at = $derived(
		standing({ signedIn: !!me, email: !!status.value?.email, coded, answered, sent })
	);
	const question = $derived(QUESTIONS[answered]);
	const PARTS = QUESTIONS.length + 4;
	const done = $derived(
		{ name: 0, email: 1, code: 2, questions: 3 + answered, good: PARTS - 1, sent: PARTS }[at]
	);

	const step = action((run: () => Promise<void>) => run());
	const ask = $derived({ busy: step.busy, error: wrong ?? step.error });
	async function checked(call: Promise<{ error: { message?: string } | null }>) {
		const { error } = await call;
		if (error) throw new Error(error.message ?? 'That did not work. Try again.');
	}

	const signUp = () =>
		step.run(async () => {
			if (!name.trim()) return;
			await signUpWithPasskey(name);
			await onSignedIn();
		});
	const send = () =>
		step.run(async () => {
			if (!email.trim()) return;
			await checked(sendEmailCode(email));
			coded = true;
		});
	const confirm = () =>
		step.run(async () => {
			await checked(confirmEmail(email, code));
			await status.reload();
		});
	function show(i: number) {
		wrong = null;
		answered = i;
		typed = answers[QUESTIONS[i]?.id] ?? '';
	}
	function next(answer: string) {
		const { value, wrong: why } = taken(question, answer);
		if (why) return (wrong = why);
		answers[question.id] = value;
		show(answered + 1);
	}
	const submit = () =>
		step.run(async () => {
			await op('league.nominate', nomination(answers, chosen));
			sent = true;
		});
	function again() {
		[answers, chosen, sent] = [{}, [], false];
		show(0);
	}
</script>

<Header />
<Stage picture={PICTURES.garden} low>
	<div class="glass">
		{#if at !== 'sent'}
			<ProgressBar value={done / PARTS} label="How far you are" />
		{/if}
		{#if at === 'name' && SIGNIN === 'handoff'}
			<Auth onSignedIn={() => {}} />
		{:else if at === 'name'}
			<Ask
				{...ask}
				label="What shall we call you?"
				hint="First your account. No password: this device keeps your key."
				bind:value={name}
				go="Create my key"
				field={{ placeholder: 'Your name', maxlength: 40, autocomplete: 'nickname' }}
				onnext={signUp}
			/>
			<p>Already in? <a href={`${resolve('/')}?v=signin`}>Sign in</a></p>
		{:else if status.error}
			<p class="error" role="alert">{status.error}</p>
		{:else if status.value === undefined}
			<p role="status">Loading…</p>
		{:else if at === 'email'}
			<Ask
				{...ask}
				label="Where can we write to you, {me?.name}?"
				hint="We send a code to check it is yours."
				bind:value={email}
				go="Send me the code"
				field={{ ...{ type: 'email', autocomplete: 'email' }, placeholder: 'you@example.org' }}
				onnext={send}
			/>
		{:else if at === 'code'}
			<Ask
				{...ask}
				label="Which code did you get?"
				hint="It is in the mail to {email}."
				bind:value={code}
				go="Confirm"
				field={{
					...{ autocomplete: 'one-time-code', inputmode: 'numeric' },
					...{ placeholder: '123456', maxlength: 6 }
				}}
				onnext={confirm}
				onback={() => (coded = false)}
			/>
		{:else if at === 'questions'}
			{#key question.id}
				<Ask
					{...ask}
					label={question.label}
					hint={question.hint}
					long={question.long}
					bind:value={typed}
					field={{ placeholder: question.placeholder, maxlength: question.most }}
					onnext={() => next(typed)}
					onskip={question.skip ? () => next('') : undefined}
					onback={answered ? () => show(answered - 1) : undefined}
				/>
			{/key}
		{:else if at === 'good'}
			<GoodFor {...ask} bind:chosen onsubmit={submit} onback={() => show(QUESTIONS.length - 1)} />
		{:else}
			<h1 class="text-2xl">Thank you, {me?.name}!</h1>
			<p class="text-lg">
				{answers.startup} is nominated. Maia reads every one, and each month some become a short
				film.
			</p>
			<div class="ways">
				<Button variant="primary" href={`${resolve('league/')}#board`}
					>{OPEN ? 'See who leads' : 'Meet the nominees'}</Button
				>
				<Button onclick={again}>Nominate another</Button>
			</div>
		{/if}
	</div>
</Stage>
{#if !me}
	<LegalLinks />
{/if}

<style>
	.glass {
		width: min(44rem, 100%);
		box-sizing: border-box;
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
		text-align: center;
		--progress-height: 5px;
	}
	p a {
		text-decoration-color: currentColor;
	}
	h1,
	p {
		margin: 0;
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
	}
</style>
