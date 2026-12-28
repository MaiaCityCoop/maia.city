// The script of the worker that builds what is near: it answers the page's questions (helper.ts).
import { builders } from './builders';
import { serve } from './helper';

serve(builders());
