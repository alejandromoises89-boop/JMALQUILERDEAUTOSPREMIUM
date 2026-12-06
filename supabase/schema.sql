-- JM Alquiler | Supabase PostgreSQL Schema
-- Ejecutar este script en el SQL Editor de tu proyecto Supabase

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

-- 6. CONFIGURACIÓN INTERNA (Hash de administrador cuando no se usa ADMIN_PASSCODE env)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. SEMILLA INICIAL DE LA FLOTA (manteniendo unidades y fotos originales)
INSERT INTO public.vehicles (
  id, nombre, precio, img, estado, placa, color, transmision, pasajeros,
  consumo, motor, combustible, traccion, potencia, tanque, maletero, seguridad,
  dimensiones, kilometraje_actual, proximo_service_km, proximo_mantenimiento, vencimiento_seguro
) VALUES
(
  '1', 'Hyundai Tucson 2012', 260.00,
  'https://i.ibb.co/rGJHxvbm/Tucson-sin-fondo.png',
  'Disponible', 'AAVI502', 'Blanco Marfil', 'Automática H-Matic 6 Vel.', 5,
  'Ciudad: 10 km/l | Ruta: 14 km/l', '2.0 CRDi VGT (Diesel)', 'Diesel', '4x2 Delantera (FWD)',
  '184 CV @ 4000 rpm / 392 Nm Torque', '58 Litros', '591 L (1436 L abatido)',
  '["6 Airbags (Front/Lat/Cortina)", "Frenos ABS + EBD", "Control de Estabilidad (ESP)", "Asistente en Pendientes (HAC)", "Estructura de Acero AHSS"]'::jsonb,
  '4.41m (L) x 1.82m (A) x 1.65m (H)', 118500, 125000, '2026-12-30', '2027-03-20'
),
(
  '2', 'Toyota Vitz 2012', 195.00,
  'https://i.ibb.co/Y7ZHY8kX/pngegg.png',
  'Disponible', 'AAVP719', 'Blanco Perla', 'Automática Super CVT-i', 5,
  'Ciudad: 14 km/l | Ruta: 18 km/l', '1.3 Dual VVT-i (1NR-FE)', 'Nafta', 'Delantera',
  '99 CV @ 6000 rpm', '42 Litros', '286 Litros',
  '["Doble Airbag SRS", "Frenos ABS con BA", "Carrocería GOA (Absorción Impactos)", "Anclajes ISOFIX", "Cierre Centralizado"]'::jsonb,
  '3.88m (L) x 1.69m (A) x 1.50m (H)', 94200, 100000, '2027-01-15', '2027-04-10'
),
(
  '3', 'Toyota Vitz RS 2012', 195.00,
  'https://i.ibb.co/rKFwJNZg/2014-toyota-yaris-hatchback-2014-toyota-yaris-2018-toyota-yaris-toyota-yaris-yaris-toyota-vitz-fuel.png',
  'Disponible', 'AAOR725', 'Negro Obsidiana', 'Secuencial 7 Vel. (Paddle Shift)', 5,
  'Ciudad: 11 km/l | Ruta: 15 km/l', '1.5 VVT-i RS (1NZ-FE)', 'Nafta', 'Delantera Sport',
  '110 CV @ 6000 rpm / 141 Nm', '42 Litros', '286 Litros',
  '["Frenos a Disco en 4 Ruedas", "Faros de Xenón HID", "Suspensión Deportiva RS", "8 Airbags", "Control de Tracción (TRC)"]'::jsonb,
  '3.93m (L) x 1.69m (A) x 1.51m (H)', 88400, 95000, '2027-01-20', '2027-05-15'
),
(
  '4', 'Toyota Voxy 2011', 240.00,
  'https://i.ibb.co/VpSpSJ9Q/voxy.png',
  'Disponible', 'AAUG465', 'Gris Platino', 'Automática CVT 7 Vel.', 7,
  'Ciudad: 9 km/l | Ruta: 13 km/l', '2.0 Valvematic (3ZR-FAE)', 'Nafta', 'Delantera',
  '158 CV @ 6200 rpm', '60 Litros', 'Modulable (3ra fila abatible)',
  '["Puertas Laterales Eléctricas", "Cámara de Reversa HD", "Sensores de Estacionamiento", "Climatizador Dual-Zone", "Faros Antiniebla"]'::jsonb,
  '4.59m (L) x 1.69m (A) x 1.85m (H)', 132000, 138000, '2026-12-22', '2027-02-25'
)
ON CONFLICT (id) DO NOTHING;

-- 8. MIGRACIÓN IDEMPOTENTE SI EXISTÍA LA TABLA ANTERIOR fixed_clients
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
END $$;
