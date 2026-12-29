-- Server-authoritative premium economy. Additive migration; no client-side balances trusted.
CREATE TABLE premium_wallets (
 owner_name VARCHAR(100) PRIMARY KEY,
 gems BIGINT NOT NULL DEFAULT 0 CHECK (gems >= 0),
 dollars BIGINT NOT NULL DEFAULT 0 CHECK (dollars >= 0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE premium_ledger (
 id UUID PRIMARY KEY,
 owner_name VARCHAR(100) NOT NULL REFERENCES premium_wallets(owner_name),
 event_key VARCHAR(160) NOT NULL,
 kind VARCHAR(30) NOT NULL CHECK (kind IN ('MISSION_REWARD','PURCHASE_CREDIT','SPEND','ADMIN_REVERSAL')),
 gems_delta BIGINT NOT NULL DEFAULT 0,
 dollars_delta BIGINT NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT premium_ledger_event_unique UNIQUE (owner_name,event_key),
 CONSTRAINT premium_ledger_nonempty CHECK (gems_delta <> 0 OR dollars_delta <> 0)
);
CREATE INDEX premium_ledger_owner_created_idx ON premium_ledger(owner_name,created_at DESC);
CREATE TABLE premium_mission_claims (
 owner_name VARCHAR(100) NOT NULL REFERENCES premium_wallets(owner_name),
 city_id UUID NOT NULL REFERENCES game_cities(id) ON DELETE CASCADE,
 mission_id VARCHAR(50) NOT NULL,
 claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (owner_name,city_id,mission_id)
);
