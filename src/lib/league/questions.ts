// What a nomination asks, one question at a time, and what it makes of an answer.
import type { Category } from './league';

export type Question = {
	id: 'startup' | 'line' | 'founders' | 'country' | 'site';
	label: string;
	hint?: string;
	placeholder: string;
	most: number;
	/** Room for a sentence. */
	long?: boolean;
	/** May be left out by somebody who does not know. */
	skip?: boolean;
};

export const QUESTIONS: Question[] = [
	{
		...{ id: 'startup', label: 'Which startup or project?', most: 80 },
		...{ hint: 'Yours, or one you love.', placeholder: 'Its name' }
	},
	{
		...{ id: 'line', label: 'What does it make better?', most: 200, long: true },
		...{ hint: 'One sentence a child would understand.', placeholder: 'It turns…' }
	},
	{ id: 'country', label: 'Where is it at home?', placeholder: 'Country', most: 60 },
	{ id: 'founders', label: 'Who builds it?', placeholder: 'Their names', most: 120, skip: true },
	{
		id: 'site',
		label: 'Where can we read more?',
		placeholder: 'example.org',
		most: 290,
		skip: true
	}
];

export type Answers = Partial<Record<Question['id'], string>>;

/** A web address as people type it, made whole; null when it is none. */
export function address(typed: string): string | null {
	const whole = /^[a-z]+:/i.test(typed) ? typed : `https://${typed}`;
	const url = URL.canParse(whole) && new URL(whole);
	return url && /^https?:$/.test(url.protocol) && /\.[a-z]/i.test(url.hostname) ? url.href : null;
}

/** An answer as it is kept, or what is wrong with it. */
export function taken(q: Question, typed: string): { value?: string; wrong?: string } {
	const value = typed.trim();
	if (!value) return q.skip ? {} : { wrong: 'We need this one.' };
	if (q.id !== 'site') return { value };
	const url = address(value);
	return url ? { value: url } : { wrong: 'That does not look like a web address.' };
}

/** What is sent: answers left out are not mentioned. */
export const nomination = (answers: Answers, categories: Category[]) => ({
	...Object.fromEntries(Object.entries(answers).filter(([, value]) => value)),
	categories
});

export type At = 'name' | 'email' | 'code' | 'questions' | 'good' | 'sent';

/** Where somebody stands: a sign-up is a name and an email, only then come the questions. */
export function standing(s: {
	signedIn: boolean;
	email: boolean;
	coded: boolean;
	answered: number;
	sent: boolean;
}): At {
	if (!s.signedIn) return 'name';
	if (!s.email) return s.coded ? 'code' : 'email';
	if (s.sent) return 'sent';
	return s.answered < QUESTIONS.length ? 'questions' : 'good';
}
