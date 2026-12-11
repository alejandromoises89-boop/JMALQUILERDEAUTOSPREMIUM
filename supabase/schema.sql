-- JM Alquiler | Supabase PostgreSQL Schema (Modo 100% Directo sin servidor externo)
-- Ejecuta este script completo en el SQL Editor de tu proyecto Supabase (es seguro volver a ejecutarlo).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. FLOTA DE VEHÍCULOS (con control mecánico y documental)
CREATE TABLE IF NOT EXISTS public.vehicles (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  precio NUMERIC(10, 2) NOT NULL CHECK (precio > 0),
  img TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'Disponible' CHECK (estado IN ('Disponible', 'En Taller')),
  placa TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL,
  transmision TEXT NOT NULL,
  pasajeros INTEGER NOT NULL DEFAULT 5,
  consumo TEXT NOT NULL,
  motor TEXT NOT NULL,
  combustible TEXT NOT NULL,
  traccion TEXT NOT NULL,
  potencia TEXT,
  tanque TEXT,
  maletero TEXT,
  seguridad JSONB NOT NULL DEFAULT '[]'::jsonb,
  dimensiones TEXT,
  kilometraje_actual INTEGER NOT NULL DEFAULT 0,
  proximo_service_km INTEGER NOT NULL DEFAULT 0,
  proximo_mantenimiento DATE,
  vencimiento_seguro DATE,
  vencimiento_habilitacion DATE,
  vencimiento_carta_verde DATE,
  vencimiento_cuota DATE,
  notas_mecanicas TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CLIENTES FIJOS (CRM, tarifas preferenciales y verificación)
CREATE TABLE IF NOT EXISTS public.clientes_fijos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  document_id TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT NOT NULL DEFAULT 'Ciudad del Este',
  city_country TEXT NOT NULL DEFAULT 'Paraguay',
  driver_license_number TEXT,
  driver_license_expiry DATE,
  tier TEXT NOT NULL DEFAULT 'Frecuente' CHECK (tier IN ('Frecuente', 'Corporativo', 'VIP')),
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 5 CHECK (discount_percent >= 0 AND discount_percent <= 50),
  deposit_exempt BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clientes_fijos_doc ON public.clientes_fijos (document_id);

-- 3. RESERVAS (con bloqueo anti-solapamiento de fechas en base de datos)
CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id TEXT NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  vehicle_name TEXT NOT NULL,
  client_id UUID REFERENCES public.clientes_fijos(id) ON DELETE SET NULL,
  cliente TEXT NOT NULL,
  ci TEXT NOT NULL,
  celular TEXT NOT NULL,
  direccion TEXT NOT NULL DEFAULT 'Paraguay / Brasil',
  inicio DATE NOT NULL,
  fin DATE NOT NULL,
  hora_inicio TEXT NOT NULL DEFAULT '09:00',
  hora_fin TEXT NOT NULL DEFAULT '09:00',
  dias INTEGER NOT NULL CHECK (dias >= 1),
  tarifa_diaria_brl NUMERIC(10, 2) NOT NULL,
  descuento_porcentaje NUMERIC(5, 2) NOT NULL DEFAULT 0,
  subtotal_brl NUMERIC(10, 2) NOT NULL,
  cargos_extra_brl NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total NUMERIC(10, 2) NOT NULL,
  reserva_monto NUMERIC(10, 2) NOT NULL DEFAULT 0,
  pagado NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deposito_brl NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deposito_estado TEXT NOT NULL DEFAULT 'Pendiente' CHECK (deposito_estado IN ('Pendiente', 'Retenido', 'Devuelto', 'Aplicado a Daños', 'Exonerado')),
  status TEXT NOT NULL DEFAULT 'Pendiente' CHECK (status IN ('Pendiente', 'Confirmada', 'En Curso', 'Completada', 'Cancelada')),
  metodo_pago TEXT NOT NULL DEFAULT 'PIX' CHECK (metodo_pago IN ('PIX', 'Efectivo', 'Tarjeta', 'Transferencia')),
  signature TEXT,
  comprobante TEXT,
  km_salida INTEGER,
  km_retorno INTEGER,
  combustible_salida TEXT,
  combustible_retorno TEXT,
  checklist_entrega JSONB NOT NULL DEFAULT '{}'::jsonb,
  checklist_retorno JSONB NOT NULL DEFAULT '{}'::jsonb,
  notas TEXT,
  fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_valid_dates CHECK (inicio <= fin),
  CONSTRAINT no_overlapping_vehicle_reservations EXCLUDE USING gist (
    vehicle_id WITH =,
    daterange(inicio, fin, '[]') WITH &&
  ) WHERE (status <> 'Cancelada')
);

CREATE INDEX IF NOT EXISTS idx_reservations_vehicle_dates ON public.reservations (vehicle_id, inicio, fin);

-- 4. GASTOS OPERATIVOS Y FINANCIEROS
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id TEXT REFERENCES public.vehicles(id) ON DELETE SET NULL,
  vehicle_name TEXT,
  descripcion TEXT NOT NULL,
  monto NUMERIC(12, 2) NOT NULL CHECK (monto >= 0),
  moneda TEXT NOT NULL DEFAULT 'BRL' CHECK (moneda IN ('BRL', 'PYG')),
  categoria TEXT NOT NULL CHECK (categoria IN ('Mantenimiento', 'Lavado', 'Seguro', 'Cuota', 'Neumáticos', 'Combustible', 'Habilitación', 'Otro')),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. BITÁCORA MECÁNICA POR VEHÍCULO
CREATE TABLE IF NOT EXISTS public.maintenance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id TEXT NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  vehicle_name TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('Preventivo', 'Correctivo', 'Neumáticos', 'Frenos', 'Batería', 'Chapa y Pintura', 'Inspección')),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  kilometraje INTEGER NOT NULL DEFAULT 0,
  proximo_service_km INTEGER,
  proxima_fecha DATE,
  taller TEXT,
  descripcion TEXT NOT NULL,
  costo_brl NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. CONFIGURACIÓN INTERNA (galería adicional, estados manuales y plantillas SMS)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. ADMINISTRADORES AUTORIZADOS (vinculados a Supabase Auth)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. SEMILLA INICIAL DE LA FLOTA
