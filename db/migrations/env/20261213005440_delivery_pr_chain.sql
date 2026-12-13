-- The first PR remains part of the immutable admission digest. The final PR
-- supplies the current approval. Bind every intervening replacement to consent.
alter table delivery.change add column pr_chain integer[] not null default '{}',
  add check (cardinality(pr_chain)=0 or
    (cardinality(pr_chain)>=2 and review_epoch>=cardinality(pr_chain)-1
     and array_position(pr_chain,null) is null and 0<all(pr_chain)));
