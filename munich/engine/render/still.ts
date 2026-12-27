// Most of the city never moves, yet three works out the place of every object anew in every frame.
// Here each object is laid once and then left alone. Nobody has to say what moves: before the scene
// is laid, ten numbers of each resting object are compared with those of the last time, which costs
// a fraction of laying it, and whoever has moved is laid by three again from that very frame on.
import { type Object3D, Scene } from 'three';

type Numbers = Float64Array<ArrayBuffer>;
/** Numbers kept of an object: its place, turn and size, or the matrix it writes itself. */
const FREE = 10;
const HELD = 12;

/** The place, turn and size of an object against the numbers kept of it; true if they differ. */
function moved({ position: p, quaternion: q, scale: s }: Object3D, k: Numbers, i: number): boolean {
	return (
		p.x !== k[i] ||
		p.y !== k[i + 1] ||
		p.z !== k[i + 2] ||
		q.x !== k[i + 3] ||
		q.y !== k[i + 4] ||
		q.z !== k[i + 5] ||
		q.w !== k[i + 6] ||
		s.x !== k[i + 7] ||
		s.y !== k[i + 8] ||
		s.z !== k[i + 9]
	);
}

function keep({ position: p, quaternion: q, scale: s }: Object3D, k: Numbers, i: number): void {
	k.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z], i);
}

/** The same for a matrix; its last row never changes. Writes down what is new. */
function rewritten({ matrix: { elements: e } }: Object3D, k: Numbers, i: number): boolean {
	let change = false;
	for (let n = 0; n < HELD; n++) {
		const v = e[n + ((n / 3) | 0)]!;
		if (v === k[i + n]) continue;
		k[i + n] = v;
		change = true;
	}
	return change;
}

/** Objects in a row with their numbers; whoever leaves is replaced by the last one. */
class Row {
	readonly list: Object3D[] = [];
	kept: Numbers;
	constructor(readonly words: number) {
		this.kept = new Float64Array(words * 1024);
	}
	/** Puts an object at the end and says where its numbers go. */
	push(o: Object3D): number {
		const i = this.list.push(o) * this.words - this.words;
		if (i + this.words > this.kept.length) {
			const more = new Float64Array(this.kept.length * 2);
			more.set(this.kept);
			this.kept = more;
		}
		return i;
	}
	drop(n: number): void {
		const { list, kept, words } = this;
		const last = list.pop()!;
		if (n === list.length) return;
		list[n] = last;
		kept.copyWithin(n * words, list.length * words, (list.length + 1) * words);
	}
}

export class Still {
	/** Objects that have moved since they came, and are laid by three in every frame. */
	released = 0;
	private readonly free = new Row(FREE);
	private readonly held = new Row(HELD);
	private readonly known = new WeakSet<Object3D>();
	private readonly left: Object3D[] = [];
	private readonly came = ({ child }: { child: Object3D }) => this.take(child);

	/** Watches over a scene and over everything that is ever added below it. */
	constructor(private readonly scene: Scene) {
		this.take(scene);
		const lay = Scene.prototype.updateMatrixWorld;
		scene.updateMatrixWorld = (force) => {
			this.look();
			lay.call(scene, force);
		};
	}

	/** Objects that are not laid again. */
	get resting(): number {
		return this.free.list.length;
	}

	/** Takes an object and all below it into its care; each is laid once more. */
	private take(root: Object3D): void {
		root.traverse((o) => {
			o.matrixWorldNeedsUpdate = true;
			if (this.known.has(o)) return;
			this.known.add(o);
			o.addEventListener('childadded', this.came as never);
			if (!o.matrixAutoUpdate) {
				rewritten(o, this.held.kept, this.held.push(o));
				return;
			}
			const i = this.free.push(o);
			keep(o, this.free.kept, i);
			o.updateMatrix();
			o.matrixAutoUpdate = false;
		});
	}

	/** Finds who has moved since the last time. Backwards, since the last one fills a gap. */
	private look(): void {
		const { free, held, scene, left } = this;
		for (let n = free.list.length - 1; n >= 0; n--) {
			const o = free.list[n]!;
			if (o.parent === null && o !== scene) left.push(o);
			if (!o.matrixAutoUpdate && !moved(o, free.kept, n * FREE)) continue;
			o.matrixAutoUpdate = true;
			this.released++;
			free.drop(n);
		}
		for (let n = held.list.length - 1; n >= 0; n--) {
			const o = held.list[n]!;
			if (o.parent === null && o !== scene) left.push(o);
			if (rewritten(o, held.kept, n * HELD)) o.matrixWorldNeedsUpdate = true;
		}
		if (left.length) this.lose();
	}

	/** Whoever has left the scene is as it was before, and is taken anew when it comes back. */
	private lose(): void {
		const gone = new Set<Object3D>();
		for (const root of this.left) root.traverse((o) => gone.add(o));
		this.left.length = 0;
		for (const o of gone) {
			this.known.delete(o);
			o.removeEventListener('childadded', this.came as never);
		}
		for (const row of [this.free, this.held])
			for (let n = row.list.length - 1; n >= 0; n--) {
				const o = row.list[n]!;
				if (!gone.has(o)) continue;
				if (row === this.free) o.matrixAutoUpdate = true;
				row.drop(n);
			}
	}
}
