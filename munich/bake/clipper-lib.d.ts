// The part of clipper-lib the bake uses; the package ships no types.
declare module 'clipper-lib' {
	type P = { X: number; Y: number };
	class PolyNode {
		Childs(): PolyNode[];
		Contour(): P[];
	}
	class PolyTree extends PolyNode {}
	class Clipper {
		StrictlySimple: boolean;
		AddPaths(paths: P[][], type: number, closed: boolean): boolean;
		Execute(op: number, out: PolyTree, subject: number, clip: number): boolean;
		static Area(path: P[]): number;
		static ClosedPathsFromPolyTree(tree: PolyTree): P[][];
	}
	class ClipperOffset {
		constructor(miter: number, arc: number);
		AddPath(path: P[], join: number, end: number): void;
		Execute(out: P[][], delta: number): void;
	}
	const lib: {
		Clipper: typeof Clipper;
		ClipperOffset: typeof ClipperOffset;
		PolyTree: typeof PolyTree;
		PolyNode: typeof PolyNode;
		ClipType: { ctUnion: number; ctDifference: number; ctIntersection: number };
		PolyType: { ptSubject: number; ptClip: number };
		PolyFillType: { pftNonZero: number; pftPositive: number };
		JoinType: { jtRound: number };
		EndType: { etOpenRound: number; etOpenButt: number };
	};
	export default lib;
}
