import type { Kit, Lamp } from '../../version';
import { Light } from './src/engine/sky/light';

export const make = ({ scene }: Kit): Lamp => new Light(scene);
