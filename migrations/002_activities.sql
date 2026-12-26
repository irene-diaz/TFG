-- Fase 1 (Hoy): actividades registradas por el usuario y comidas marcadas
-- por dia. label/met/peso son snapshot del momento del registro: si mañana
-- cambia el catalogo de METs, el historial ya guardado no se reescribe.

CREATE TABLE IF NOT EXISTS activities (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type         TEXT NOT NULL,
  label        TEXT NOT NULL,
  intensity    TEXT NOT NULL DEFAULT 'normal'
               CHECK (intensity IN ('suave', 'normal', 'intenso')),
  minutes      INT NOT NULL CHECK (minutes > 0 AND minutes <= 1440),
  weight_kg    NUMERIC(6, 1) NOT NULL,
  met          NUMERIC(5, 2) NOT NULL,
  kcal_est     INT NOT NULL CHECK (kcal_est >= 0),
  occurred_on  DATE NOT NULL DEFAULT CURRENT_DATE,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activities_user_date
  ON activities (user_id, occurred_on DESC);

-- Comidas marcadas como comidas en un dia. consumed guarda un snapshot
-- por comida: { "desayuno": { "nombre": "...", "kcal": 300, ... } }.
CREATE TABLE IF NOT EXISTS daily_logs (
  user_id     BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  occurred_on DATE NOT NULL,
  consumed    JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, occurred_on)
);
