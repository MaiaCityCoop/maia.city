// Whether the League votes yet. Its likes are samples and its shorts play for the team only, so live
// shows the first nominees without place, likes or play button. Once both are real, this file goes.
import { ENV_NAME } from '../api';
import { votesIn } from './league';

export const OPEN = votesIn(ENV_NAME);
