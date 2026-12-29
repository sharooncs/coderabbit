-- Orange Wheels (SQLite, as in Cloudflare D1). Money is in fils (100 fils = AED 1), times in milliseconds.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, created INTEGER NOT NULL, status TEXT NOT NULL, -- pending, paid, refunded, expired
  branch TEXT NOT NULL, day TEXT NOT NULL, part TEXT NOT NULL, items TEXT NOT NULL,
  children INTEGER NOT NULL, babies INTEGER NOT NULL, adults INTEGER NOT NULL, total INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', mobile TEXT NOT NULL DEFAULT '', news INTEGER NOT NULL DEFAULT 0, lang TEXT NOT NULL DEFAULT 'en', source TEXT NOT NULL, -- who paid: known once they have
  provider TEXT NOT NULL, session TEXT, payment TEXT, paid INTEGER, back INTEGER NOT NULL DEFAULT 0, -- back: how much of it was refunded
  odd TEXT, find TEXT NOT NULL DEFAULT '', -- odd: money came, but not what was due. find: name, email and number, made easy to search
  in_children INTEGER NOT NULL DEFAULT 0, in_babies INTEGER NOT NULL DEFAULT 0, in_adults INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS orders_email ON orders (email, created);
CREATE INDEX IF NOT EXISTS orders_day ON orders (day, status);
CREATE TABLE IF NOT EXISTS admits ( -- Every time someone was let in on a pass.
  key TEXT PRIMARY KEY, order_id TEXT NOT NULL, at INTEGER NOT NULL, branch TEXT NOT NULL, -- key: one press of the button. Sent twice, it counts once.
  children INTEGER NOT NULL, babies INTEGER NOT NULL, adults INTEGER NOT NULL, forced TEXT -- why it was not a plain yes
);
CREATE INDEX IF NOT EXISTS admits_order ON admits (order_id);
CREATE TABLE IF NOT EXISTS parties (
  id TEXT PRIMARY KEY, key TEXT UNIQUE, created INTEGER NOT NULL, branch TEXT NOT NULL, day TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', changed INTEGER -- new, talking, booked, done, lost
);
CREATE INDEX IF NOT EXISTS parties_day ON parties (day);
CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, ends INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, who TEXT NOT NULL, kind TEXT NOT NULL, ends INTEGER NOT NULL); -- kind: guest, staff, admin or nonce
CREATE TABLE IF NOT EXISTS tries (key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS tries_key ON tries (key, at);
CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL, sent INTEGER);
CREATE INDEX IF NOT EXISTS outbox_next ON outbox (sent, next);
-- The control room
CREATE TABLE IF NOT EXISTS versions (n INTEGER PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, content TEXT NOT NULL, changes TEXT NOT NULL); -- Every version of the website that was published. The highest one is live.
CREATE TABLE IF NOT EXISTS pictures (id TEXT PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, data TEXT NOT NULL); -- WebP, as base64
CREATE TABLE IF NOT EXISTS deeds (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, points INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS deeds_at ON deeds (at);
