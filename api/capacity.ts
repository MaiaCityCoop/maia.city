// Live owns verification. These limits apply only to GitHub transport.
export const CAPACITY = {
	github: {
		actionsAtOnce: 20,
		writes: { perMinute: 60, perHour: 400 }
	}
};

export function potential({ github: { writes } } = CAPACITY) {
	const minute = writes.perMinute * 60;
	return {
		github_writes_per_hour:
			minute < writes.perHour
				? { value: minute, bound: 'writes.perMinute × 60' }
				: { value: writes.perHour, bound: 'writes.perHour' }
	};
}
