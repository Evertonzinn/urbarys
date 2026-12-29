CREATE TABLE game_cities (
  id UUID PRIMARY KEY,
  owner_name VARCHAR(100) NOT NULL,
  revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
  state JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX game_cities_owner_idx ON game_cities(owner_name,updated_at DESC);
CREATE TABLE game_commands (
  city_id UUID NOT NULL REFERENCES game_cities(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  response JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (city_id,request_id)
);