INSERT INTO public.vehicles (
  id, nombre, precio, img, estado, placa, color, transmision, pasajeros,
  consumo, motor, combustible, traccion, potencia, tanque, maletero, seguridad,
  dimensiones, kilometraje_actual, proximo_service_km, proximo_mantenimiento, vencimiento_seguro
) VALUES
(
  '1', 'Hyundai Tucson 2012', 260.00,
  '/vehicles/tucson-ext.jpg',
  'Disponible', 'AAVI502', 'Blanco Marfil', 'Automática H-Matic 6 Vel.', 5,
  'Ciudad: 10 km/l | Ruta: 14 km/l', '2.0 CRDi VGT (Diesel)', 'Diesel', '4x2 Delantera (FWD)',
  '184 CV @ 4000 rpm / 392 Nm Torque', '58 Litros', '591 L (1436 L abatido)',
  '["6 Airbags (Front/Lat/Cortina)", "Frenos ABS + EBD", "Control de Estabilidad (ESP)", "Asistente en Pendientes (HAC)", "Estructura de Acero AHSS"]'::jsonb,
  '4.41m (L) x 1.82m (A) x 1.65m (H)', 118500, 125000, '2026-12-30', '2027-03-20'
),
(
  '2', 'Toyota Vitz 2012', 195.00,
  '/vehicles/vitz-ext.jpg',
  'Disponible', 'AAVP719', 'Blanco Perla', 'Automática Super CVT-i', 5,
  'Ciudad: 14 km/l | Ruta: 18 km/l', '1.3 Dual VVT-i (1NR-FE)', 'Nafta', 'Delantera',
  '99 CV @ 6000 rpm', '42 Litros', '286 Litros',
  '["Doble Airbag SRS", "Frenos ABS con BA", "Carrocería GOA (Absorción Impactos)", "Anclajes ISOFIX", "Cierre Centralizado"]'::jsonb,
  '3.88m (L) x 1.69m (A) x 1.50m (H)', 94200, 100000, '2027-01-15', '2027-04-10'
),
(
  '3', 'Toyota Vitz 2012', 195.00,
  '/vehicles/vitz-black-ext.jpg',
  'Disponible', 'AAOR725', 'Negro Obsidiana', 'Automática Super CVT-i', 5,
  'Ciudad: 14 km/l | Ruta: 18 km/l', '1.3 Dual VVT-i (1NR-FE)', 'Nafta', 'Delantera',
  '99 CV @ 6000 rpm', '42 Litros', '286 Litros',
  '["Doble Airbag SRS", "Frenos ABS con BA", "Carrocería GOA (Absorción Impactos)", "Anclajes ISOFIX", "Cierre Centralizado"]'::jsonb,
  '3.88m (L) x 1.69m (A) x 1.50m (H)', 88400, 95000, '2027-01-20', '2027-05-15'
),
(
  '4', 'Toyota Voxy 2011', 240.00,
  '/vehicles/voxy-ext.jpg',
  'Disponible', 'AAUG465', 'Gris Platino', 'Automática CVT 7 Vel.', 7,
  'Ciudad: 9 km/l | Ruta: 13 km/l', '2.0 Valvematic (3ZR-FAE)', 'Nafta', 'Delantera',
  '158 CV @ 6200 rpm', '60 Litros', 'Modulable (3ra fila abatible)',
  '["Puertas Laterales Eléctricas", "Cámara de Reversa HD", "Sensores de Estacionamiento", "Climatizador Dual-Zone", "Faros Antiniebla"]'::jsonb,
  '4.59m (L) x 1.69m (A) x 1.85m (H)', 132000, 138000, '2026-12-22', '2027-02-25'
)
ON CONFLICT (id) DO NOTHING;

-- 9. MIGRACIÓN IDEMPOTENTE (tabla anterior fixed_clients + limpieza única de fotos antiguas y Vitz negro estándar)
DO $$
BEGIN
  IF to_regclass('public.fixed_clients') IS NOT NULL THEN
    INSERT INTO public.clientes_fijos (
      id, full_name, document_id, phone, email, address, city_country,
      driver_license_number, driver_license_expiry, tier, discount_percent,
      deposit_exempt, notes, created_at, updated_at
    )
    SELECT
      id, full_name, document_id, phone, email, address, city_country,
      driver_license_number, driver_license_expiry, tier, discount_percent,
      deposit_exempt, notes, created_at, updated_at
    FROM public.fixed_clients
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'reservations'
      AND constraint_name = 'reservations_client_id_fkey'
  ) THEN
    ALTER TABLE public.reservations DROP CONSTRAINT reservations_client_id_fkey;
  END IF;

  ALTER TABLE public.reservations
    ADD CONSTRAINT reservations_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES public.clientes_fijos(id) ON DELETE SET NULL;

  IF NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = 'fleet_vitz3_standard_ext_v1') THEN
    UPDATE public.vehicles SET img = '/vehicles/tucson-ext.jpg'
      WHERE id = '1' AND (img ILIKE '%i.ibb.co%' OR img ILIKE '%tucson.png');
    UPDATE public.vehicles SET img = '/vehicles/vitz-ext.jpg'
      WHERE id = '2' AND (img ILIKE '%i.ibb.co%' OR img ILIKE '%vitz.png');
    UPDATE public.vehicles SET img = '/vehicles/vitz-black-ext.jpg'
      WHERE id = '3' AND (img ILIKE '%i.ibb.co%' OR img ILIKE '%vitz-rs.png' OR img ILIKE '%vitz.png');
    UPDATE public.vehicles SET img = '/vehicles/voxy-ext.jpg'
      WHERE id = '4' AND (img ILIKE '%i.ibb.co%' OR img ILIKE '%voxy.png');
    UPDATE public.vehicles
      SET nombre = 'Toyota Vitz 2012',
          transmision = 'Automática Super CVT-i',
          consumo = 'Ciudad: 14 km/l | Ruta: 18 km/l',
          motor = '1.3 Dual VVT-i (1NR-FE)',
          traccion = 'Delantera',
          potencia = '99 CV @ 6000 rpm',
          seguridad = '["Doble Airbag SRS", "Frenos ABS con BA", "Carrocería GOA (Absorción Impactos)", "Anclajes ISOFIX", "Cierre Centralizado"]'::jsonb,
          dimensiones = '3.88m (L) x 1.69m (A) x 1.50m (H)'
      WHERE id = '3' AND nombre ~* '\mrs\M';

    INSERT INTO public.app_settings (key, value)
    VALUES ('fleet_vitz3_standard_ext_v1', to_jsonb(NOW()::text))
    ON CONFLICT (key) DO NOTHING;
  END IF;
END $$;

-- 10. FUNCIONES SEGURAS (RPC) PARA CONTROL DE ACCESO Y OPERACIONES PÚBLICAS SIN EXPONER DATOS PERSONALES

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.has_admin_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users);
$$;

CREATE OR REPLACE FUNCTION public.bootstrap_first_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := auth.jwt() ->> 'email';
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Evita condiciones de carrera al registrar el primer administrador
  PERFORM pg_advisory_xact_lock(77420911);

  IF NOT EXISTS (SELECT 1 FROM public.admin_users) THEN
    INSERT INTO public.admin_users (user_id, email)
    VALUES (v_uid, v_email)
    ON CONFLICT (user_id) DO NOTHING;
    RETURN TRUE;
  END IF;

  RETURN EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = v_uid);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_public_occupied_ranges()
