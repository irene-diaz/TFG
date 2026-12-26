-- Fase 6: registro de peso (uno por dia, upsert) para tendencias y
-- ajuste adaptativo de kcal.
CREATE TABLE IF NOT EXISTS weight_logs (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  weight_kg   NUMERIC(6, 1) NOT NULL CHECK (weight_kg >= 20 AND weight_kg <= 500),
  logged_on   DATE NOT NULL,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, logged_on)
);

CREATE INDEX IF NOT EXISTS idx_weight_logs_user_date
  ON weight_logs (user_id, logged_on DESC);
