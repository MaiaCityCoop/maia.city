-- The long summary of a founder and their project, in Markdown with links to its sources. We
-- write it (league.add, league.edit); nobody who nominates is asked for it.
ALTER TABLE nomination ADD COLUMN summary text;
