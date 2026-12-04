-- ============================================================================
-- SCHEMA: DEVOCIONAL DE SALMOS (ROTACIÓN SECUENCIAL DE 9 INTEGRANTES)
-- Fecha de inicio anclada: Lunes 16/11/2026 (Salmo 1 - Luis)
-- ============================================================================

-- 1. Miembros del grupo con su posición fija en la vuelta
CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  turn_order INT NOT NULL UNIQUE, -- Orden exacto en la rotación (1 al 9)
  pin_hash TEXT,                  -- NULL hasta que cada quien cree su PIN de 4 dígitos
  avatar_color TEXT NOT NULL DEFAULT '#10b981',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Catálogo de los 150 Salmos
CREATE TABLE psalms (
  number INT PRIMARY KEY CHECK (number BETWEEN 1 AND 150)
);

INSERT INTO psalms (number)
SELECT generate_series(1, 150);

-- 3. Asignaciones diarias
CREATE TABLE assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psalm_number INT NOT NULL REFERENCES psalms(number),
  member_id UUID NOT NULL REFERENCES members(id),
  assigned_date DATE NOT NULL UNIQUE,
  cycle_number INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Reflexiones
CREATE TABLE reflections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE UNIQUE,
  member_id UUID NOT NULL REFERENCES members(id),
  content TEXT NOT NULL,
  prayer_request TEXT,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Reacciones rápidas
CREATE TABLE reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reflection_id UUID NOT NULL REFERENCES reflections(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(reflection_id, member_id, emoji)
);

-- 6. Comentarios en cada reflexión
CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reflection_id UUID NOT NULL REFERENCES reflections(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Función RPC: Calcula automáticamente qué Salmo y qué integrante toca cada día
CREATE OR REPLACE FUNCTION get_or_create_daily_assignment(p_date DATE)
RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_start_date CONSTANT DATE := DATE '2026-11-16'; -- Lunes 16/11/2026 = Salmo 1 (Luis)
  v_assignment_id UUID;
  v_days_elapsed INT;
  v_psalm_number INT;
  v_cycle INT;
  v_total_members INT;
  v_member_offset INT;
  v_member_id UUID;
BEGIN
  -- Evita condiciones de carrera si dos amigos abren la app al mismo tiempo
  PERFORM pg_advisory_xact_lock(hashtext('daily_psalm_' || p_date::text));

  -- Si ya existe el registro para esa fecha, devolverlo directo
  SELECT id INTO v_assignment_id
  FROM assignments
  WHERE assigned_date = p_date;

  IF v_assignment_id IS NOT NULL THEN
    RETURN v_assignment_id;
  END IF;

  -- Días transcurridos desde el lunes 16/11/2026 (día 0)
  v_days_elapsed := p_date - v_start_date;

  -- Salmo correspondiente (1..150 en bucle continuo)
  v_psalm_number := (((v_days_elapsed % 150) + 150) % 150) + 1;

  -- Vuelta general de los 150 Salmos (Ciclo 1 = primeros 150 días, etc.)
  v_cycle := FLOOR(GREATEST(v_days_elapsed, 0) / 150.0)::INT + 1;

  -- Total de integrantes activos ordenados por turn_order
  SELECT COUNT(*) INTO v_total_members
  FROM members
  WHERE is_active = true;

  IF v_total_members = 0 THEN
    RAISE EXCEPTION 'No hay miembros activos registrados.';
  END IF;

  -- Posición dentro de la vuelta (0 = Luis, 1 = Fausto, ..., 8 = David, 9 -> 0 = Luis)
  v_member_offset := ((v_days_elapsed % v_total_members) + v_total_members) % v_total_members;

  SELECT id INTO v_member_id
  FROM members
  WHERE is_active = true
  ORDER BY turn_order ASC
  OFFSET v_member_offset
  LIMIT 1;

  -- Guardar asignación del día
  INSERT INTO assignments (psalm_number, member_id, assigned_date, cycle_number)
  VALUES (v_psalm_number, v_member_id, p_date, v_cycle)
  RETURNING id INTO v_assignment_id;

  RETURN v_assignment_id;
END;
$$;

-- 8. Los 9 integrantes en el orden exacto de tu tabla
INSERT INTO members (name, turn_order, avatar_color) VALUES
  ('Luis',      1, '#10b981'), -- Esmeralda
  ('Fausto',    2, '#3b82f6'), -- Azul
  ('Hugo',      3, '#8b5cf6'), -- Violeta
  ('Fernanda',  4, '#ec4899'), -- Rosa
  ('Lalo',      5, '#f59e0b'), -- Ámbar
  ('Sebastián', 6, '#06b6d4'), -- Cian
  ('Ariana',    7, '#f43f5e'), -- Coral
  ('Chuy',      8, '#84cc16'), -- Lima
  ('David',     9, '#6366f1'); -- Índigo

-- 9. Precargar el historial desde el 16/11/2026 hasta hoy (03/12/2026)
-- Esto genera automáticamente los Salmos 1 al 14 de tu imagen + los días hasta hoy
SELECT get_or_create_daily_assignment(d::date)
FROM generate_series(DATE '2026-11-16', DATE '2026-12-03', INTERVAL '1 day') AS d;