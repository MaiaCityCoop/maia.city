// Plain JSON into a Loro document, changing no more than what differs. That is what makes two
// people's edits meet: who sends a whole list of shots with one of them longer has changed one
// number, not the list. Objects become maps, lists of objects movable lists whose items are known
// by their `id`; everything else (a number, a text, a point in space) is one value.
import { LoroMap, LoroMovableList } from 'loro-crdt/base64';
import { OpError } from '../ops/registry';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
/** Lists of things, not of numbers. An empty list may become one, so it is one. */
const isThings = (v: unknown): v is Obj[] => Array.isArray(v) && v.every(isObject);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const bad = (why: string) => new OpError(400, `bad_input: ${why}`);

function syncMap(map: LoroMap, to: Obj, at: string) {
	for (const key of map.keys()) if (to[key] === undefined) map.delete(key);
	for (const [key, value] of Object.entries(to))
		if (value !== undefined) put(map, key, value, `${at}${key}.`);
}

function syncList(list: LoroMovableList, to: Obj[], at: string) {
	const ids = to.map((item) => item.id);
	if (ids.some((id) => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length)
		throw bad(`every item of ${at.slice(0, -1)} needs an id of its own`);
	to.forEach((item, i) => {
		const now = indexOf(list, item.id as string);
		if (now < 0) list.insertContainer(i, new LoroMap());
		else if (now !== i) list.move(now, i);
		syncMap(list.get(i) as LoroMap, item, `${at}${item.id}.`);
	});
	if (list.length > to.length) list.delete(to.length, list.length - to.length);
}

/** The same items in another order: their ids, every one of them once. */
function order(list: LoroMovableList, ids: string[], at: string) {
	const now = list.toArray().map((item) => (item as LoroMap).get('id'));
	if (ids.length !== now.length || now.some((id) => !ids.includes(id as string)))
		throw bad(`${at.slice(0, -1)} has the items ${now.join(', ')}: name each of them once`);
	ids.forEach((id, i) => {
		const from = indexOf(list, id);
		if (from !== i) list.move(from, i);
	});
}
const isIds = (v: unknown): v is string[] =>
	Array.isArray(v) && v.length > 0 && v.every((id) => typeof id === 'string');

function put(map: LoroMap, key: string, value: unknown, at: string) {
	const now = map.get(key);
	if (isObject(value))
		syncMap(now instanceof LoroMap ? now : map.setContainer(key, new LoroMap()), value, at);
	else if (now instanceof LoroMovableList && isIds(value)) order(now, value, at);
	else if (isThings(value))
		syncList(
			now instanceof LoroMovableList ? now : map.setContainer(key, new LoroMovableList()),
			value,
			at
		);
	else if (!same(now, value)) map.set(key, value as never);
}

const indexOf = (list: LoroMovableList, id: string) => {
	for (let i = 0; i < list.length; i++)
		if ((list.get(i) as LoroMap | undefined)?.get?.('id') === id) return i;
	return -1;
};

/** Puts `value` at `path` under `root` (an item of a list by its id); undefined takes it away. */
export function write(root: LoroMap, path: string[], value: unknown) {
	if (!path.length) {
		if (!isObject(value)) throw bad('data is an object');
		return syncMap(root, value, '');
	}
	const names = path.slice(0, -1);
	const last = path.at(-1)!;
	let here: unknown = root;
	const deeper = (name: string): unknown => {
		if (here instanceof LoroMovableList) return here.get(indexOf(here, name));
		if (here instanceof LoroMap) return here.get(name) ?? here.setContainer(name, new LoroMap());
		return undefined;
	};
	for (const name of names) here = deeper(name);
	const at = `${path.join('.')}.`;
	if (here instanceof LoroMap) {
		if (value === undefined) here.delete(last);
		else put(here, last, value, at);
	} else if (here instanceof LoroMovableList) {
		const i = indexOf(here, last);
		if (value === undefined && i >= 0) here.delete(i, 1);
		else if (value !== undefined && isObject(value)) {
			if (i < 0) here.pushContainer(new LoroMap());
			syncMap(here.get(i < 0 ? here.length - 1 : i) as LoroMap, { ...value, id: last }, at);
		} else throw bad(`${path.join('.')} is an item of a list: give an object, or nothing`);
	} else throw bad(`there is nothing at ${names.join('.')}`);
}
