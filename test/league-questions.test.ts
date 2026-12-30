// The way in, one question at a time: first a finished sign-up, then the nomination.
import { expect, test } from 'bun:test';
import { address, nomination, QUESTIONS, standing, taken } from '../src/lib/league/questions';

const here = { signedIn: true, email: true, coded: false, answered: 0, sent: false };

test('name and email come first; only then the questions, what it is good for, and thanks', () => {
	expect(standing({ ...here, signedIn: false, email: false })).toBe('name');
	expect(standing({ ...here, email: false })).toBe('email');
	expect(standing({ ...here, email: false, coded: true })).toBe('code');
	expect(standing(here)).toBe('questions');
	expect(standing({ ...here, answered: QUESTIONS.length })).toBe('good');
	expect(standing({ ...here, answered: QUESTIONS.length, sent: true })).toBe('sent');
});

test('an answer is tidied, asked again when it is missing, and may be skipped where it says so', () => {
	const of = (id: string) => QUESTIONS.find((q) => q.id === id)!;
	expect(taken(of('startup'), '  Sun & Co ')).toEqual({ value: 'Sun & Co' });
	expect(taken(of('startup'), ' ').wrong).toBeTruthy();
	expect(taken(of('founders'), '')).toEqual({});
	expect(taken(of('site'), 'sun.org/about')).toEqual({ value: 'https://sun.org/about' });
	expect(taken(of('site'), 'no idea').wrong).toBeTruthy();
});

test('a web address is http or https and has a real host', () => {
	expect(address('http://sun.org')).toBe('http://sun.org/');
	for (const no of ['javascript:alert(1)', 'mailto:a@b.org', 'sun', 'https://'])
		expect(address(no)).toBeNull();
});

test('what was skipped is not sent', () => {
	expect<object>(nomination({ startup: 'Sun', founders: undefined }, ['energy'])).toEqual({
		startup: 'Sun',
		categories: ['energy']
	});
});
