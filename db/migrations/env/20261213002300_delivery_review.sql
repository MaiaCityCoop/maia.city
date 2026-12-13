-- Retain the admission proof and the identifier needed to reconstruct it.
-- Refreshing approval never changes a verified member or its stage consent.
alter table delivery.change
  add column admitted_review_id text,
  add column refreshed_review delivery.digest,
  add column review_epoch bigint not null default 0,
  add check ((review_epoch = 0 and refreshed_review is null) or
    (review_epoch > 0 and refreshed_review is not null and admitted_review_id is not null));
