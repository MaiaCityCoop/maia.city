import { error } from '@sveltejs/kit';
import { FOUNDERS, founderOf } from '#lib/league/league.ts';

export const entries = () => FOUNDERS.map(({ id }) => ({ founder: id }));

export function load({ params }: { params: { founder: string } }) {
	const founder = founderOf(params.founder);
	if (!founder) error(404, 'Nobody by that name is nominated');
	return { founder };
}
