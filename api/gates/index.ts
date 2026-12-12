// The gate kernel's pure parts, used through this door (I-183): how a rule judges a value and how a
// gate's definition is hashed. Nothing here reads the environment or the database.
export { canonical, defHash, type GateDef } from './def-hash';
export {
	compare,
	direction,
	improves,
	isLooser,
	judgeChange,
	judgeValue,
	limitFor,
	parseRule,
	type Op,
	type Rule
} from './rule';
export {
	indexTree,
	inputHash,
	INPUTS_VERSION,
	type Entry,
	type TreeEntry,
	type TreeIndex
} from './inputs';
export { gitBlobId } from './git-oid';
export { SEAL_VERSION, sealHolds, sealKey, sealOf, type Sealed } from './seal';
export { sourceHash, digest, restore, verdicts, InvalidMeasurements, type Plan } from './snapshot';
