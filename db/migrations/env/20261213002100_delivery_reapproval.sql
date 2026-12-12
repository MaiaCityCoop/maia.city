-- NULL means unknown, including signatures made before effect tracking.
alter table delivery.release
 add column effects text check(effects in ('unused','started')),
 add column renewal jsonb;

-- Keep the complete superseded WebAuthn evidence. Only delivery.release can authorize.
create table delivery.superseded_consent (
 receipt delivery.digest primary key,
 snapshot bigint not null references delivery.release(snapshot),
 evidence jsonb not null,
 replaced_at timestamptz not null default clock_timestamp()
);
revoke all on delivery.superseded_consent from public;
