-- The engine's documents (programs, assets, worlds, timelines), each one Loro document. Their
-- whole history is in engine_update, one row per version as Loro exported it (base64); nothing is
-- ever changed there. A branch is a name for a version, and moves; a fixed one stays.
CREATE TABLE engine_doc (
  id         text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9-]{1,62}$'),
  kind       text NOT NULL CHECK (kind IN ('program', 'asset', 'world', 'timeline')),
  title      text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE engine_update (
  doc_id      text NOT NULL REFERENCES engine_doc(id) ON DELETE CASCADE,
  -- Every version is written by a Loro peer of its own, so the peer names it and its author.
  peer        text NOT NULL,
  bytes       text NOT NULL,
  author      text NOT NULL,
  author_name text NOT NULL,
  agent       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (doc_id, peer)
);

CREATE TABLE engine_ref (
  doc_id     text NOT NULL REFERENCES engine_doc(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (name ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  version    text NOT NULL,
  fixed      boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (doc_id, name)
);

-- What a program's Rust became: by the hash of the source and the compiler, whoever compiled it.
CREATE TABLE engine_build (
  source     text NOT NULL,
  compiler   text NOT NULL,
  wasm_hash  text REFERENCES blob(hash),
  log        text NOT NULL DEFAULT '',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, compiler)
);

-- Which files of the compiler are in our own storage already.
CREATE TABLE engine_compiler (
  sha256     text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  file       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
