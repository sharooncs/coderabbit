-- Orange Wheels bookings (SQLite, as in Cloudflare D1). Money is in fils (100 fils = AED 1), times in milliseconds.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, created INTEGER NOT NULL, status TEXT NOT NULL, -- pending, paid, refunded, expired
  branch TEXT NOT NULL, day TEXT NOT NULL, part TEXT NOT NULL, items TEXT NOT NULL,
  children INTEGER NOT NULL, babies INTEGER NOT NULL, adults INTEGER NOT NULL, total INTEGER NOT NULL,
  name TEXT NOT NULL, email TEXT NOT NULL, mobile TEXT NOT NULL, news INTEGER NOT NULL, source TEXT NOT NULL,
  provider TEXT NOT NULL, session TEXT, payment TEXT, paid INTEGER,
  in_children INTEGER NOT NULL DEFAULT 0, in_babies INTEGER NOT NULL DEFAULT 0, in_adults INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS orders_email ON orders (email, created);
CREATE INDEX IF NOT EXISTS orders_payment ON orders (payment);
CREATE TABLE IF NOT EXISTS admits ( -- Every time someone was let in on a pass.
  id INTEGER PRIMARY KEY, order_id TEXT NOT NULL, at INTEGER NOT NULL, branch TEXT NOT NULL,
  children INTEGER NOT NULL, babies INTEGER NOT NULL, adults INTEGER NOT NULL, forced TEXT -- why it was not a plain yes
);
CREATE INDEX IF NOT EXISTS admits_order ON admits (order_id);
CREATE TABLE IF NOT EXISTS parties (id TEXT PRIMARY KEY, created INTEGER NOT NULL, branch TEXT NOT NULL, day TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, ends INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, who TEXT NOT NULL, kind TEXT NOT NULL, ends INTEGER NOT NULL); -- kind: guest or staff
CREATE TABLE IF NOT EXISTS tries (key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS tries_key ON tries (key, at);
CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL, sent INTEGER);
CREATE INDEX IF NOT EXISTS outbox_next ON outbox (sent, next);
