CREATE TABLE pixelrush_rooms (
  code text PRIMARY KEY,
  version integer NOT NULL DEFAULT 0,
  state jsonb NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '3 hours')
);
CREATE INDEX pixelrush_rooms_expiry ON pixelrush_rooms (expires_at);
