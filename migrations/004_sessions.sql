-- Fase 3: sesiones de entrenamiento registradas (log), plantilla != sesion.
-- exercises guarda el detalle por ejercicio y set:
--   [{ "exerciseId": "press-banca", "nombre": "Press de banca con barra",
--      "restSec": 90, "sets": [{ "kg": 60, "reps": 10, "rpe": 8, "done": true }] }]
-- total_volume y kcal_est los calcula el servidor al guardar.
CREATE TABLE IF NOT EXISTS sessions (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  routine_id    BIGINT REFERENCES routines (id) ON DELETE SET NULL,
  name          TEXT NOT NULL,
  location      TEXT NOT NULL DEFAULT 'gimnasio'
                CHECK (location IN ('gimnasio', 'casa', 'mixta')),
  started_at    TIMESTAMPTZ NOT NULL,
  finished_at   TIMESTAMPTZ NOT NULL,
  duration_min  INT NOT NULL CHECK (duration_min > 0 AND duration_min <= 1440),
  weight_kg     NUMERIC(6, 1) NOT NULL,
  kcal_est      INT NOT NULL CHECK (kcal_est >= 0),
  total_volume  NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes         TEXT,
  exercises     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_finished
  ON sessions (user_id, finished_at DESC);
