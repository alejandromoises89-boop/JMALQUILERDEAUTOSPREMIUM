import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { INITIAL_FLEET } from '../constants';
import type {
  AppData,
  Expense,
  FixedClient,
  MaintenanceLog,
  PublicBlockedRange,
  PublicCatalogData,
  Reservation,
  SmsOverviewResponse,
  SmsReminderLog,
  SmsReminderSettings,
  SmsUpcomingPickup,
  Vehicle,
  VehicleStatus,
  VehicleStatusMode,
} from '../types';
import { calculateRentalDays, datesOverlap } from '../utils/dateUtils';

const DEFAULT_SMS_SETTINGS: SmsReminderSettings = {
  enabled: true,
  hoursBefore: 24,
  defaultCountryCode: '+595',
  template:
    'Hola {cliente}, te recordamos tu retiro en JM Alquiler el {fecha} a las {hora} hs. Vehículo: {auto} (Placa {placa}). Sede Ciudad del Este. ¡Te esperamos!',
};

interface CabinGalleryEntry {
  rearImg?: string;
  trunkImg?: string;
}

interface StatusOverrideEntry {
  mode: VehicleStatusMode;
  estado?: VehicleStatus;
}

let cachedClient: SupabaseClient | null = null;
let configAttempted = false;
let configProblem: string | null = null;
let adminSessionToken: string | null = null;

function normalizeSupabaseUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(cleaned) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function isServiceRoleKey(key: string): boolean {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) return true;
  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded = JSON.parse(atob(padded));
    return decoded?.role === 'service_role';
  } catch {
    return false;
  }
}

function initClient(rawUrl?: string, rawKey?: string): SupabaseClient | null {
  const url = normalizeSupabaseUrl(rawUrl);
  const key = (rawKey || '').trim();
  if (!url || !key) return null;
  if (isServiceRoleKey(key)) {
    configProblem =
      'No uses la clave secreta service_role en el navegador. Configura únicamente la clave pública anon (VITE_SUPABASE_ANON_KEY).';
    return null;
  }
  configProblem = null;
  cachedClient = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}

// Attempt eager initialization from Vite build-time env vars (GitHub Pages / Vite)
const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const envAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
if (envUrl && envAnonKey) {
  configAttempted = true;
  initClient(envUrl, envAnonKey);
}

