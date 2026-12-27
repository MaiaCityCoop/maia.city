// The swimmer's share of the one line on the screen: what the key would do now.
import type { Say } from '../travel';
import { SAYS } from './words';

/** Whether the line offers a way out of the water. */
export const climbing = ({ line }: Say): boolean => line === SAYS.ladder || line === SAYS.out;

export function tell(say: Say, line: string): Say {
	say.does = line ? 'swim' : '';
	say.kind = line ? 'swim' : '';
	say.line = line;
	say.to = say.stop = '';
	return say;
}

export const hush = (say: Say): void => {
	tell(say, '');
};
