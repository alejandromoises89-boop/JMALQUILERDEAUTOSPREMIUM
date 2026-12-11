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
