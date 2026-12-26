-- Fase 2: rutinas creadas por el usuario (plantilla, no sesion).
-- exercises guarda snapshot por entrada:
--   [{ "exerciseId": "press-banca", "nombre": "Press de banca con barra",
--      "sets": 4, "reps": "8-10", "weightKg": 60 }]
CREATE TABLE IF NOT EXISTS routines (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  location    TEXT NOT NULL DEFAULT 'gimnasio'
              CHECK (location IN ('gimnasio', 'casa', 'mixta')),
  exercises   JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_routines_user_created
  ON routines (user_id, created_at DESC);
