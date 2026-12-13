-- Pre-cutover PRs can already have reached GitHub. Missing provenance is
-- ambiguous even on an expired lease. Never replay or reclassify such a row.
create function delivery.valid_pr(w public.forge_outbox) returns boolean language sql immutable as $$
  select coalesce(w.kind='pr' and w.adapter='github' and w.body->>'kind'='pr'
    and w.key='pr:'||(w.body->>'branch')
    and jsonb_typeof(w.body->'branch')='string'
    and jsonb_typeof(w.body->'title')='string'
    and jsonb_typeof(w.body->'body')='string'
    and jsonb_typeof(w.body->'draft')='boolean'
    and (
      (w.body->>'branch' ~ '^[A-Za-z0-9_][A-Za-z0-9_./-]*$'
       and w.body->>'branch' not in ('main','next','live')
       and not (w.body ? 'files')
       and w.body->>'intent' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
       and jsonb_typeof(w.body->'holder')='string' and w.body->>'holder'<>''
       and jsonb_typeof(w.body->'token')='number' and w.body->>'token' ~ '^[1-9][0-9]{0,9}$')
      -- The rule-evals actor is the only non-claim writer. Pin its single output.
      or (w.body->>'branch'='avenMAIA/rule-scores'
       and not (w.body ?| array['intent','holder','token'])
       and jsonb_typeof(w.body#>'{files,0,content}')='string'
       and w.body->'files'=jsonb_build_array(jsonb_build_object(
         'path','test/evals/rule-scores.json','content',w.body#>>'{files,0,content}')))
    ),false)
$$;
revoke execute on function delivery.valid_pr(public.forge_outbox) from public;

-- Preserve the existing transaction fence for every legacy writer. Its stream
-- check includes all unsent rows, regardless of not_before or parked_at.
create or replace function delivery.legacy_effect(w public.forge_outbox) returns boolean language sql immutable as $$
  select case
    when w.kind='pr' then not delivery.valid_pr(w)
    when w.kind='fire' or w.adapter='claudeTasks' or w.body->>'kind'='fire' then true
    when w.adapter='github' or w.body->>'kind' in
      ('check','automerge','heal','survey','revert','dispatch','pr') then
      not coalesce(w.adapter='github' and w.kind='dispatch' and w.key='snapshot:'||(w.body->>'snapshot')
         and w.body->>'snapshot' ~ '^[1-9][0-9]{0,18}$'
         and w.body=jsonb_build_object('kind','dispatch','snapshot',w.body->>'snapshot'),false)
    else false
  end
$$;