async function resolveSupabase(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  if (configAttempted) return null;
  configAttempted = true;

  // Optional local dev runtime lookup (returns only public SUPABASE_URL + SUPABASE_ANON_KEY if present)
  if (typeof window !== 'undefined' && !window.location.hostname.endsWith('github.io')) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2000) : null;
    try {
      const res = await fetch('/api/public/config', {
        signal: controller ? controller.signal : undefined,
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const cfg = (await res.json()) as { supabaseUrl?: string; supabaseAnonKey?: string };
        return initClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      }
    } catch {
      // Static host or local dev without env config
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return null;
}

async function requireSupabase(): Promise<SupabaseClient> {
  const sb = await resolveSupabase();
  if (!sb) {
    throw new Error(
      configProblem ||
        'Falta conectar Supabase. Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.'
    );
  }
  return sb;
}

function translateDbError(error: any, fallback: string): Error {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  if (code === '23P01' || /no_overlapping_vehicle_reservations/i.test(msg)) {
    return new Error('Las fechas elegidas ya están reservadas para este vehículo. Elige otro rango.');
  }
  if (code === '23505') {
    if (/placa/i.test(msg)) return new Error('Ya existe un vehículo registrado con esa placa.');
    if (/document_id/i.test(msg)) return new Error('Ya existe un cliente fijo con ese CI / RUC.');
    return new Error('Ya existe un registro duplicado en Supabase.');
  }
  if (code === '23503') {
    return new Error('No se puede eliminar este registro porque tiene reservas o datos asociados.');
  }
  if (code === '42501' || /row-level security/i.test(msg)) {
    return new Error('Acceso denegado. Inicia sesión con tu cuenta de administrador autorizada.');
  }
  if (code === 'PGRST202' || code === '42883' || /Could not find the function/i.test(msg)) {
    return new Error(
      'Falta ejecutar el script actualizado supabase/schema.sql en el SQL Editor de Supabase.'
    );
  }
  return new Error(msg || fallback);
}

function sanitizeImageRef(raw?: string | null): string | undefined {
  const s = String(raw || '').trim();
  if (!s) return undefined;
  if (
    s.startsWith('/') ||
    s.startsWith('./') ||
    /^https?:\/\//i.test(s) ||
    /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(s)
  ) {
    return s;
  }
  return undefined;
}

function getTodayParaguayYmd(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Asuncion',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function resolveEffectiveVehicleStatus(
  vehicleId: string,
  vehicleName: string,
  dbEstado: string,
  reservations: { vehicleId: string; auto?: string; inicio: string; fin: string; status: string }[],
  statusOverrides: Record<string, StatusOverrideEntry>,
  todayYmd: string
): { estado: VehicleStatus; statusMode: VehicleStatusMode } {
  const override = statusOverrides[vehicleId];
  if (override?.mode === 'manual' && override.estado) {
    return { estado: override.estado, statusMode: 'manual' };
  }
  if (dbEstado === 'En Taller') {
    return { estado: 'En Taller', statusMode: 'auto' };
  }
  const hasActiveRentalToday = reservations.some(
    (r) =>
      r.status !== 'Cancelada' &&
      r.status !== 'Completada' &&
      (r.vehicleId ? r.vehicleId === vehicleId : Boolean(r.auto && r.auto === vehicleName)) &&
      (r.status === 'En Curso' || (r.inicio <= todayYmd && r.fin >= todayYmd))
  );
  if (hasActiveRentalToday) {
    return { estado: 'Alquilado', statusMode: 'auto' };
  }
  return { estado: 'Disponible', statusMode: 'auto' };
}

function mapVehicleFromDb(
  row: any,
  interiorPhotoMap: Record<string, string>,
  cabinGalleryMap: Record<string, CabinGalleryEntry>,
  reservations: { vehicleId: string; auto?: string; inicio: string; fin: string; status: string }[],
  statusOverrides: Record<string, StatusOverrideEntry>,
  todayYmd: string
): Vehicle {
  const id = String(row.id);
  const fallback = INITIAL_FLEET.find((v) => v.id === id);
  const rawInterior = sanitizeImageRef(interiorPhotoMap[id]);
  const customInterior =
    rawInterior &&
    !rawInterior.endsWith('/vehicles/tucson-interior.jpg') &&
    !rawInterior.endsWith('/vehicles/vitz-interior.jpg')
      ? rawInterior
      : undefined;
  const gallery = cabinGalleryMap[id];
  const resolved = resolveEffectiveVehicleStatus(
    id,
    row.nombre,
    row.estado,
    reservations,
    statusOverrides,
    todayYmd
  );

  return {
    id,
    nombre: row.nombre,
    precio: Number(row.precio),
    img: row.img || fallback?.img || '/vehicles/tucson-ext.jpg',
    interiorImg: customInterior,
    rearImg: sanitizeImageRef(gallery?.rearImg),
    trunkImg: sanitizeImageRef(gallery?.trunkImg),
    estado: resolved.estado,
    statusMode: resolved.statusMode,
    placa: row.placa,
    color: row.color,
    transmision: row.transmision,
    pasajeros: Number(row.pasajeros || 5),
    consumo: row.consumo,
    motor: row.motor,
    combustible: row.combustible,
    traccion: row.traccion,
    potencia: row.potencia || undefined,
    tanque: row.tanque || undefined,
    maletero: row.maletero || undefined,
    seguridad: Array.isArray(row.seguridad) ? row.seguridad : fallback?.seguridad || [],
    dimensiones: row.dimensiones || undefined,
    kilometrajeActual: Number(row.kilometraje_actual ?? fallback?.kilometrajeActual ?? 0),
    proximoServiceKm: Number(row.proximo_service_km ?? fallback?.proximoServiceKm ?? 0),
    proximoMantenimiento: row.proximo_mantenimiento || undefined,
    vencimientoSeguro: row.vencimiento_seguro || undefined,
    vencimientoHabilitacion: row.vencimiento_habilitacion || undefined,
    vencimientoCartaVerde: row.vencimiento_carta_verde || undefined,
    vencimientoCuota: row.vencimiento_cuota || undefined,
    notasMecanicas: row.notas_mecanicas || undefined,
  };
}

function mapReservationFromDb(row: any): Reservation {
  return {
    id: String(row.id),
    vehicleId: String(row.vehicle_id),
    auto: row.vehicle_name || row.auto || '',
    clientId: row.client_id || null,
    cliente: row.cliente,
    ci: row.ci,
    celular: row.celular,
    direccion: row.direccion || '',
    inicio: row.inicio,
    fin: row.fin,
    horaInicio: row.hora_inicio || '09:00',
    horaFin: row.hora_fin || '09:00',
    dias: Number(row.dias || 1),
    tarifaDiariaBrl: Number(row.tarifa_diaria_brl || 0),
    descuentoPorcentaje: Number(row.descuento_porcentaje || 0),
    subtotalBrl: Number(row.subtotal_brl || 0),
    cargosExtraBrl: Number(row.cargos_extra_brl || 0),
    total: Number(row.total || 0),
    reservaMonto: Number(row.reserva_monto || 0),
    pagado: Number(row.pagado || 0),
    depositoBrl: Number(row.deposito_brl || 0),
    depositoEstado: row.deposito_estado || 'Pendiente',
    status: row.status || 'Pendiente',
    metodoPago: row.metodo_pago || 'PIX',
    signature: row.signature || undefined,
    comprobante: row.comprobante || undefined,
    kmSalida: row.km_salida ?? null,
    kmRetorno: row.km_retorno ?? null,
    combustibleSalida: row.combustible_salida || undefined,
    combustibleRetorno: row.combustible_retorno || undefined,
    checklistEntrega: row.checklist_entrega || null,
    checklistRetorno: row.checklist_retorno || null,
    notas: row.notas || undefined,
    fechaRegistro: row.fecha_registro || new Date().toISOString(),
  };
}

function mapClientFromDb(
  row: any,
  stats?: { totalRentals: number; totalSpentBrl: number }
): FixedClient {
  return {
    id: String(row.id),
    fullName: row.full_name,
    documentId: row.document_id,
    phone: row.phone,
    email: row.email || '',
    address: row.address || 'Ciudad del Este',
    cityCountry: row.city_country || 'Paraguay',
    driverLicenseNumber: row.driver_license_number || '',
    driverLicenseExpiry: row.driver_license_expiry || '',
    tier: row.tier || 'Frecuente',
    discountPercent: Number(row.discount_percent ?? 5),
    depositExempt: Boolean(row.deposit_exempt),
    notes: row.notes || '',
    totalRentals: stats?.totalRentals ?? 0,
    totalSpentBrl: stats?.totalSpentBrl ?? 0,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapExpenseFromDb(row: any): Expense {
  return {
    id: String(row.id),
    vehicleId: row.vehicle_id || null,
    vehicleName: row.vehicle_name || 'General Flota',
    descripcion: row.descripcion,
    monto: Number(row.monto || 0),
    moneda: row.moneda === 'PYG' ? 'PYG' : 'BRL',
    fecha: row.fecha,
    categoria: row.categoria || 'Otro',
  };
}

function mapMaintenanceFromDb(row: any): MaintenanceLog {
  return {
    id: String(row.id),
    vehicleId: String(row.vehicle_id),
    vehicleName: row.vehicle_name,
    tipo: row.tipo,
    fecha: row.fecha,
    kilometraje: Number(row.kilometraje || 0),
    proximoServiceKm: row.proximo_service_km ?? null,
    proximaFecha: row.proxima_fecha ?? null,
    taller: row.taller || '',
    descripcion: row.descripcion,
    costoBrl: Number(row.costo_brl || 0),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

interface AdminOverviewRaw {
  vehicles: any[];
  reservations: any[];
  clientes_fijos: any[];
  expenses: any[];
  maintenance_logs: any[];
  settings: Record<string, any>;
}

function handleAdminRpcError(error: any, fallback: string): Error {
  if (String(error?.code || '') === '42501') {
    adminSessionToken = null;
  }
  return translateDbError(error, fallback);
}

async function requireAdminContext(): Promise<{ sb: SupabaseClient; token: string }> {
  const sb = await requireSupabase();
  if (!adminSessionToken) {
    throw new Error('Sesión expirada. Ingresa tu código PIN nuevamente.');
  }
  return { sb, token: adminSessionToken };
}

async function fetchAdminOverviewRaw(sb: SupabaseClient, token: string): Promise<AdminOverviewRaw> {
  const { data, error } = await sb.rpc('admin_get_overview', { p_token: token });
  if (error || !data) {
    throw handleAdminRpcError(error, 'No se pudieron cargar los datos administrativos.');
  }
  const raw = data as Partial<AdminOverviewRaw>;
  return {
    vehicles: Array.isArray(raw.vehicles) ? raw.vehicles : [],
    reservations: Array.isArray(raw.reservations) ? raw.reservations : [],
    clientes_fijos: Array.isArray(raw.clientes_fijos) ? raw.clientes_fijos : [],
    expenses: Array.isArray(raw.expenses) ? raw.expenses : [],
    maintenance_logs: Array.isArray(raw.maintenance_logs) ? raw.maintenance_logs : [],
    settings: raw.settings && typeof raw.settings === 'object' ? raw.settings : {},
  };
}

async function saveAdminSetting(
  sb: SupabaseClient,
  token: string,
  key: string,
  value: unknown
): Promise<void> {
  const { error } = await sb.rpc('admin_save_setting', {
    p_token: token,
    p_key: key,
    p_value: value ?? {},
  });
  if (error) throw handleAdminRpcError(error, 'Error guardando configuración en Supabase.');
}

function normalizePhoneE164(raw: string, defaultCountryCode: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const cc = (defaultCountryCode || '+595').replace(/[^\d]/g, '') || '595';
  let digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return null;
  if (trimmed.startsWith('+')) {
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.startsWith('0')) {
    digits = cc + digits.slice(1);
  } else if (!digits.startsWith(cc) && digits.length <= 9) {
    digits = cc + digits;
  }
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

function renderSmsTemplate(
  template: string,
  vars: { cliente: string; auto: string; placa: string; fecha: string; hora: string }
): string {
  return (template || DEFAULT_SMS_SETTINGS.template)
    .replace(/\{cliente\}/g, vars.cliente)
    .replace(/\{auto\}/g, vars.auto)
    .replace(/\{placa\}/g, vars.placa)
    .replace(/\{fecha\}/g, vars.fecha)
    .replace(/\{hora\}/g, vars.hora);
}

function computeHoursUntilPickup(inicioYmd: string, horaInicio = '09:00'): number {
  const [y, m, d] = inicioYmd.split('-').map(Number);
  const [hh, mm] = (horaInicio || '09:00').split(':').map((n) => Number(n) || 0);
  if (!y || !m || !d) return 9999;
  // Paraguay UTC-3
  const pickupUtcMs = Date.UTC(y, m - 1, d, hh + 3, mm, 0);
  return (pickupUtcMs - Date.now()) / (1000 * 60 * 60);
}

function normalizeDoc(ci: string): string {
  return String(ci || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function makeCodedError(message: string, code: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function isMissingRpcError(error: any): boolean {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist/i.test(msg)
  );
}

export const apiService = {
  isConfigured(): boolean {
    return Boolean(cachedClient);
  },

  isStaticMode(): boolean {
    return !cachedClient;
  },

  getConfigProblem(): string | null {
    return configProblem;
  },

  async hasActiveSession(): Promise<boolean> {
    if (!adminSessionToken) return false;
    const sb = await resolveSupabase();
    if (!sb) return false;
    try {
      const { data, error } = await sb.rpc('validate_admin_session', {
        p_token: adminSessionToken,
      });
      if (error || !data) {
        adminSessionToken = null;
        return false;
      }
      return true;
    } catch {
      return false;
    }
  },

  async getPublicCatalog(): Promise<PublicCatalogData> {
    const sb = await resolveSupabase();
    if (!sb) {
      return { fleet: INITIAL_FLEET, occupiedRanges: [], storageBackend: 'local' };
    }
    try {
      const [vehiclesRes, rangesRes, mediaRes] = await Promise.all([
        sb.from('vehicles').select('*').order('id', { ascending: true }),
        sb.rpc('get_public_occupied_ranges'),
        sb.rpc('get_public_vehicle_media'),
      ]);

      if (vehiclesRes.error || !Array.isArray(vehiclesRes.data) || vehiclesRes.data.length === 0) {
        return { fleet: INITIAL_FLEET, occupiedRanges: [], storageBackend: 'local' };
      }

      const occupiedRanges: PublicBlockedRange[] = Array.isArray(rangesRes.data)
        ? rangesRes.data.map((r: any) => ({
            id: String(r.id),
            vehicleId: String(r.vehicle_id),
            auto: r.auto || '',
            inicio: r.inicio,
            fin: r.fin,
            status: r.status || 'Pendiente',
          }))
        : [];

      const mediaMap: Record<string, any> = {};
      if (Array.isArray(mediaRes.data)) {
        mediaRes.data.forEach((row: any) => {
          mediaMap[String(row.key)] = row.value;
        });
      }

      const todayYmd = getTodayParaguayYmd();
      const fleet = vehiclesRes.data.map((row: any) =>
        mapVehicleFromDb(
          row,
          mediaMap.vehicle_interior_photos || {},
          mediaMap.vehicle_cabin_gallery || {},
          occupiedRanges,
          mediaMap.vehicle_status_overrides || {},
          todayYmd
        )
      );

      return { fleet, occupiedRanges, storageBackend: 'supabase' };
    } catch {
      return { fleet: INITIAL_FLEET, occupiedRanges: [], storageBackend: 'local' };
    }
  },

  async lookupClientBenefit(ci: string): Promise<{
    found: boolean;
    firstName?: string;
    tier?: FixedClient['tier'];
    discountPercent?: number;
    depositExempt?: boolean;
  }> {
    const sb = await resolveSupabase();
    if (!sb || normalizeDoc(ci).length < 4) return { found: false };
    const { data, error } = await sb.rpc('lookup_client_benefit', { p_ci: ci.trim() });
    if (error || !data) return { found: false };
    return data as {
      found: boolean;
      firstName?: string;
      tier?: FixedClient['tier'];
      discountPercent?: number;
      depositExempt?: boolean;
    };
  },

  async createPublicReservation(payload: {
    vehicleId: string;
    cliente: string;
    ci: string;
    celular: string;
    direccion?: string;
    inicio: string;
    fin: string;
    horaInicio: string;
    horaFin: string;
    metodoPago: Reservation['metodoPago'];
    signature: string;
    comprobante?: string;
    notas?: string;
  }): Promise<Reservation> {
    const sb = await requireSupabase();
    const { data, error } = await sb.rpc('create_public_reservation', {
      p_vehicle_id: payload.vehicleId,
      p_cliente: payload.cliente.trim(),
      p_ci: payload.ci.trim(),
      p_celular: payload.celular.trim(),
      p_inicio: payload.inicio,
      p_fin: payload.fin,
      p_direccion: payload.direccion?.trim() || 'Paraguay / Brasil',
      p_hora_inicio: payload.horaInicio || '09:00',
      p_hora_fin: payload.horaFin || '09:00',
      p_metodo_pago: payload.metodoPago || 'PIX',
      p_signature: payload.signature || null,
      p_comprobante: payload.comprobante || null,
      p_notas: payload.notas?.trim() || null,
    });
    if (error) throw translateDbError(error, 'No se pudo registrar la reserva.');
    return mapReservationFromDb(data);
  },

  // --- ADMIN AUTH (SUPABASE PIN BCRYPT + IN-MEMORY SESSION TOKEN) ---
  async getAuthStatus(): Promise<{
    mode: 'claimed' | 'unclaimed' | 'schema_missing' | 'unconfigured';
    configured: boolean;
  }> {
    const sb = await resolveSupabase();
    if (!sb) return { mode: 'unconfigured', configured: false };
    const { data, error } = await sb.rpc('has_admin_pin');
    if (error) {
      if (isMissingRpcError(error)) {
        return { mode: 'schema_missing', configured: true };
      }
      throw translateDbError(error, 'No se pudo comprobar el estado del acceso en Supabase.');
    }
    return { mode: data ? 'claimed' : 'unclaimed', configured: true };
  },

  async claimAdminPin(pin: string): Promise<void> {
    const sb = await requireSupabase();
    const cleanPin = pin.trim();
    if (cleanPin.length < 4 || cleanPin.length > 64) {
      throw new Error('El PIN debe tener entre 4 y 64 dígitos o caracteres.');
    }
    const { data, error } = await sb.rpc('claim_admin_pin', { p_pin: cleanPin });
    if (error) throw translateDbError(error, 'No se pudo registrar el PIN de administrador.');
    const result = data as { ok?: boolean; token?: string; claimed?: boolean; error?: string } | null;
    if (!result?.ok || !result.token) {
      if (result?.claimed) {
        throw makeCodedError(
          result.error || 'El PIN de administrador ya fue activado.',
          'CLAIMED'
        );
      }
      throw new Error(result?.error || 'No se pudo registrar el PIN de administrador.');
    }
    adminSessionToken = result.token;
  },

  async loginAdminPin(pin: string): Promise<void> {
    const sb = await requireSupabase();
    const cleanPin = pin.trim();
    if (!cleanPin) {
      throw new Error('Ingresa tu código PIN de administrador.');
    }
    const { data, error } = await sb.rpc('login_admin_pin', { p_pin: cleanPin });
    if (error) throw translateDbError(error, 'No se pudo verificar el PIN.');
    const result = data as {
      ok?: boolean;
      token?: string;
      unclaimed?: boolean;
      error?: string;
    } | null;
    if (!result?.ok || !result.token) {
      if (result?.unclaimed) {
        throw makeCodedError(
          result.error || 'Aún no se configuró un PIN de administrador.',
          'UNCLAIMED'
        );
      }
      throw new Error(result?.error || 'PIN incorrecto.');
    }
    adminSessionToken = result.token;
  },

  async logoutAdmin(): Promise<void> {
    const token = adminSessionToken;
    adminSessionToken = null;
    if (!token) return;
    const sb = await resolveSupabase();
    if (sb) {
      await sb.rpc('logout_admin_pin', { p_token: token }).then(
        () => undefined,
        () => undefined
      );
    }
  },

  // --- ADMIN DATA (TOKEN-VERIFIED SUPABASE RPCs) ---
  async getAdminOverview(): Promise<AppData> {
    const { sb, token } = await requireAdminContext();
    const raw = await fetchAdminOverviewRaw(sb, token);

    const reservations = raw.reservations.map(mapReservationFromDb);
    const activeReservations = reservations.filter((r) => r.status !== 'Cancelada');
    const settingsMap = raw.settings || {};

    const todayYmd = getTodayParaguayYmd();
    const fleet = raw.vehicles.map((row: any) =>
      mapVehicleFromDb(
        row,
        settingsMap.vehicle_interior_photos || {},
        settingsMap.vehicle_cabin_gallery || {},
        reservations,
        settingsMap.vehicle_status_overrides || {},
        todayYmd
      )
    );

    const fixedClients = raw.clientes_fijos.map((row: any) => {
      const docNorm = normalizeDoc(row.document_id);
      const clientRentals = activeReservations.filter(
        (r) => r.clientId === row.id || (docNorm.length >= 4 && normalizeDoc(r.ci) === docNorm)
      );
      return mapClientFromDb(row, {
        totalRentals: clientRentals.length,
        totalSpentBrl: clientRentals.reduce((acc, r) => acc + Number(r.total || 0), 0),
      });
    });

    return {
      fleet,
      reservations,
      fixedClients,
      expenses: raw.expenses.map(mapExpenseFromDb),
      maintenanceLogs: raw.maintenance_logs.map(mapMaintenanceFromDb),
      storageBackend: 'supabase',
    };
  },

  async createAdminReservation(payload: {
    vehicleId: string;
    clientId?: string;
    cliente: string;
    ci: string;
    celular: string;
    direccion?: string;
    inicio: string;
    fin: string;
    horaInicio?: string;
    horaFin?: string;
    metodoPago: Reservation['metodoPago'];
    status: Reservation['status'];
    pagado: number;
    depositoBrl: number;
    depositoEstado: Reservation['depositoEstado'];
    overrideTotalBrl?: number;
    notas?: string;
  }): Promise<Reservation> {
    const { sb, token } = await requireAdminContext();
    if (payload.fin < payload.inicio) {
      throw new Error('La fecha de devolución no puede ser anterior al retiro.');
    }

    const row: Record<string, unknown> = {
      vehicle_id: payload.vehicleId,
      client_id: payload.clientId || null,
      cliente: payload.cliente.trim(),
      ci: (payload.ci || 'S/D').trim(),
      celular: (payload.celular || 'S/D').trim(),
      direccion: (payload.direccion || 'Ciudad del Este').trim(),
      inicio: payload.inicio,
      fin: payload.fin,
      hora_inicio: payload.horaInicio || '09:00',
      hora_fin: payload.horaFin || '09:00',
      metodo_pago: payload.metodoPago || 'Efectivo',
      status: payload.status || 'Confirmada',
      pagado: Math.max(0, Number(payload.pagado || 0)),
      deposito_brl: Math.max(0, Number(payload.depositoBrl || 0)),
      deposito_estado: payload.depositoEstado || 'Pendiente',
      notas: payload.notas?.trim() || null,
    };
    if (payload.overrideTotalBrl !== undefined && Number.isFinite(payload.overrideTotalBrl)) {
      row.override_total_brl = Math.max(0, Number(payload.overrideTotalBrl));
    }

    const { data, error } = await sb.rpc('admin_create_reservation', {
      p_token: token,
      p_row: row,
    });
    if (error) throw handleAdminRpcError(error, 'Error creando la reserva.');
    return mapReservationFromDb(data);
  },

  async updateReservation(id: string, patch: Partial<Reservation>): Promise<Reservation> {
    const { sb, token } = await requireAdminContext();
    const dbPatch: Record<string, unknown> = {};
    if (patch.vehicleId !== undefined) dbPatch.vehicle_id = patch.vehicleId;
    if (patch.auto !== undefined) dbPatch.vehicle_name = patch.auto;
    if (patch.cliente !== undefined) dbPatch.cliente = patch.cliente.trim();
    if (patch.ci !== undefined) dbPatch.ci = patch.ci.trim();
    if (patch.celular !== undefined) dbPatch.celular = patch.celular.trim();
    if (patch.direccion !== undefined) dbPatch.direccion = patch.direccion.trim();
    if (patch.inicio !== undefined) dbPatch.inicio = patch.inicio;
    if (patch.fin !== undefined) dbPatch.fin = patch.fin;
    if (patch.inicio && patch.fin) {
      if (patch.fin < patch.inicio) {
        throw new Error('La fecha de devolución no puede ser anterior al retiro.');
      }
      dbPatch.dias = calculateRentalDays(patch.inicio, patch.fin);
    }
    if (patch.horaInicio !== undefined) dbPatch.hora_inicio = patch.horaInicio;
    if (patch.horaFin !== undefined) dbPatch.hora_fin = patch.horaFin;
    if (patch.tarifaDiariaBrl !== undefined) dbPatch.tarifa_diaria_brl = Number(patch.tarifaDiariaBrl);
    if (patch.descuentoPorcentaje !== undefined) {
      dbPatch.descuento_porcentaje = Number(patch.descuentoPorcentaje);
    }
    if (patch.cargosExtraBrl !== undefined) dbPatch.cargos_extra_brl = Number(patch.cargosExtraBrl);
    if (patch.total !== undefined) dbPatch.total = Number(patch.total);
    if (patch.pagado !== undefined) dbPatch.pagado = Number(patch.pagado);
    if (patch.depositoBrl !== undefined) dbPatch.deposito_brl = Number(patch.depositoBrl);
    if (patch.depositoEstado !== undefined) dbPatch.deposito_estado = patch.depositoEstado;
    if (patch.metodoPago !== undefined) dbPatch.metodo_pago = patch.metodoPago;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.kmSalida !== undefined) dbPatch.km_salida = patch.kmSalida;
    if (patch.kmRetorno !== undefined) dbPatch.km_retorno = patch.kmRetorno;
    if (patch.combustibleSalida !== undefined) dbPatch.combustible_salida = patch.combustibleSalida;
    if (patch.combustibleRetorno !== undefined) dbPatch.combustible_retorno = patch.combustibleRetorno;
    if (patch.checklistEntrega !== undefined) dbPatch.checklist_entrega = patch.checklistEntrega;
    if (patch.checklistRetorno !== undefined) dbPatch.checklist_retorno = patch.checklistRetorno;
    if (patch.notas !== undefined) dbPatch.notas = patch.notas;

    const { data, error } = await sb.rpc('admin_update_reservation', {
      p_token: token,
      p_id: id,
      p_patch: dbPatch,
    });
    if (error) throw handleAdminRpcError(error, 'Error actualizando la reserva.');
    return mapReservationFromDb(data);
  },

  async deleteReservation(id: string): Promise<void> {
    const { sb, token } = await requireAdminContext();
    const { error } = await sb.rpc('admin_delete_row', {
      p_token: token,
      p_entity: 'reservations',
      p_id: id,
    });
    if (error) throw handleAdminRpcError(error, 'Error eliminando la reserva.');
  },

  async upsertVehicle(vehicle: Vehicle): Promise<Vehicle> {
    const { sb, token } = await requireAdminContext();
    const id = String(vehicle.id || crypto.randomUUID());
    const dbRow = {
      id,
      nombre: vehicle.nombre.trim(),
      precio: Number(vehicle.precio || 0),
      img: sanitizeImageRef(vehicle.img) || '/vehicles/tucson-ext.jpg',
      estado: vehicle.estado === 'En Taller' ? 'En Taller' : 'Disponible',
      placa: vehicle.placa.trim().toUpperCase(),
      color: vehicle.color.trim(),
      transmision: vehicle.transmision.trim(),
      pasajeros: Number(vehicle.pasajeros || 5),
      consumo: vehicle.consumo.trim(),
      motor: vehicle.motor.trim(),
      combustible: vehicle.combustible.trim(),
      traccion: vehicle.traccion.trim(),
      potencia: vehicle.potencia?.trim() || null,
      tanque: vehicle.tanque?.trim() || null,
      maletero: vehicle.maletero?.trim() || null,
      seguridad: Array.isArray(vehicle.seguridad) ? vehicle.seguridad : [],
      dimensiones: vehicle.dimensiones?.trim() || null,
      kilometraje_actual: Number(vehicle.kilometrajeActual || 0),
      proximo_service_km: Number(vehicle.proximoServiceKm || 0),
      proximo_mantenimiento: vehicle.proximoMantenimiento || null,
      vencimiento_seguro: vehicle.vencimientoSeguro || null,
      vencimiento_habilitacion: vehicle.vencimientoHabilitacion || null,
      vencimiento_carta_verde: vehicle.vencimientoCartaVerde || null,
      vencimiento_cuota: vehicle.vencimientoCuota || null,
      notas_mecanicas: vehicle.notasMecanicas?.trim() || null,
    };

    const { error } = await sb.rpc('admin_upsert_vehicle', {
      p_token: token,
      p_row: dbRow,
    });
    if (error) throw handleAdminRpcError(error, 'Error guardando la unidad.');

    const raw = await fetchAdminOverviewRaw(sb, token);
    const interiorMap: Record<string, string> = { ...(raw.settings.vehicle_interior_photos || {}) };
    const galleryMap: Record<string, CabinGalleryEntry> = {
      ...(raw.settings.vehicle_cabin_gallery || {}),
    };
    const statusMap: Record<string, StatusOverrideEntry> = {
      ...(raw.settings.vehicle_status_overrides || {}),
    };

    const cleanInt = sanitizeImageRef(vehicle.interiorImg);
    if (cleanInt) interiorMap[id] = cleanInt;
    else delete interiorMap[id];

    const cleanRear = sanitizeImageRef(vehicle.rearImg);
    const cleanTrunk = sanitizeImageRef(vehicle.trunkImg);
    if (cleanRear || cleanTrunk) {
      galleryMap[id] = {
        ...(cleanRear ? { rearImg: cleanRear } : {}),
        ...(cleanTrunk ? { trunkImg: cleanTrunk } : {}),
      };
    } else {
      delete galleryMap[id];
    }

    if (vehicle.statusMode === 'manual') {
      statusMap[id] = { mode: 'manual', estado: vehicle.estado };
    } else if (vehicle.statusMode === 'auto') {
      delete statusMap[id];
    }

    await Promise.all([
      saveAdminSetting(sb, token, 'vehicle_interior_photos', interiorMap),
      saveAdminSetting(sb, token, 'vehicle_cabin_gallery', galleryMap),
      saveAdminSetting(sb, token, 'vehicle_status_overrides', statusMap),
    ]);

    return { ...vehicle, id };
  },

  async setVehicleStatus(
    id: string,
    estado: VehicleStatus,
    mode: VehicleStatusMode = 'manual'
  ): Promise<Vehicle> {
    const { sb, token } = await requireAdminContext();
    const dbEstado = mode === 'auto' ? 'Disponible' : estado === 'En Taller' ? 'En Taller' : 'Disponible';
    const { data: row, error } = await sb.rpc('admin_set_vehicle_estado', {
      p_token: token,
      p_id: id,
      p_estado: dbEstado,
    });
    if (error || !row) {
      throw handleAdminRpcError(error, 'No se pudo actualizar el estado del vehículo.');
    }

    const raw = await fetchAdminOverviewRaw(sb, token);
    const statusMap: Record<string, StatusOverrideEntry> = {
      ...(raw.settings.vehicle_status_overrides || {}),
    };
    if (mode === 'manual') {
      statusMap[id] = { mode: 'manual', estado };
    } else {
      delete statusMap[id];
    }
    await saveAdminSetting(sb, token, 'vehicle_status_overrides', statusMap);

    const activeRes = raw.reservations
      .filter((r: any) => r.status !== 'Cancelada')
      .map((r: any) => ({
        vehicleId: String(r.vehicle_id),
        auto: r.vehicle_name,
        inicio: r.inicio,
        fin: r.fin,
        status: r.status,
      }));

    return mapVehicleFromDb(
      row,
      raw.settings.vehicle_interior_photos || {},
      raw.settings.vehicle_cabin_gallery || {},
      activeRes,
      statusMap,
      getTodayParaguayYmd()
    );
  },

  async deleteVehicle(id: string): Promise<void> {
    const { sb, token } = await requireAdminContext();
    const { error } = await sb.rpc('admin_delete_row', {
      p_token: token,
      p_entity: 'vehicles',
      p_id: id,
    });
    if (error) throw handleAdminRpcError(error, 'No se pudo eliminar la unidad.');
  },

  async saveFixedClient(
    client: Omit<FixedClient, 'id' | 'totalRentals' | 'totalSpentBrl' | 'createdAt'> & { id?: string }
  ): Promise<FixedClient> {
    const { sb, token } = await requireAdminContext();
    const payload = {
      id: client.id || null,
      full_name: client.fullName.trim(),
      document_id: client.documentId.trim(),
      phone: client.phone.trim(),
      email: client.email?.trim() || null,
      address: client.address?.trim() || 'Ciudad del Este',
      city_country: client.cityCountry?.trim() || 'Paraguay',
      driver_license_number: client.driverLicenseNumber?.trim() || null,
      driver_license_expiry: client.driverLicenseExpiry || null,
      tier: client.tier,
      discount_percent: Math.min(50, Math.max(0, Number(client.discountPercent || 0))),
      deposit_exempt: Boolean(client.depositExempt),
      notes: client.notes?.trim() || null,
    };

    const { data, error } = await sb.rpc('admin_save_fixed_client', {
      p_token: token,
      p_row: payload,
    });
    if (error) throw handleAdminRpcError(error, 'Error guardando cliente fijo.');
    return mapClientFromDb(data);
  },

  async deleteFixedClient(id: string): Promise<void> {
    const { sb, token } = await requireAdminContext();
    const { error } = await sb.rpc('admin_delete_row', {
      p_token: token,
      p_entity: 'clientes_fijos',
      p_id: id,
    });
    if (error) throw handleAdminRpcError(error, 'Error eliminando cliente fijo.');
  },

  async addExpense(expense: Omit<Expense, 'id'>): Promise<Expense> {
    const { sb, token } = await requireAdminContext();
    const { data, error } = await sb.rpc('admin_save_expense', {
      p_token: token,
      p_row: {
        vehicle_id: expense.vehicleId || null,
        vehicle_name: expense.vehicleName || 'General Flota',
        descripcion: expense.descripcion.trim(),
        monto: Math.max(0, Number(expense.monto || 0)),
        moneda: expense.moneda === 'PYG' ? 'PYG' : 'BRL',
        categoria: expense.categoria,
        fecha: expense.fecha || getTodayParaguayYmd(),
      },
    });
    if (error) throw handleAdminRpcError(error, 'Error registrando gasto.');
    return mapExpenseFromDb(data);
  },

  async updateExpense(id: string, patch: Partial<Expense>): Promise<Expense> {
    const { sb, token } = await requireAdminContext();
    const dbPatch: Record<string, unknown> = { id };
    if (patch.vehicleId !== undefined) dbPatch.vehicle_id = patch.vehicleId || null;
    if (patch.vehicleName !== undefined) dbPatch.vehicle_name = patch.vehicleName;
    if (patch.descripcion !== undefined) dbPatch.descripcion = patch.descripcion.trim();
    if (patch.monto !== undefined) dbPatch.monto = Math.max(0, Number(patch.monto));
    if (patch.moneda !== undefined) dbPatch.moneda = patch.moneda === 'PYG' ? 'PYG' : 'BRL';
    if (patch.categoria !== undefined) dbPatch.categoria = patch.categoria;
    if (patch.fecha !== undefined) dbPatch.fecha = patch.fecha;

    const { data, error } = await sb.rpc('admin_save_expense', {
      p_token: token,
      p_row: dbPatch,
    });
    if (error) throw handleAdminRpcError(error, 'Error actualizando gasto.');
    return mapExpenseFromDb(data);
  },

  async deleteExpense(id: string): Promise<void> {
    const { sb, token } = await requireAdminContext();
    const { error } = await sb.rpc('admin_delete_row', {
      p_token: token,
      p_entity: 'expenses',
      p_id: id,
    });
    if (error) throw handleAdminRpcError(error, 'Error eliminando gasto.');
  },

  async addMaintenanceLog(
    log: Omit<MaintenanceLog, 'id' | 'createdAt'> & { syncExpense?: boolean }
  ): Promise<MaintenanceLog> {
    const { sb, token } = await requireAdminContext();
    const { data, error } = await sb.rpc('admin_save_maintenance_log', {
      p_token: token,
      p_row: {
        vehicle_id: log.vehicleId,
        vehicle_name: log.vehicleName,
        tipo: log.tipo,
        fecha: log.fecha || getTodayParaguayYmd(),
        kilometraje: Number(log.kilometraje || 0),
        proximo_service_km: log.proximoServiceKm ?? null,
        proxima_fecha: log.proximaFecha || null,
        taller: log.taller?.trim() || null,
        descripcion: log.descripcion.trim(),
        costo_brl: Math.max(0, Number(log.costoBrl || 0)),
        sync_expense: Boolean(log.syncExpense),
      },
    });
    if (error) throw handleAdminRpcError(error, 'Error registrando servicio mecánico.');
    return mapMaintenanceFromDb(data);
  },

  async updateMaintenanceLog(id: string, patch: Partial<MaintenanceLog>): Promise<MaintenanceLog> {
    const { sb, token } = await requireAdminContext();
    const dbPatch: Record<string, unknown> = { id };
    if (patch.vehicleId !== undefined) dbPatch.vehicle_id = patch.vehicleId;
    if (patch.vehicleName !== undefined) dbPatch.vehicle_name = patch.vehicleName;
    if (patch.tipo !== undefined) dbPatch.tipo = patch.tipo;
    if (patch.fecha !== undefined) dbPatch.fecha = patch.fecha;
    if (patch.kilometraje !== undefined) dbPatch.kilometraje = Number(patch.kilometraje);
    if (patch.proximoServiceKm !== undefined) dbPatch.proximo_service_km = patch.proximoServiceKm;
    if (patch.proximaFecha !== undefined) dbPatch.proxima_fecha = patch.proximaFecha || null;
    if (patch.taller !== undefined) dbPatch.taller = patch.taller?.trim() || null;
    if (patch.descripcion !== undefined) dbPatch.descripcion = patch.descripcion.trim();
    if (patch.costoBrl !== undefined) dbPatch.costo_brl = Math.max(0, Number(patch.costoBrl));

    const { data, error } = await sb.rpc('admin_save_maintenance_log', {
      p_token: token,
      p_row: dbPatch,
    });
    if (error) throw handleAdminRpcError(error, 'Error actualizando registro mecánico.');
    return mapMaintenanceFromDb(data);
  },

  async deleteMaintenanceLog(id: string): Promise<void> {
    const { sb, token } = await requireAdminContext();
    const { error } = await sb.rpc('admin_delete_row', {
      p_token: token,
      p_entity: 'maintenance_logs',
      p_id: id,
    });
    if (error) throw handleAdminRpcError(error, 'Error eliminando registro mecánico.');
  },

  // --- SMS REMINDERS (STORED IN SUPABASE, SENT VIA DEVICE SMS APP) ---
  async getSmsOverview(): Promise<SmsOverviewResponse> {
    const { sb, token } = await requireAdminContext();
    const raw = await fetchAdminOverviewRaw(sb, token);

    const settings: SmsReminderSettings = {
      ...DEFAULT_SMS_SETTINGS,
      ...(raw.settings.sms_reminder_settings || {}),
    };
    const logs: SmsReminderLog[] = Array.isArray(raw.settings.sms_reminder_logs)
      ? raw.settings.sms_reminder_logs
      : [];
    const vehicles = raw.vehicles;

    const upcoming: SmsUpcomingPickup[] = raw.reservations
      .filter((r: any) => r.status === 'Pendiente' || r.status === 'Confirmada')
      .sort((a: any, b: any) => String(a.inicio || '').localeCompare(String(b.inicio || '')))
      .map(mapReservationFromDb)
      .map((r) => {
        const veh = vehicles.find((v: any) =>
          r.vehicleId ? String(v.id) === r.vehicleId : v.nombre === r.auto
        );
        const horaInicio = r.horaInicio || '09:00';
        const pickupKey = `${r.id}__${r.inicio}__${horaInicio}`;
        const hoursUntilPickup = computeHoursUntilPickup(r.inicio, horaInicio);
        const phoneE164 = normalizePhoneE164(r.celular, settings.defaultCountryCode);
        const lastLog = logs.find((l) => l.pickupKey === pickupKey) || null;
        return {
          reservationId: r.id,
          cliente: r.cliente,
          phoneRaw: r.celular,
          phoneE164,
          auto: r.auto,
          placa: veh?.placa || 'S/D',
          inicio: r.inicio,
          horaInicio,
          pickupKey,
          status: r.status,
          hoursUntilPickup,
          inWindow: hoursUntilPickup > 0 && hoursUntilPickup <= settings.hoursBefore,
          previewMessage: renderSmsTemplate(settings.template, {
            cliente: r.cliente,
            auto: r.auto,
            placa: veh?.placa || 'S/D',
            fecha: r.inicio,
            hora: horaInicio,
          }),
          reminderSent: Boolean(lastLog && lastLog.status === 'sent'),
          lastLog,
        };
      })
      .filter((u) => u.hoursUntilPickup > -6 && u.hoursUntilPickup <= 168);

    return {
      providerConfigured: false,
      fromNumberMasked: null,
      settings,
      upcoming,
      logs,
      lastCheckAt: new Date().toISOString(),
    };
  },

  async saveSmsSettings(patch: Partial<SmsReminderSettings>): Promise<SmsReminderSettings> {
    const { sb, token } = await requireAdminContext();
    const raw = await fetchAdminOverviewRaw(sb, token);
    const current = {
      ...DEFAULT_SMS_SETTINGS,
      ...(raw.settings.sms_reminder_settings || {}),
    };
    const updated: SmsReminderSettings = {
      ...current,
      ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
      ...(patch.hoursBefore !== undefined
        ? { hoursBefore: Math.min(72, Math.max(1, Math.round(Number(patch.hoursBefore) || 24))) }
        : {}),
      ...(typeof patch.defaultCountryCode === 'string' && patch.defaultCountryCode.trim()
        ? { defaultCountryCode: patch.defaultCountryCode.trim() }
        : {}),
      ...(typeof patch.template === 'string' && patch.template.trim()
        ? { template: patch.template.trim() }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    await saveAdminSetting(sb, token, 'sms_reminder_settings', updated);
    return updated;
  },

  async sendSmsReminder(_reservationId: string, _message?: string): Promise<SmsReminderLog> {
    throw new Error(
      'En modo solo Supabase sin servidor externo, usa el botón "Abrir SMS" para enviar el recordatorio directo desde tu celular (o WhatsApp desde Reservas).'
    );
  },

  async runSmsReminderCheck(): Promise<{
    providerConfigured: boolean;
    enabled: boolean;
    checkedAt: string;
    sent: number;
    failed: number;
    skipped: number;
  }> {
    const overview = await this.getSmsOverview();
    return {
      providerConfigured: false,
      enabled: overview.settings.enabled,
      checkedAt: new Date().toISOString(),
      sent: 0,
      failed: 0,
      skipped: overview.upcoming.filter((u) => u.inWindow).length,
    };
  },
};