RETURNS TABLE (
  id UUID,
  vehicle_id TEXT,
  auto TEXT,
  inicio DATE,
  fin DATE,
  status TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.vehicle_id, r.vehicle_name AS auto, r.inicio, r.fin, r.status
  FROM public.reservations r
  WHERE r.status <> 'Cancelada';
$$;

CREATE OR REPLACE FUNCTION public.get_public_vehicle_media()
RETURNS TABLE (
  key TEXT,
  value JSONB
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.key, s.value
  FROM public.app_settings s
  WHERE s.key IN ('vehicle_interior_photos', 'vehicle_cabin_gallery', 'vehicle_status_overrides');
$$;

CREATE OR REPLACE FUNCTION public.lookup_client_benefit(p_ci TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm TEXT := lower(regexp_replace(coalesce(p_ci, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_client RECORD;
BEGIN
  IF length(v_norm) < 4 THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT full_name, tier, discount_percent, deposit_exempt
    INTO v_client
  FROM public.clientes_fijos
  WHERE lower(regexp_replace(document_id, '[^a-zA-Z0-9]', '', 'g')) = v_norm
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'firstName', split_part(trim(v_client.full_name), ' ', 1),
    'tier', v_client.tier,
    'discountPercent', v_client.discount_percent,
    'depositExempt', v_client.deposit_exempt
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_public_reservation(
  p_vehicle_id TEXT,
  p_cliente TEXT,
  p_ci TEXT,
  p_celular TEXT,
  p_inicio DATE,
  p_fin DATE,
  p_direccion TEXT DEFAULT 'Paraguay / Brasil',
  p_hora_inicio TEXT DEFAULT '09:00',
  p_hora_fin TEXT DEFAULT '09:00',
  p_metodo_pago TEXT DEFAULT 'PIX',
  p_signature TEXT DEFAULT NULL,
  p_comprobante TEXT DEFAULT NULL,
  p_notas TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vehicle RECORD;
  v_client RECORD;
  v_norm_ci TEXT := lower(regexp_replace(coalesce(p_ci, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_dias INTEGER;
  v_discount NUMERIC(5, 2) := 0;
  v_deposit_exempt BOOLEAN := FALSE;
  v_client_id UUID := NULL;
  v_subtotal NUMERIC(10, 2);
  v_total NUMERIC(10, 2);
  v_reserva NUMERIC(10, 2);
  v_metodo TEXT := CASE
    WHEN p_metodo_pago IN ('PIX', 'Efectivo', 'Tarjeta', 'Transferencia') THEN p_metodo_pago
    ELSE 'PIX'
  END;
  v_inserted public.reservations;
BEGIN
  IF trim(coalesce(p_cliente, '')) = '' OR trim(coalesce(p_ci, '')) = '' OR trim(coalesce(p_celular, '')) = '' THEN
    RAISE EXCEPTION 'Faltan datos obligatorios del cliente.';
  END IF;
  IF p_inicio IS NULL OR p_fin IS NULL OR p_fin < p_inicio THEN
    RAISE EXCEPTION 'El rango de fechas seleccionado no es válido.';
  END IF;

  v_dias := (p_fin - p_inicio) + 1;
  IF v_dias < 1 OR v_dias > 180 THEN
    RAISE EXCEPTION 'La duración permitida por reserva es de 1 a 180 días.';
  END IF;

  SELECT * INTO v_vehicle FROM public.vehicles WHERE id = p_vehicle_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El vehículo seleccionado no existe.';
  END IF;
  IF v_vehicle.estado = 'En Taller' THEN
    RAISE EXCEPTION 'Esta unidad se encuentra temporalmente en taller.';
  END IF;

  IF length(v_norm_ci) >= 4 THEN
    SELECT id, discount_percent, deposit_exempt
      INTO v_client
    FROM public.clientes_fijos
    WHERE lower(regexp_replace(document_id, '[^a-zA-Z0-9]', '', 'g')) = v_norm_ci
    LIMIT 1;
    IF FOUND THEN
      v_client_id := v_client.id;
      v_discount := coalesce(v_client.discount_percent, 0);
      v_deposit_exempt := coalesce(v_client.deposit_exempt, FALSE);
    END IF;
  END IF;

  v_subtotal := round(v_vehicle.precio * v_dias, 2);
  v_total := round(v_subtotal * (1 - (v_discount / 100.0)), 2);
  v_reserva := round(v_total * 0.30, 0);

  INSERT INTO public.reservations (
    vehicle_id, vehicle_name, client_id,
    cliente, ci, celular, direccion,
    inicio, fin, hora_inicio, hora_fin, dias,
    tarifa_diaria_brl, descuento_porcentaje, subtotal_brl, cargos_extra_brl,
    total, reserva_monto, pagado,
    deposito_brl, deposito_estado, status, metodo_pago,
    signature, comprobante, combustible_salida, notas
  ) VALUES (
    v_vehicle.id, v_vehicle.nombre, v_client_id,
    left(trim(p_cliente), 120), left(trim(p_ci), 40), left(trim(p_celular), 40),
    left(coalesce(nullif(trim(p_direccion), ''), 'Paraguay / Brasil'), 200),
    p_inicio, p_fin,
    left(coalesce(nullif(trim(p_hora_inicio), ''), '09:00'), 10),
    left(coalesce(nullif(trim(p_hora_fin), ''), '09:00'), 10),
    v_dias,
    v_vehicle.precio, v_discount, v_subtotal, 0,
    v_total, v_reserva, 0,
    0, CASE WHEN v_deposit_exempt THEN 'Exonerado' ELSE 'Pendiente' END,
    'Pendiente', v_metodo,
    p_signature, p_comprobante, 'Lleno',
    left(coalesce(trim(p_notas), ''), 1000)
  )
  RETURNING * INTO v_inserted;

  RETURN to_jsonb(v_inserted);
END;
$$;

-- Permisos explícitos de ejecución
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_admin_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bootstrap_first_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_occupied_ranges() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_vehicle_media() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.lookup_client_benefit(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_public_reservation(TEXT, TEXT, TEXT, TEXT, DATE, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.has_admin_user() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_occupied_ranges() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_vehicle_media() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_client_benefit(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_reservation(TEXT, TEXT, TEXT, TEXT, DATE, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_first_admin() TO authenticated;

-- 11. ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes_fijos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vehicles_public_read" ON public.vehicles;
DROP POLICY IF EXISTS "vehicles_admin_insert" ON public.vehicles;
DROP POLICY IF EXISTS "vehicles_admin_update" ON public.vehicles;
DROP POLICY IF EXISTS "vehicles_admin_delete" ON public.vehicles;
CREATE POLICY "vehicles_public_read" ON public.vehicles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "vehicles_admin_insert" ON public.vehicles FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "vehicles_admin_update" ON public.vehicles FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "vehicles_admin_delete" ON public.vehicles FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "clientes_fijos_admin_all" ON public.clientes_fijos;
CREATE POLICY "clientes_fijos_admin_all" ON public.clientes_fijos FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "reservations_admin_all" ON public.reservations;
CREATE POLICY "reservations_admin_all" ON public.reservations FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "expenses_admin_all" ON public.expenses;
CREATE POLICY "expenses_admin_all" ON public.expenses FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "maintenance_logs_admin_all" ON public.maintenance_logs;
CREATE POLICY "maintenance_logs_admin_all" ON public.maintenance_logs FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "app_settings_admin_all" ON public.app_settings;
CREATE POLICY "app_settings_admin_all" ON public.app_settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_users_self_read" ON public.admin_users;
CREATE POLICY "admin_users_self_read" ON public.admin_users FOR SELECT TO authenticated USING (user_id = auth.uid());

-- 12. ACCESO POR PIN DE ADMINISTRADOR (HASH BCRYPT, LÍMITE DE INTENTOS Y SESIONES CON TOKEN EN MEMORIA)
CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_sessions FROM PUBLIC, anon, authenticated;

-- Helper interno: nunca expuesto como RPC directo
CREATE OR REPLACE FUNCTION public.verify_admin_session(p_token TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF p_token IS NULL OR char_length(trim(p_token)) < 32 THEN
    RETURN FALSE;
  END IF;
  v_hash := encode(digest(convert_to(trim(p_token), 'utf8'), 'sha256'), 'hex');
  RETURN EXISTS (
    SELECT 1
    FROM public.admin_sessions
    WHERE token_hash = v_hash
      AND expires_at > NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.has_admin_pin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_settings
    WHERE key = 'admin_pin_bcrypt_hash'
      AND jsonb_typeof(value) = 'string'
      AND length(value #>> '{}') > 10
  );
$$;

CREATE OR REPLACE FUNCTION public.claim_admin_pin(p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_pin TEXT := trim(COALESCE(p_pin, ''));
  v_pin_hash TEXT;
  v_token TEXT;
  v_token_hash TEXT;
BEGIN
  IF char_length(v_pin) < 4 OR char_length(v_pin) > 64 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'El PIN debe tener entre 4 y 64 caracteres.');
  END IF;

  PERFORM pg_advisory_xact_lock(77420911);

  IF public.has_admin_pin() THEN
    RETURN jsonb_build_object('ok', false, 'claimed', true, 'error', 'El PIN de administrador ya fue configurado.');
  END IF;

  v_pin_hash := crypt(v_pin, gen_salt('bf', 10));
  INSERT INTO public.app_settings (key, value, updated_at)
  VALUES ('admin_pin_bcrypt_hash', to_jsonb(v_pin_hash), NOW())
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();

  DELETE FROM public.app_settings WHERE key = 'admin_pin_rate_limit';
  DELETE FROM public.admin_sessions WHERE expires_at <= NOW();

  v_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(convert_to(v_token, 'utf8'), 'sha256'), 'hex');
  INSERT INTO public.admin_sessions (token_hash, expires_at)
  VALUES (v_token_hash, NOW() + INTERVAL '12 hours');

  RETURN jsonb_build_object('ok', true, 'token', v_token);
END;
$$;

CREATE OR REPLACE FUNCTION public.login_admin_pin(p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_pin TEXT := trim(COALESCE(p_pin, ''));
  v_pin_hash TEXT;
  v_rate JSONB;
  v_attempts INTEGER := 0;
  v_locked_until TIMESTAMPTZ;
  v_wait_mins INTEGER;
  v_token TEXT;
  v_token_hash TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(77420912);

  SELECT value INTO v_rate
  FROM public.app_settings
  WHERE key = 'admin_pin_rate_limit';

  IF v_rate IS NOT NULL THEN
    v_attempts := COALESCE((v_rate ->> 'failed_attempts')::integer, 0);
    IF NULLIF(v_rate ->> 'locked_until', '') IS NOT NULL THEN
      v_locked_until := (v_rate ->> 'locked_until')::timestamptz;
      IF v_locked_until > NOW() THEN
        v_wait_mins := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_locked_until - NOW())) / 60.0)::integer);
        RETURN jsonb_build_object(
          'ok', false,
          'locked', true,
          'error', format('Demasiados intentos fallidos. Espera %s minuto(s) e intenta nuevamente.', v_wait_mins)
        );
      ELSE
        v_attempts := 0;
      END IF;
    END IF;
  END IF;

  SELECT value #>> '{}' INTO v_pin_hash
  FROM public.app_settings
  WHERE key = 'admin_pin_bcrypt_hash'
    AND jsonb_typeof(value) = 'string';

  IF v_pin_hash IS NULL OR length(v_pin_hash) <= 10 THEN
    RETURN jsonb_build_object('ok', false, 'unclaimed', true, 'error', 'Aún no se configuró un PIN de administrador.');
  END IF;

  IF v_pin = '' OR v_pin_hash <> crypt(v_pin, v_pin_hash) THEN
    v_attempts := v_attempts + 1;
    IF v_attempts >= 5 THEN
      INSERT INTO public.app_settings (key, value, updated_at)
      VALUES (
        'admin_pin_rate_limit',
        jsonb_build_object(
          'failed_attempts', v_attempts,
          'locked_until', to_char((NOW() + INTERVAL '15 minutes') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        ),
        NOW()
      )
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
      RETURN jsonb_build_object(
        'ok', false,
        'locked', true,
        'error', 'Demasiados intentos fallidos. Acceso bloqueado temporalmente por 15 minutos.'
      );
    END IF;

    INSERT INTO public.app_settings (key, value, updated_at)
    VALUES (
      'admin_pin_rate_limit',
      jsonb_build_object('failed_attempts', v_attempts, 'locked_until', NULL),
      NOW()
    )
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
    RETURN jsonb_build_object(
      'ok', false,
      'error', format('PIN incorrecto. Te quedan %s intento(s).', 5 - v_attempts)
    );
  END IF;

  DELETE FROM public.app_settings WHERE key = 'admin_pin_rate_limit';
  DELETE FROM public.admin_sessions WHERE expires_at <= NOW();

  v_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(convert_to(v_token, 'utf8'), 'sha256'), 'hex');
  INSERT INTO public.admin_sessions (token_hash, expires_at)
  VALUES (v_token_hash, NOW() + INTERVAL '12 hours');

  RETURN jsonb_build_object('ok', true, 'token', v_token);
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_admin_session(p_token TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT public.verify_admin_session(p_token);
$$;

CREATE OR REPLACE FUNCTION public.logout_admin_pin(p_token TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF p_token IS NOT NULL AND char_length(trim(p_token)) >= 32 THEN
    v_hash := encode(digest(convert_to(trim(p_token), 'utf8'), 'sha256'), 'hex');
    DELETE FROM public.admin_sessions WHERE token_hash = v_hash;
  END IF;
  DELETE FROM public.admin_sessions WHERE expires_at <= NOW();
END;
$$;

-- --- OPERACIONES ADMINISTRATIVAS VERIFICADAS POR TOKEN ---

CREATE OR REPLACE FUNCTION public.admin_get_overview(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'vehicles', COALESCE((SELECT jsonb_agg(to_jsonb(v) ORDER BY v.id ASC) FROM public.vehicles v), '[]'::jsonb),
    'reservations', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.fecha_registro DESC) FROM public.reservations r), '[]'::jsonb),
    'clientes_fijos', COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.created_at DESC) FROM public.clientes_fijos c), '[]'::jsonb),
    'expenses', COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.fecha DESC) FROM public.expenses e), '[]'::jsonb),
    'maintenance_logs', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.fecha DESC) FROM public.maintenance_logs m), '[]'::jsonb),
    'settings', COALESCE((
      SELECT jsonb_object_agg(s.key, s.value)
      FROM public.app_settings s
      WHERE s.key IN (
        'vehicle_interior_photos',
        'vehicle_cabin_gallery',
        'vehicle_status_overrides',
        'sms_reminder_settings',
        'sms_reminder_logs'
      )
    ), '{}'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_setting(p_token TEXT, p_key TEXT, p_value JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  IF p_key NOT IN (
    'vehicle_interior_photos',
    'vehicle_cabin_gallery',
    'vehicle_status_overrides',
    'sms_reminder_settings',
    'sms_reminder_logs'
  ) THEN
    RAISE EXCEPTION 'Clave de configuración no permitida.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.app_settings (key, value, updated_at)
  VALUES (p_key, COALESCE(p_value, '{}'::jsonb), NOW())
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_reservation(p_token TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_veh public.vehicles%ROWTYPE;
  v_client_id UUID;
  v_discount NUMERIC(5, 2) := 0;
  v_deposit_exempt BOOLEAN := FALSE;
  v_inicio DATE;
  v_fin DATE;
  v_dias INTEGER;
  v_subtotal NUMERIC(10, 2);
  v_total NUMERIC(10, 2);
  v_status TEXT;
  v_deposito_estado TEXT;
  v_metodo TEXT;
  v_inserted public.reservations%ROWTYPE;
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  v_inicio := (p_row ->> 'inicio')::date;
  v_fin := (p_row ->> 'fin')::date;
  IF v_inicio IS NULL OR v_fin IS NULL OR v_fin < v_inicio THEN
    RAISE EXCEPTION 'La fecha de devolución no puede ser anterior al retiro.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_veh FROM public.vehicles WHERE id = (p_row ->> 'vehicle_id');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vehículo no encontrado.' USING ERRCODE = 'P0002';
  END IF;

  v_client_id := NULLIF(trim(COALESCE(p_row ->> 'client_id', '')), '')::uuid;
  IF v_client_id IS NOT NULL THEN
    SELECT COALESCE(discount_percent, 0), COALESCE(deposit_exempt, FALSE)
    INTO v_discount, v_deposit_exempt
    FROM public.clientes_fijos
    WHERE id = v_client_id;
  END IF;

  v_dias := GREATEST(1, (v_fin - v_inicio) + 1);
  v_subtotal := round(v_veh.precio * v_dias, 2);
  IF NULLIF(trim(COALESCE(p_row ->> 'override_total_brl', '')), '') IS NOT NULL THEN
    v_total := GREATEST(0, round((p_row ->> 'override_total_brl')::numeric, 2));
  ELSE
    v_total := round(v_subtotal * (1 - v_discount / 100.0), 2);
  END IF;

  v_status := COALESCE(NULLIF(trim(p_row ->> 'status'), ''), 'Confirmada');
  v_deposito_estado := CASE
    WHEN v_deposit_exempt THEN 'Exonerado'
    ELSE COALESCE(NULLIF(trim(p_row ->> 'deposito_estado'), ''), 'Pendiente')
  END;
  v_metodo := COALESCE(NULLIF(trim(p_row ->> 'metodo_pago'), ''), 'Efectivo');

  INSERT INTO public.reservations (
    vehicle_id, vehicle_name, client_id,
    cliente, ci, celular, direccion,
    inicio, fin, hora_inicio, hora_fin, dias,
    tarifa_diaria_brl, descuento_porcentaje, subtotal_brl, cargos_extra_brl,
    total, reserva_monto, pagado,
    deposito_brl, deposito_estado, status, metodo_pago,
    combustible_salida, notas
  ) VALUES (
    v_veh.id, v_veh.nombre, v_client_id,
    left(trim(COALESCE(p_row ->> 'cliente', 'Cliente')), 120),
    left(COALESCE(NULLIF(trim(p_row ->> 'ci'), ''), 'S/D'), 40),
    left(COALESCE(NULLIF(trim(p_row ->> 'celular'), ''), 'S/D'), 40),
    left(COALESCE(NULLIF(trim(p_row ->> 'direccion'), ''), 'Ciudad del Este'), 200),
    v_inicio, v_fin,
    left(COALESCE(NULLIF(trim(p_row ->> 'hora_inicio'), ''), '09:00'), 10),
    left(COALESCE(NULLIF(trim(p_row ->> 'hora_fin'), ''), '09:00'), 10),
    v_dias,
    v_veh.precio, v_discount, v_subtotal, 0,
    v_total, round(v_total * 0.30, 0),
    GREATEST(0, COALESCE((p_row ->> 'pagado')::numeric, 0)),
    GREATEST(0, COALESCE((p_row ->> 'deposito_brl')::numeric, 0)),
    v_deposito_estado, v_status, v_metodo,
    'Lleno',
    NULLIF(trim(COALESCE(p_row ->> 'notas', '')), '')
  )
  RETURNING * INTO v_inserted;

  RETURN to_jsonb(v_inserted);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_reservation(p_token TEXT, p_id UUID, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_updated public.reservations%ROWTYPE;
  v_max_km INTEGER;
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.reservations
  SET
    vehicle_id = CASE WHEN p_patch ? 'vehicle_id' THEN p_patch ->> 'vehicle_id' ELSE vehicle_id END,
    vehicle_name = CASE WHEN p_patch ? 'vehicle_name' THEN p_patch ->> 'vehicle_name' ELSE vehicle_name END,
    cliente = CASE WHEN p_patch ? 'cliente' THEN trim(p_patch ->> 'cliente') ELSE cliente END,
    ci = CASE WHEN p_patch ? 'ci' THEN trim(p_patch ->> 'ci') ELSE ci END,
    celular = CASE WHEN p_patch ? 'celular' THEN trim(p_patch ->> 'celular') ELSE celular END,
    direccion = CASE WHEN p_patch ? 'direccion' THEN trim(p_patch ->> 'direccion') ELSE direccion END,
    inicio = CASE WHEN p_patch ? 'inicio' THEN (p_patch ->> 'inicio')::date ELSE inicio END,
    fin = CASE WHEN p_patch ? 'fin' THEN (p_patch ->> 'fin')::date ELSE fin END,
    dias = CASE
      WHEN p_patch ? 'dias' THEN GREATEST(1, (p_patch ->> 'dias')::integer)
      WHEN p_patch ? 'inicio' AND p_patch ? 'fin' THEN GREATEST(1, ((p_patch ->> 'fin')::date - (p_patch ->> 'inicio')::date) + 1)
      ELSE dias
    END,
    hora_inicio = CASE WHEN p_patch ? 'hora_inicio' THEN p_patch ->> 'hora_inicio' ELSE hora_inicio END,
    hora_fin = CASE WHEN p_patch ? 'hora_fin' THEN p_patch ->> 'hora_fin' ELSE hora_fin END,
    tarifa_diaria_brl = CASE WHEN p_patch ? 'tarifa_diaria_brl' THEN (p_patch ->> 'tarifa_diaria_brl')::numeric ELSE tarifa_diaria_brl END,
    descuento_porcentaje = CASE WHEN p_patch ? 'descuento_porcentaje' THEN (p_patch ->> 'descuento_porcentaje')::numeric ELSE descuento_porcentaje END,
    cargos_extra_brl = CASE WHEN p_patch ? 'cargos_extra_brl' THEN (p_patch ->> 'cargos_extra_brl')::numeric ELSE cargos_extra_brl END,
    total = CASE WHEN p_patch ? 'total' THEN (p_patch ->> 'total')::numeric ELSE total END,
    pagado = CASE WHEN p_patch ? 'pagado' THEN (p_patch ->> 'pagado')::numeric ELSE pagado END,
    deposito_brl = CASE WHEN p_patch ? 'deposito_brl' THEN (p_patch ->> 'deposito_brl')::numeric ELSE deposito_brl END,
    deposito_estado = CASE WHEN p_patch ? 'deposito_estado' THEN p_patch ->> 'deposito_estado' ELSE deposito_estado END,
    metodo_pago = CASE WHEN p_patch ? 'metodo_pago' THEN p_patch ->> 'metodo_pago' ELSE metodo_pago END,
    status = CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE status END,
    km_salida = CASE WHEN p_patch ? 'km_salida' THEN NULLIF(trim(COALESCE(p_patch ->> 'km_salida', '')), '')::integer ELSE km_salida END,
    km_retorno = CASE WHEN p_patch ? 'km_retorno' THEN NULLIF(trim(COALESCE(p_patch ->> 'km_retorno', '')), '')::integer ELSE km_retorno END,
    combustible_salida = CASE WHEN p_patch ? 'combustible_salida' THEN p_patch ->> 'combustible_salida' ELSE combustible_salida END,
    combustible_retorno = CASE WHEN p_patch ? 'combustible_retorno' THEN p_patch ->> 'combustible_retorno' ELSE combustible_retorno END,
    checklist_entrega = CASE WHEN p_patch ? 'checklist_entrega' THEN COALESCE(p_patch -> 'checklist_entrega', '{}'::jsonb) ELSE checklist_entrega END,
    checklist_retorno = CASE WHEN p_patch ? 'checklist_retorno' THEN COALESCE(p_patch -> 'checklist_retorno', '{}'::jsonb) ELSE checklist_retorno END,
    notas = CASE WHEN p_patch ? 'notas' THEN p_patch ->> 'notas' ELSE notas END
  WHERE id = p_id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reserva no encontrada.' USING ERRCODE = 'P0002';
  END IF;

  v_max_km := GREATEST(COALESCE(v_updated.km_salida, 0), COALESCE(v_updated.km_retorno, 0));
  IF v_max_km > 0 AND v_updated.vehicle_id IS NOT NULL THEN
    UPDATE public.vehicles
    SET kilometraje_actual = v_max_km, updated_at = NOW()
    WHERE id = v_updated.vehicle_id
      AND kilometraje_actual < v_max_km;
  END IF;

  RETURN to_jsonb(v_updated);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_vehicle(p_token TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_estado TEXT;
  v_saved public.vehicles%ROWTYPE;
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  v_estado := CASE WHEN (p_row ->> 'estado') = 'En Taller' THEN 'En Taller' ELSE 'Disponible' END;

  INSERT INTO public.vehicles (
    id, nombre, precio, img, estado, placa, color, transmision, pasajeros,
    consumo, motor, combustible, traccion, potencia, tanque, maletero,
    seguridad, dimensiones, kilometraje_actual, proximo_service_km,
    proximo_mantenimiento, vencimiento_seguro, vencimiento_habilitacion,
    vencimiento_carta_verde, vencimiento_cuota, notas_mecanicas, updated_at
  ) VALUES (
    p_row ->> 'id',
    trim(p_row ->> 'nombre'),
    GREATEST(1, COALESCE((p_row ->> 'precio')::numeric, 0)),
    COALESCE(NULLIF(trim(p_row ->> 'img'), ''), '/vehicles/tucson-ext.jpg'),
    v_estado,
    upper(trim(p_row ->> 'placa')),
    trim(p_row ->> 'color'),
    trim(p_row ->> 'transmision'),
    GREATEST(1, COALESCE((p_row ->> 'pasajeros')::integer, 5)),
    trim(COALESCE(p_row ->> 'consumo', '')),
    trim(COALESCE(p_row ->> 'motor', '')),
    trim(COALESCE(p_row ->> 'combustible', '')),
    trim(COALESCE(p_row ->> 'traccion', '')),
    NULLIF(trim(COALESCE(p_row ->> 'potencia', '')), ''),
    NULLIF(trim(COALESCE(p_row ->> 'tanque', '')), ''),
    NULLIF(trim(COALESCE(p_row ->> 'maletero', '')), ''),
    COALESCE(p_row -> 'seguridad', '[]'::jsonb),
    NULLIF(trim(COALESCE(p_row ->> 'dimensiones', '')), ''),
    GREATEST(0, COALESCE((p_row ->> 'kilometraje_actual')::integer, 0)),
    GREATEST(0, COALESCE((p_row ->> 'proximo_service_km')::integer, 0)),
    NULLIF(trim(COALESCE(p_row ->> 'proximo_mantenimiento', '')), '')::date,
    NULLIF(trim(COALESCE(p_row ->> 'vencimiento_seguro', '')), '')::date,
    NULLIF(trim(COALESCE(p_row ->> 'vencimiento_habilitacion', '')), '')::date,
    NULLIF(trim(COALESCE(p_row ->> 'vencimiento_carta_verde', '')), '')::date,
    NULLIF(trim(COALESCE(p_row ->> 'vencimiento_cuota', '')), '')::date,
    NULLIF(trim(COALESCE(p_row ->> 'notas_mecanicas', '')), ''),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    nombre = EXCLUDED.nombre,
    precio = EXCLUDED.precio,
    img = EXCLUDED.img,
    estado = EXCLUDED.estado,
    placa = EXCLUDED.placa,
    color = EXCLUDED.color,
    transmision = EXCLUDED.transmision,
    pasajeros = EXCLUDED.pasajeros,
    consumo = EXCLUDED.consumo,
    motor = EXCLUDED.motor,
    combustible = EXCLUDED.combustible,
    traccion = EXCLUDED.traccion,
    potencia = EXCLUDED.potencia,
    tanque = EXCLUDED.tanque,
    maletero = EXCLUDED.maletero,
    seguridad = EXCLUDED.seguridad,
    dimensiones = EXCLUDED.dimensiones,
    kilometraje_actual = EXCLUDED.kilometraje_actual,
    proximo_service_km = EXCLUDED.proximo_service_km,
    proximo_mantenimiento = EXCLUDED.proximo_mantenimiento,
    vencimiento_seguro = EXCLUDED.vencimiento_seguro,
    vencimiento_habilitacion = EXCLUDED.vencimiento_habilitacion,
    vencimiento_carta_verde = EXCLUDED.vencimiento_carta_verde,
    vencimiento_cuota = EXCLUDED.vencimiento_cuota,
    notas_mecanicas = EXCLUDED.notas_mecanicas,
    updated_at = NOW()
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_vehicle_estado(p_token TEXT, p_id TEXT, p_estado TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_estado TEXT;
  v_saved public.vehicles%ROWTYPE;
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  v_estado := CASE WHEN p_estado = 'En Taller' THEN 'En Taller' ELSE 'Disponible' END;
  UPDATE public.vehicles
  SET estado = v_estado, updated_at = NOW()
  WHERE id = p_id
  RETURNING * INTO v_saved;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vehículo no encontrado.' USING ERRCODE = 'P0002';
  END IF;

  RETURN to_jsonb(v_saved);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_fixed_client(p_token TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id UUID;
  v_saved public.clientes_fijos%ROWTYPE;
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  v_id := NULLIF(trim(COALESCE(p_row ->> 'id', '')), '')::uuid;

  IF v_id IS NOT NULL THEN
    UPDATE public.clientes_fijos
    SET
      full_name = trim(p_row ->> 'full_name'),
      document_id = trim(p_row ->> 'document_id'),
      phone = trim(p_row ->> 'phone'),
      email = NULLIF(trim(COALESCE(p_row ->> 'email', '')), ''),
      address = COALESCE(NULLIF(trim(p_row ->> 'address'), ''), 'Ciudad del Este'),
      city_country = COALESCE(NULLIF(trim(p_row ->> 'city_country'), ''), 'Paraguay'),
      driver_license_number = NULLIF(trim(COALESCE(p_row ->> 'driver_license_number', '')), ''),
      driver_license_expiry = NULLIF(trim(COALESCE(p_row ->> 'driver_license_expiry', '')), '')::date,
      tier = p_row ->> 'tier',
      discount_percent = LEAST(50, GREATEST(0, COALESCE((p_row ->> 'discount_percent')::numeric, 0))),
      deposit_exempt = COALESCE((p_row ->> 'deposit_exempt')::boolean, FALSE),
      notes = NULLIF(trim(COALESCE(p_row ->> 'notes', '')), ''),
      updated_at = NOW()
    WHERE id = v_id
    RETURNING * INTO v_saved;
  ELSE
    INSERT INTO public.clientes_fijos (
      full_name, document_id, phone, email, address, city_country,
      driver_license_number, driver_license_expiry, tier, discount_percent,
      deposit_exempt, notes, updated_at
    ) VALUES (
      trim(p_row ->> 'full_name'),
      trim(p_row ->> 'document_id'),
      trim(p_row ->> 'phone'),
      NULLIF(trim(COALESCE(p_row ->> 'email', '')), ''),
      COALESCE(NULLIF(trim(p_row ->> 'address'), ''), 'Ciudad del Este'),
      COALESCE(NULLIF(trim(p_row ->> 'city_country'), ''), 'Paraguay'),
      NULLIF(trim(COALESCE(p_row ->> 'driver_license_number', '')), ''),
      NULLIF(trim(COALESCE(p_row ->> 'driver_license_expiry', '')), '')::date,
      COALESCE(NULLIF(trim(p_row ->> 'tier'), ''), 'Frecuente'),
      LEAST(50, GREATEST(0, COALESCE((p_row ->> 'discount_percent')::numeric, 0))),
      COALESCE((p_row ->> 'deposit_exempt')::boolean, FALSE),
      NULLIF(trim(COALESCE(p_row ->> 'notes', '')), ''),
      NOW()
    )
    RETURNING * INTO v_saved;
  END IF;

  RETURN to_jsonb(v_saved);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_expense(p_token TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id UUID;
  v_saved public.expenses%ROWTYPE;
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  v_id := NULLIF(trim(COALESCE(p_row ->> 'id', '')), '')::uuid;

  IF v_id IS NOT NULL THEN
    UPDATE public.expenses
    SET
      vehicle_id = CASE WHEN p_row ? 'vehicle_id' THEN NULLIF(trim(COALESCE(p_row ->> 'vehicle_id', '')), '') ELSE vehicle_id END,
      vehicle_name = CASE WHEN p_row ? 'vehicle_name' THEN p_row ->> 'vehicle_name' ELSE vehicle_name END,
      descripcion = CASE WHEN p_row ? 'descripcion' THEN trim(p_row ->> 'descripcion') ELSE descripcion END,
      monto = CASE WHEN p_row ? 'monto' THEN GREATEST(0, (p_row ->> 'monto')::numeric) ELSE monto END,
      moneda = CASE WHEN p_row ? 'moneda' THEN (CASE WHEN (p_row ->> 'moneda') = 'PYG' THEN 'PYG' ELSE 'BRL' END) ELSE moneda END,
      categoria = CASE WHEN p_row ? 'categoria' THEN p_row ->> 'categoria' ELSE categoria END,
      fecha = CASE WHEN p_row ? 'fecha' THEN (p_row ->> 'fecha')::date ELSE fecha END
    WHERE id = v_id
    RETURNING * INTO v_saved;
  ELSE
    INSERT INTO public.expenses (
      vehicle_id, vehicle_name, descripcion, monto, moneda, categoria, fecha
    ) VALUES (
      NULLIF(trim(COALESCE(p_row ->> 'vehicle_id', '')), ''),
      COALESCE(NULLIF(trim(p_row ->> 'vehicle_name'), ''), 'General Flota'),
      trim(p_row ->> 'descripcion'),
      GREATEST(0, COALESCE((p_row ->> 'monto')::numeric, 0)),
      CASE WHEN (p_row ->> 'moneda') = 'PYG' THEN 'PYG' ELSE 'BRL' END,
      p_row ->> 'categoria',
      COALESCE(NULLIF(trim(COALESCE(p_row ->> 'fecha', '')), '')::date, CURRENT_DATE)
    )
    RETURNING * INTO v_saved;
  END IF;

  RETURN to_jsonb(v_saved);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_maintenance_log(p_token TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id UUID;
  v_saved public.maintenance_logs%ROWTYPE;
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  v_id := NULLIF(trim(COALESCE(p_row ->> 'id', '')), '')::uuid;

  IF v_id IS NOT NULL THEN
    UPDATE public.maintenance_logs
    SET
      vehicle_id = CASE WHEN p_row ? 'vehicle_id' THEN p_row ->> 'vehicle_id' ELSE vehicle_id END,
      vehicle_name = CASE WHEN p_row ? 'vehicle_name' THEN p_row ->> 'vehicle_name' ELSE vehicle_name END,
      tipo = CASE WHEN p_row ? 'tipo' THEN p_row ->> 'tipo' ELSE tipo END,
      fecha = CASE WHEN p_row ? 'fecha' THEN (p_row ->> 'fecha')::date ELSE fecha END,
      kilometraje = CASE WHEN p_row ? 'kilometraje' THEN GREATEST(0, (p_row ->> 'kilometraje')::integer) ELSE kilometraje END,
      proximo_service_km = CASE WHEN p_row ? 'proximo_service_km' THEN NULLIF(trim(COALESCE(p_row ->> 'proximo_service_km', '')), '')::integer ELSE proximo_service_km END,
      proxima_fecha = CASE WHEN p_row ? 'proxima_fecha' THEN NULLIF(trim(COALESCE(p_row ->> 'proxima_fecha', '')), '')::date ELSE proxima_fecha END,
      taller = CASE WHEN p_row ? 'taller' THEN NULLIF(trim(COALESCE(p_row ->> 'taller', '')), '') ELSE taller END,
      descripcion = CASE WHEN p_row ? 'descripcion' THEN trim(p_row ->> 'descripcion') ELSE descripcion END,
      costo_brl = CASE WHEN p_row ? 'costo_brl' THEN GREATEST(0, (p_row ->> 'costo_brl')::numeric) ELSE costo_brl END
    WHERE id = v_id
    RETURNING * INTO v_saved;
  ELSE
    INSERT INTO public.maintenance_logs (
      vehicle_id, vehicle_name, tipo, fecha, kilometraje,
      proximo_service_km, proxima_fecha, taller, descripcion, costo_brl
    ) VALUES (
      p_row ->> 'vehicle_id',
      p_row ->> 'vehicle_name',
      p_row ->> 'tipo',
      COALESCE(NULLIF(trim(COALESCE(p_row ->> 'fecha', '')), '')::date, CURRENT_DATE),
      GREATEST(0, COALESCE((p_row ->> 'kilometraje')::integer, 0)),
      NULLIF(trim(COALESCE(p_row ->> 'proximo_service_km', '')), '')::integer,
      NULLIF(trim(COALESCE(p_row ->> 'proxima_fecha', '')), '')::date,
      NULLIF(trim(COALESCE(p_row ->> 'taller', '')), ''),
      trim(p_row ->> 'descripcion'),
      GREATEST(0, COALESCE((p_row ->> 'costo_brl')::numeric, 0))
    )
    RETURNING * INTO v_saved;

    UPDATE public.vehicles
    SET
      kilometraje_actual = GREATEST(kilometraje_actual, v_saved.kilometraje),
      proximo_service_km = COALESCE(v_saved.proximo_service_km, proximo_service_km),
      proximo_mantenimiento = COALESCE(v_saved.proxima_fecha, proximo_mantenimiento),
      updated_at = NOW()
    WHERE id = v_saved.vehicle_id;

    IF COALESCE((p_row ->> 'sync_expense')::boolean, FALSE) AND v_saved.costo_brl > 0 THEN
      INSERT INTO public.expenses (
        vehicle_id, vehicle_name, descripcion, monto, moneda, categoria, fecha
      ) VALUES (
        v_saved.vehicle_id,
        v_saved.vehicle_name,
        '[' || v_saved.tipo || '] ' || v_saved.descripcion,
        v_saved.costo_brl,
        'BRL',
        CASE WHEN v_saved.tipo = 'Neumáticos' THEN 'Neumáticos' ELSE 'Mantenimiento' END,
        v_saved.fecha
      );
    END IF;
  END IF;

  RETURN to_jsonb(v_saved);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_row(p_token TEXT, p_entity TEXT, p_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Sesión expirada o no autorizada.' USING ERRCODE = '42501';
  END IF;

  CASE p_entity
    WHEN 'reservations' THEN DELETE FROM public.reservations WHERE id = p_id::uuid;
    WHEN 'vehicles' THEN DELETE FROM public.vehicles WHERE id = p_id;
    WHEN 'clientes_fijos' THEN DELETE FROM public.clientes_fijos WHERE id = p_id::uuid;
    WHEN 'expenses' THEN DELETE FROM public.expenses WHERE id = p_id::uuid;
    WHEN 'maintenance_logs' THEN DELETE FROM public.maintenance_logs WHERE id = p_id::uuid;
    ELSE RAISE EXCEPTION 'Entidad no permitida.' USING ERRCODE = '42501';
  END CASE;
END;
$$;

-- Permisos explícitos para funciones PIN y RPCs administrativos
REVOKE ALL ON FUNCTION public.verify_admin_session(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_admin_pin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_admin_pin(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.login_admin_pin(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_admin_session(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.logout_admin_pin(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_get_overview(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_save_setting(TEXT, TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_create_reservation(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_update_reservation(TEXT, UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_upsert_vehicle(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_vehicle_estado(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_save_fixed_client(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_save_expense(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_save_maintenance_log(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_delete_row(TEXT, TEXT, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.has_admin_pin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_admin_pin(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_admin_pin(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_admin_session(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.logout_admin_pin(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_overview(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_setting(TEXT, TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_reservation(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_reservation(TEXT, UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_vehicle(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_vehicle_estado(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_fixed_client(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_expense(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_maintenance_log(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_row(TEXT, TEXT, TEXT) TO anon, authenticated;
