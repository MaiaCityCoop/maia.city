// The gate kernel's pure parts, used through this door (I-183): how a rule judges a value and how a
// gate's definition is hashed. Nothing here reads the environment or the database.
export { canonical, defHash, type GateDef } from './def-hash';
export {
	compare,
	direction,
	improves,
	isLooser,
	isLooserCheck,
	judgeValue,
	limitFor,
	parseRule,
	type Op,
	type Rule
} from './rule';
export { gitBlobId } from './git-oid';
export { commandInputs, pinned, resolution, travelling } from './pinned';
export {
	bind,
	validMountPath,
	plan,
	type Check,
	type Bound,
	type Reading,
	sourceHash,
	digest,
	restore,
	verdicts,
	InvalidMeasurements,
	type Plan
} from './snapshot';
export { PREVIEW_COLUMNS, parsePreview } from './preview';
