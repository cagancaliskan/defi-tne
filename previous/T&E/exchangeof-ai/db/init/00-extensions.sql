-- Runs once on a fresh volume, before db/roles.sql.
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- EXCLUDE USING gist on price_point / instrument_list_rate validity
CREATE EXTENSION IF NOT EXISTS pgcrypto;     -- gen_random_uuid(), digest()
-- Turkish collation via ICU (the alpine image has no glibc tr_TR.UTF-8 locale).
CREATE COLLATION IF NOT EXISTS tr_tr (provider = icu, locale = 'tr-TR');
