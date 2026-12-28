// A lot of solid bodies that was made ready in the worker, grid and all. On its way to the page it
// has kept its lists and lost what it can do; that is given back here, and nothing is worked out twice.
import { Grid } from '../../move/grid';
import { Solids } from '../../move/solids';

export function revived(solids: Solids): Solids {
	if (solids instanceof Solids) return solids;
	const { grid } = solids as unknown as { grid: object };
	Object.setPrototypeOf(grid, Grid.prototype);
	return Object.setPrototypeOf(solids, Solids.prototype) as Solids;
}
