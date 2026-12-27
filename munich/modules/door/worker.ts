// What the browser runs beside the city: one of these for every module.
import { listen, type Open, type Play } from './player';

const scope = globalThis as unknown as {
	postMessage(word: unknown, give?: Transferable[]): void;
	onmessage: ((e: { data: Open | Play }) => void) | null;
};
const hear = listen((answer, give) => scope.postMessage(answer, give));
scope.onmessage = ({ data }) => void hear(data);
