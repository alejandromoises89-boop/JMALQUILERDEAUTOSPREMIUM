import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { INITIAL_FLEET } from '../constants.ts';
import {
  AppData,
  Expense,
  FixedClient,
  MaintenanceLog,
  PublicCatalogData,
  Reservation,
  Vehicle,
} from '../types.ts';

interface LocalDatabaseSchema {
  fleet: Vehicle[];
  fixedClients: FixedClient[];
  reservations: Reservation[];
  expenses: Expense[];
  maintenanceLogs: MaintenanceLog[];
  settings: Record<string, unknown>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_DB_FILE = path.join(DATA_DIR, 'jm_database.json');

// Per-vehicle lock to serialize concurrent reservation mutations and eliminate double-booking races
const vehicleLocks = new Map<string, Promise<void>>();

async function withVehicleLock<T>(vehicleId: string, fn: () => Promise<T>): Promise<T> {
  const previous = vehicleLocks.get(vehicleId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  vehicleLocks.set(vehicleId, current);
  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (vehicleLocks.get(vehicleId) === current) {
      vehicleLocks.delete(vehicleId);
    }
  }
}

export function isValidYmd(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function calculateRentalDays(startYmd: string, endYmd: string): number {
  const [sy, sm, sd] = startYmd.split('-').map(Number);
  const [ey, em, ed] = endYmd.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  const diffDays = Math.round((endUtc - startUtc) / (1000 * 60 * 60 * 24));
  return diffDays <= 0 ? 1 : diffDays + 1;
}

export function datesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA <= endB && endA >= startB;
}

function normalizeSupabaseUrl(rawUrl?: string): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  return trimmed
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

function getSupabaseClient(): SupabaseClient | null {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY
  )?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function mapVehicleFromDb(row: any): Vehicle {
  const fallback = INITIAL_FLEET.find((v) => v.id === String(row.id));
  return {
    id: String(row.id),
    nombre: row.nombre,
    precio: Number(row.precio),
    img: row.img || fallback?.img || '',
    estado: row.estado === 'En Taller' ? 'En Taller' : 'Disponible',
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

function mapVehicleToDb(v: Vehicle) {
  return {
    id: v.id,
    nombre: v.nombre,
    precio: v.precio,
    img: v.img,
    estado: v.estado,
    placa: v.placa,
    color: v.color,
    transmision: v.transmision,
    pasajeros: v.pasajeros,
    consumo: v.consumo,
    motor: v.motor,
    combustible: v.combustible,
    traccion: v.traccion,
    potencia: v.potencia || null,
    tanque: v.tanque || null,
    maletero: v.maletero || null,
    seguridad: v.seguridad || [],
    dimensiones: v.dimensiones || null,
    kilometraje_actual: v.kilometrajeActual || 0,
    proximo_service_km: v.proximoServiceKm || 0,
    proximo_mantenimiento: v.proximoMantenimiento || null,
    vencimiento_seguro: v.vencimientoSeguro || null,
    vencimiento_habilitacion: v.vencimientoHabilitacion || null,
    vencimiento_carta_verde: v.vencimientoCartaVerde || null,
    vencimiento_cuota: v.vencimientoCuota || null,
    notas_mecanicas: v.notasMecanicas || null,
    updated_at: new Date().toISOString(),
  };
}

function mapClientFromDb(row: any, stats?: { totalRentals: number; totalSpentBrl: number }): FixedClient {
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

function mapReservationFromDb(row: any): Reservation {
  return {
    id: String(row.id),
    vehicleId: String(row.vehicle_id),
    auto: row.vehicle_name,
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

async function readLocalDb(): Promise<LocalDatabaseSchema> {
  try {
    const raw = await fs.readFile(LOCAL_DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseSchema>;
    return {
      fleet: Array.isArray(parsed.fleet) && parsed.fleet.length > 0 ? parsed.fleet : INITIAL_FLEET,
      fixedClients: Array.isArray(parsed.fixedClients) ? parsed.fixedClients : [],
      reservations: Array.isArray(parsed.reservations) ? parsed.reservations : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      maintenanceLogs: Array.isArray(parsed.maintenanceLogs) ? parsed.maintenanceLogs : [],
      settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
    };
  } catch {
    const initial: LocalDatabaseSchema = {
      fleet: INITIAL_FLEET,
      fixedClients: [],
      reservations: [],
      expenses: [],
      maintenanceLogs: [],
      settings: {},
    };
    await writeLocalDb(initial);
    return initial;
  }
}

async function writeLocalDb(data: LocalDatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(LOCAL_DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function computeClientStats(clients: FixedClient[], reservations: Reservation[]): FixedClient[] {
  return clients.map((client) => {
    const clientRes = reservations.filter(
      (r) =>
        r.status !== 'Cancelada' &&
        (r.clientId === client.id || r.ci.trim().toLowerCase() === client.documentId.trim().toLowerCase())
    );
    return {
      ...client,
      totalRentals: clientRes.length,
      totalSpentBrl: clientRes.reduce((acc, r) => acc + Number(r.total || 0), 0),
    };
  });
}

export class ConflictError extends Error {
  conflict: { inicio: string; fin: string; id: string };
  constructor(message: string, conflict: { inicio: string; fin: string; id: string }) {
    super(message);
    this.name = 'ConflictError';
    this.conflict = conflict;
  }
}

function formatSupabaseError(err: { message?: string; code?: string; details?: string; hint?: string }): string {
  if (err.code === 'PGRST205') {
    return 'Las tablas en Supabase aún no existen. Ejecuta el archivo supabase/schema.sql en el SQL Editor de tu proyecto Supabase.';
  }
  if (err.code === '42501') {
    return 'Permiso denegado por políticas RLS en Supabase. Usa SUPABASE_SERVICE_ROLE_KEY en Settings > Secrets.';
  }
  return err.message || err.details || err.hint || (err.code ? `Error Supabase (${err.code})` : 'Error de conexión con Supabase');
}

export const dbStore = {
  isSupabaseEnabled(): boolean {
    return getSupabaseClient() !== null;
  },

  async ensureSeededSupabase(supabase: SupabaseClient): Promise<void> {
    const { data, error } = await supabase
      .from('vehicles')
      .select('id')
      .limit(1);
    if (error) {
      throw new Error(formatSupabaseError(error));
    }
    if (!data || data.length === 0) {
      const { error: insertErr } = await supabase
        .from('vehicles')
        .upsert(INITIAL_FLEET.map(mapVehicleToDb), { onConflict: 'id' });
      if (insertErr) {
        throw new Error(`Supabase seed failed: ${formatSupabaseError(insertErr)}`);
      }
    }
  },

  async getSetting(key: string): Promise<any | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.value ?? null;
    }
    const local = await readLocalDb();
    return local.settings[key] ?? null;
  },

  async setSetting(key: string, value: unknown): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase
        .from('app_settings')
        .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (error) throw new Error(error.message);
      return;
    }
    const local = await readLocalDb();
    local.settings[key] = value;
    await writeLocalDb(local);
  },

  async getPublicCatalog(): Promise<PublicCatalogData> {
    const supabase = getSupabaseClient();
    if (supabase) {
      await this.ensureSeededSupabase(supabase);
      const [vehiclesRes, reservationsRes] = await Promise.all([
        supabase.from('vehicles').select('*').order('id', { ascending: true }),
        supabase
          .from('reservations')
          .select('id, vehicle_id, vehicle_name, inicio, fin, status')
          .neq('status', 'Cancelada'),
      ]);
      if (vehiclesRes.error) throw new Error(vehiclesRes.error.message);
      if (reservationsRes.error) throw new Error(reservationsRes.error.message);

      return {
        fleet: (vehiclesRes.data || []).map(mapVehicleFromDb),
        occupiedRanges: (reservationsRes.data || []).map((r: any) => ({
          id: String(r.id),
          vehicleId: String(r.vehicle_id),
          auto: r.vehicle_name,
          inicio: r.inicio,
          fin: r.fin,
          status: r.status,
        })),
        storageBackend: 'supabase',
      };
    }

    const local = await readLocalDb();
    return {
      fleet: local.fleet,
      occupiedRanges: local.reservations
        .filter((r) => r.status !== 'Cancelada')
        .map((r) => ({
          id: r.id,
          vehicleId: r.vehicleId,
          auto: r.auto,
          inicio: r.inicio,
          fin: r.fin,
          status: r.status,
        })),
      storageBackend: 'local',
    };
  },

  async lookupFixedClientBenefit(documentId: string): Promise<{
    found: boolean;
    firstName?: string;
    tier?: FixedClient['tier'];
    discountPercent?: number;
    depositExempt?: boolean;
  }> {
    const cleanDoc = documentId.trim().toLowerCase();
    if (!cleanDoc || cleanDoc.length < 4) return { found: false };

    const supabase = getSupabaseClient();
    let match: FixedClient | undefined;
    if (supabase) {
      const { data, error } = await supabase
        .from('clientes_fijos')
        .select('id, full_name, document_id, tier, discount_percent, deposit_exempt')
        .ilike('document_id', cleanDoc)
        .maybeSingle();
      if (error) throw new Error(formatSupabaseError(error));
      if (data) {
        return {
          found: true,
          firstName: String(data.full_name).split(' ')[0],
          tier: data.tier,
          discountPercent: Number(data.discount_percent),
          depositExempt: Boolean(data.deposit_exempt),
        };
      }
      return { found: false };
    }

    const local = await readLocalDb();
    match = local.fixedClients.find((c) => c.documentId.trim().toLowerCase() === cleanDoc);
    if (!match) return { found: false };
    return {
      found: true,
      firstName: match.fullName.split(' ')[0],
      tier: match.tier,
      discountPercent: match.discountPercent,
      depositExempt: match.depositExempt,
    };
  },

  async getAdminData(): Promise<AppData> {
    const supabase = getSupabaseClient();
    if (supabase) {
      await this.ensureSeededSupabase(supabase);
      const [vehiclesRes, clientsRes, reservationsRes, expensesRes, maintRes] = await Promise.all([
        supabase.from('vehicles').select('*').order('id', { ascending: true }),
        supabase.from('clientes_fijos').select('*').order('created_at', { ascending: false }),
        supabase.from('reservations').select('*').order('fecha_registro', { ascending: false }),
        supabase.from('expenses').select('*').order('fecha', { ascending: false }),
        supabase.from('maintenance_logs').select('*').order('fecha', { ascending: false }),
      ]);
      if (vehiclesRes.error) throw new Error(formatSupabaseError(vehiclesRes.error));
      if (clientsRes.error) throw new Error(formatSupabaseError(clientsRes.error));
      if (reservationsRes.error) throw new Error(formatSupabaseError(reservationsRes.error));
      if (expensesRes.error) throw new Error(formatSupabaseError(expensesRes.error));
      if (maintRes.error) throw new Error(formatSupabaseError(maintRes.error));

      const reservations = (reservationsRes.data || []).map(mapReservationFromDb);
      const rawClients = (clientsRes.data || []).map((c: any) => mapClientFromDb(c));
      return {
        fleet: (vehiclesRes.data || []).map(mapVehicleFromDb),
        reservations,
        fixedClients: computeClientStats(rawClients, reservations),
        expenses: (expensesRes.data || []).map(mapExpenseFromDb),
        maintenanceLogs: (maintRes.data || []).map(mapMaintenanceFromDb),
        storageBackend: 'supabase',
      };
    }

    const local = await readLocalDb();
    return {
      fleet: local.fleet,
      reservations: [...local.reservations].sort(
        (a, b) => new Date(b.fechaRegistro).getTime() - new Date(a.fechaRegistro).getTime()
      ),
      fixedClients: computeClientStats(local.fixedClients, local.reservations),
      expenses: [...local.expenses].sort((a, b) => b.fecha.localeCompare(a.fecha)),
      maintenanceLogs: [...local.maintenanceLogs].sort((a, b) => b.fecha.localeCompare(a.fecha)),
      storageBackend: 'local',
    };
  },

  async createReservation(
    input: {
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
      signature?: string;
      comprobante?: string;
      status?: Reservation['status'];
      pagado?: number;
      depositoBrl?: number;
      depositoEstado?: Reservation['depositoEstado'];
      notas?: string;
      overrideTotalBrl?: number;
    },
    isAdminAction = false
  ): Promise<Reservation> {
    if (!isValidYmd(input.inicio) || !isValidYmd(input.fin)) {
      throw new Error('Formato de fecha inválido. Use YYYY-MM-DD.');
    }
    if (input.inicio > input.fin) {
      throw new Error('La fecha de devolución debe ser igual o posterior a la fecha de retiro.');
    }

    const todayYmd = new Date().toISOString().slice(0, 10);
    if (!isAdminAction && input.inicio < todayYmd) {
      throw new Error('No se permiten reservas en fechas pasadas.');
    }

    return withVehicleLock(input.vehicleId, async () => {
      const supabase = getSupabaseClient();
      const dias = calculateRentalDays(input.inicio, input.fin);

      if (supabase) {
        await this.ensureSeededSupabase(supabase);
        const { data: vehicleRow, error: vehErr } = await supabase
          .from('vehicles')
          .select('*')
          .eq('id', input.vehicleId)
          .maybeSingle();
        if (vehErr) throw new Error(vehErr.message);
        if (!vehicleRow) throw new Error('Vehículo no encontrado.');
        const vehicle = mapVehicleFromDb(vehicleRow);

        if (vehicle.estado === 'En Taller' && !isAdminAction) {
          throw new Error('La unidad seleccionada se encuentra actualmente en mantenimiento.');
        }

        // Check active reservations for overlap
        const { data: activeRows, error: resErr } = await supabase
          .from('reservations')
          .select('id, inicio, fin, status')
          .eq('vehicle_id', input.vehicleId)
          .neq('status', 'Cancelada');
        if (resErr) throw new Error(resErr.message);

        const conflict = (activeRows || []).find((r: any) =>
          datesOverlap(input.inicio, input.fin, r.inicio, r.fin)
        );
        if (conflict) {
          throw new ConflictError(
            `Conflicto de agenda: el vehículo ya está reservado del ${conflict.inicio} al ${conflict.fin}.`,
            { id: conflict.id, inicio: conflict.inicio, fin: conflict.fin }
          );
        }

        // Check if client matches a record in clientes_fijos (by explicit clientId or document_id)
        let clientRow: any = null;
        if (input.clientId) {
          const { data: byId } = await supabase
            .from('clientes_fijos')
            .select('*')
            .eq('id', input.clientId)
            .maybeSingle();
          clientRow = byId;
        }
        if (!clientRow && input.ci && input.ci.trim() !== 'S/D') {
          const { data: byDoc } = await supabase
            .from('clientes_fijos')
            .select('*')
            .ilike('document_id', input.ci.trim())
            .maybeSingle();
          clientRow = byDoc;
        }

        const discountPercent = clientRow ? Number(clientRow.discount_percent || 0) : 0;
        const depositExempt = clientRow ? Boolean(clientRow.deposit_exempt) : false;
        const subtotalBrl = Number((vehicle.precio * dias).toFixed(2));
        const computedTotal = Number((subtotalBrl * (1 - discountPercent / 100)).toFixed(2));
        const finalTotal =
          isAdminAction && typeof input.overrideTotalBrl === 'number' && input.overrideTotalBrl > 0
            ? Number(input.overrideTotalBrl.toFixed(2))
            : computedTotal;

        const payload = {
          id: crypto.randomUUID(),
          vehicle_id: vehicle.id,
          vehicle_name: vehicle.nombre,
          client_id: clientRow?.id || null,
          cliente: input.cliente.trim(),
          ci: input.ci.trim(),
          celular: input.celular.trim(),
          direccion: (input.direccion || clientRow?.address || 'Paraguay / Brasil').trim(),
          inicio: input.inicio,
          fin: input.fin,
          hora_inicio: input.horaInicio || '09:00',
          hora_fin: input.horaFin || '09:00',
          dias,
          tarifa_diaria_brl: vehicle.precio,
          descuento_porcentaje: discountPercent,
          subtotal_brl: subtotalBrl,
          cargos_extra_brl: 0,
          total: finalTotal,
          reserva_monto: Number(vehicle.precio.toFixed(2)),
          pagado: Number((input.pagado ?? 0).toFixed(2)),
          deposito_brl: Number((input.depositoBrl ?? 0).toFixed(2)),
          deposito_estado: input.depositoEstado || (depositExempt ? 'Exonerado' : 'Pendiente'),
          status: input.status || 'Pendiente',
          metodo_pago: input.metodoPago || 'PIX',
          signature: input.signature || null,
          comprobante: input.comprobante || null,
          km_salida: vehicle.kilometrajeActual,
          notas: input.notas || null,
          fecha_registro: new Date().toISOString(),
        };

        const { data: inserted, error: insErr } = await supabase
          .from('reservations')
          .insert(payload)
          .select('*')
          .single();
        if (insErr) {
          if (insErr.code === '23P01') {
            throw new ConflictError('Las fechas seleccionadas ya fueron ocupadas por otra reserva.', {
              id: 'db-lock',
              inicio: input.inicio,
              fin: input.fin,
            });
          }
          throw new Error(insErr.message);
        }
        return mapReservationFromDb(inserted);
      }

      // Local storage mode
      const local = await readLocalDb();
      const vehicle = local.fleet.find((v) => v.id === input.vehicleId);
      if (!vehicle) throw new Error('Vehículo no encontrado.');
      if (vehicle.estado === 'En Taller' && !isAdminAction) {
        throw new Error('La unidad seleccionada se encuentra actualmente en mantenimiento.');
      }

      const conflict = local.reservations.find(
        (r) =>
          r.vehicleId === input.vehicleId &&
          r.status !== 'Cancelada' &&
          datesOverlap(input.inicio, input.fin, r.inicio, r.fin)
      );
      if (conflict) {
        throw new ConflictError(
          `Conflicto de agenda: el vehículo ya está reservado del ${conflict.inicio} al ${conflict.fin}.`,
          { id: conflict.id, inicio: conflict.inicio, fin: conflict.fin }
        );
      }

      const fixedClient = local.fixedClients.find(
        (c) =>
          (input.clientId && c.id === input.clientId) ||
          (input.ci.trim() !== 'S/D' && c.documentId.trim().toLowerCase() === input.ci.trim().toLowerCase())
      );
      const discountPercent = fixedClient ? fixedClient.discountPercent : 0;
      const depositExempt = fixedClient ? fixedClient.depositExempt : false;
      const subtotalBrl = Number((vehicle.precio * dias).toFixed(2));
      const computedTotal = Number((subtotalBrl * (1 - discountPercent / 100)).toFixed(2));
      const finalTotal =
        isAdminAction && typeof input.overrideTotalBrl === 'number' && input.overrideTotalBrl > 0
          ? Number(input.overrideTotalBrl.toFixed(2))
          : computedTotal;

      const reservation: Reservation = {
        id: crypto.randomUUID(),
        vehicleId: vehicle.id,
        auto: vehicle.nombre,
        clientId: fixedClient?.id || null,
        cliente: input.cliente.trim(),
        ci: input.ci.trim(),
        celular: input.celular.trim(),
        direccion: (input.direccion || fixedClient?.address || 'Paraguay / Brasil').trim(),
        inicio: input.inicio,
        fin: input.fin,
        horaInicio: input.horaInicio || '09:00',
        horaFin: input.horaFin || '09:00',
        dias,
        tarifaDiariaBrl: vehicle.precio,
        descuentoPorcentaje: discountPercent,
        subtotalBrl,
        cargosExtraBrl: 0,
        total: finalTotal,
        reservaMonto: vehicle.precio,
        pagado: Number((input.pagado ?? 0).toFixed(2)),
        depositoBrl: Number((input.depositoBrl ?? 0).toFixed(2)),
        depositoEstado: input.depositoEstado || (depositExempt ? 'Exonerado' : 'Pendiente'),
        status: input.status || 'Pendiente',
        metodoPago: input.metodoPago || 'PIX',
        signature: input.signature,
        comprobante: input.comprobante,
        kmSalida: vehicle.kilometrajeActual,
        notas: input.notas,
        fechaRegistro: new Date().toISOString(),
      };

      local.reservations.push(reservation);
      await writeLocalDb(local);
      return reservation;
    });
  },

  async updateReservation(id: string, patch: Partial<Reservation>): Promise<Reservation> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: existingRow, error: getErr } = await supabase
        .from('reservations')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (getErr) throw new Error(getErr.message);
      if (!existingRow) throw new Error('Reserva no encontrada.');
      const current = mapReservationFromDb(existingRow);

      const nextStart = patch.inicio || current.inicio;
      const nextEnd = patch.fin || current.fin;
      const nextStatus = patch.status || current.status;

      if (nextStart > nextEnd) {
        throw new Error('La fecha de devolución debe ser igual o posterior a la de retiro.');
      }

      if (nextStatus !== 'Cancelada') {
        const { data: activeRows, error: overlapErr } = await supabase
          .from('reservations')
          .select('id, inicio, fin')
          .eq('vehicle_id', current.vehicleId)
          .neq('id', id)
          .neq('status', 'Cancelada');
        if (overlapErr) throw new Error(overlapErr.message);
        const conflict = (activeRows || []).find((r: any) =>
          datesOverlap(nextStart, nextEnd, r.inicio, r.fin)
        );
        if (conflict) {
          throw new ConflictError(
            `Conflicto de agenda del ${conflict.inicio} al ${conflict.fin}.`,
            { id: conflict.id, inicio: conflict.inicio, fin: conflict.fin }
          );
        }
      }

      const nextExtra = patch.cargosExtraBrl ?? current.cargosExtraBrl;
      const nextDias = calculateRentalDays(nextStart, nextEnd);
      const baseAfterDisc = Number(
        (current.tarifaDiariaBrl * nextDias * (1 - current.descuentoPorcentaje / 100)).toFixed(2)
      );
      const nextTotal =
        typeof patch.total === 'number'
          ? patch.total
          : Number((baseAfterDisc + nextExtra).toFixed(2));

      const dbUpdate: Record<string, any> = {
        inicio: nextStart,
        fin: nextEnd,
        dias: nextDias,
        cargos_extra_brl: nextExtra,
        total: nextTotal,
        pagado: patch.pagado ?? current.pagado,
        deposito_brl: patch.depositoBrl ?? current.depositoBrl,
        deposito_estado: patch.depositoEstado ?? current.depositoEstado,
        status: nextStatus,
        km_salida: patch.kmSalida !== undefined ? patch.kmSalida : current.kmSalida,
        km_retorno: patch.kmRetorno !== undefined ? patch.kmRetorno : current.kmRetorno,
        combustible_salida: patch.combustibleSalida ?? current.combustibleSalida ?? null,
        combustible_retorno: patch.combustibleRetorno ?? current.combustibleRetorno ?? null,
        checklist_entrega: patch.checklistEntrega ?? current.checklistEntrega ?? {},
        checklist_retorno: patch.checklistRetorno ?? current.checklistRetorno ?? {},
        notas: patch.notas ?? current.notas ?? null,
      };

      const { data: updated, error: updErr } = await supabase
        .from('reservations')
        .update(dbUpdate)
        .eq('id', id)
        .select('*')
        .single();
      if (updErr) throw new Error(updErr.message);

      // Update vehicle odometer if return odometer is recorded
      if (typeof patch.kmRetorno === 'number' && patch.kmRetorno > 0) {
        await supabase
          .from('vehicles')
          .update({ kilometraje_actual: patch.kmRetorno, updated_at: new Date().toISOString() })
          .eq('id', current.vehicleId);
      }
      return mapReservationFromDb(updated);
    }

    const local = await readLocalDb();
    const idx = local.reservations.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('Reserva no encontrada.');
    const current = local.reservations[idx];
    const nextStart = patch.inicio || current.inicio;
    const nextEnd = patch.fin || current.fin;
    const nextStatus = patch.status || current.status;
    if (nextStart > nextEnd) {
      throw new Error('La fecha de devolución debe ser igual o posterior a la de retiro.');
    }

    if (nextStatus !== 'Cancelada') {
      const conflict = local.reservations.find(
        (r) =>
          r.id !== id &&
          r.vehicleId === current.vehicleId &&
          r.status !== 'Cancelada' &&
          datesOverlap(nextStart, nextEnd, r.inicio, r.fin)
      );
      if (conflict) {
        throw new ConflictError(
          `Conflicto de agenda del ${conflict.inicio} al ${conflict.fin}.`,
          { id: conflict.id, inicio: conflict.inicio, fin: conflict.fin }
        );
      }
    }

    const nextExtra = patch.cargosExtraBrl ?? current.cargosExtraBrl;
    const nextDias = calculateRentalDays(nextStart, nextEnd);
    const baseAfterDisc = Number(
      (current.tarifaDiariaBrl * nextDias * (1 - current.descuentoPorcentaje / 100)).toFixed(2)
    );
    const nextTotal =
      typeof patch.total === 'number'
        ? patch.total
        : Number((baseAfterDisc + nextExtra).toFixed(2));

    const updated: Reservation = {
      ...current,
      ...patch,
      inicio: nextStart,
      fin: nextEnd,
      dias: nextDias,
      cargosExtraBrl: nextExtra,
      total: nextTotal,
    };
    local.reservations[idx] = updated;

    if (typeof patch.kmRetorno === 'number' && patch.kmRetorno > 0) {
      local.fleet = local.fleet.map((v) =>
        v.id === current.vehicleId ? { ...v, kilometrajeActual: Math.max(v.kilometrajeActual, patch.kmRetorno!) } : v
      );
    }

    await writeLocalDb(local);
    return updated;
  },

  async deleteReservation(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('reservations').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const local = await readLocalDb();
    local.reservations = local.reservations.filter((r) => r.id !== id);
    await writeLocalDb(local);
  },

  async upsertVehicle(vehicle: Vehicle): Promise<Vehicle> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('vehicles')
        .upsert(mapVehicleToDb(vehicle), { onConflict: 'id' })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return mapVehicleFromDb(data);
    }
    const local = await readLocalDb();
    const exists = local.fleet.some((v) => v.id === vehicle.id);
    local.fleet = exists
      ? local.fleet.map((v) => (v.id === vehicle.id ? vehicle : v))
      : [...local.fleet, vehicle];
    await writeLocalDb(local);
    return vehicle;
  },

  async createOrUpdateFixedClient(
    input: Omit<FixedClient, 'id' | 'totalRentals' | 'totalSpentBrl' | 'createdAt'> & { id?: string }
  ): Promise<FixedClient> {
    const supabase = getSupabaseClient();
    const clientId = input.id || crypto.randomUUID();
    if (supabase) {
      const payload = {
        id: clientId,
        full_name: input.fullName.trim(),
        document_id: input.documentId.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        address: input.address.trim() || 'Ciudad del Este',
        city_country: input.cityCountry.trim() || 'Paraguay',
        driver_license_number: input.driverLicenseNumber?.trim() || null,
        driver_license_expiry: input.driverLicenseExpiry || null,
        tier: input.tier,
        discount_percent: Number(input.discountPercent || 0),
        deposit_exempt: Boolean(input.depositExempt),
        notes: input.notes?.trim() || null,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from('clientes_fijos')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();
      if (error) throw new Error(formatSupabaseError(error));
      return mapClientFromDb(data);
    }

    const local = await readLocalDb();
    const dupDoc = local.fixedClients.find(
      (c) => c.documentId.trim().toLowerCase() === input.documentId.trim().toLowerCase() && c.id !== clientId
    );
    if (dupDoc) {
      throw new Error('Ya existe un cliente fijo registrado con ese número de documento.');
    }

    const existing = local.fixedClients.find((c) => c.id === clientId);
    const saved: FixedClient = {
      id: clientId,
      fullName: input.fullName.trim(),
      documentId: input.documentId.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || '',
      address: input.address.trim() || 'Ciudad del Este',
      cityCountry: input.cityCountry.trim() || 'Paraguay',
      driverLicenseNumber: input.driverLicenseNumber?.trim() || '',
      driverLicenseExpiry: input.driverLicenseExpiry || '',
      tier: input.tier,
      discountPercent: Number(input.discountPercent || 0),
      depositExempt: Boolean(input.depositExempt),
      notes: input.notes?.trim() || '',
      totalRentals: existing?.totalRentals ?? 0,
      totalSpentBrl: existing?.totalSpentBrl ?? 0,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    local.fixedClients = existing
      ? local.fixedClients.map((c) => (c.id === clientId ? saved : c))
      : [saved, ...local.fixedClients];
    await writeLocalDb(local);
    return saved;
  },

  async deleteFixedClient(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('clientes_fijos').delete().eq('id', id);
      if (error) throw new Error(formatSupabaseError(error));
      return;
    }
    const local = await readLocalDb();
    local.fixedClients = local.fixedClients.filter((c) => c.id !== id);
    await writeLocalDb(local);
  },

  async addExpense(input: Omit<Expense, 'id'>): Promise<Expense> {
    const id = crypto.randomUUID();
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('expenses')
        .insert({
          id,
          vehicle_id: input.vehicleId || null,
          vehicle_name: input.vehicleName || 'General Flota',
          descripcion: input.descripcion.trim(),
          monto: Number(input.monto),
          moneda: input.moneda,
          categoria: input.categoria,
          fecha: input.fecha,
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return mapExpenseFromDb(data);
    }

    const local = await readLocalDb();
    const expense: Expense = {
      id,
      vehicleId: input.vehicleId || null,
      vehicleName: input.vehicleName || 'General Flota',
      descripcion: input.descripcion.trim(),
      monto: Number(input.monto),
      moneda: input.moneda,
      categoria: input.categoria,
      fecha: input.fecha,
    };
    local.expenses.unshift(expense);
    await writeLocalDb(local);
    return expense;
  },

  async deleteExpense(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('expenses').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const local = await readLocalDb();
    local.expenses = local.expenses.filter((e) => e.id !== id);
    await writeLocalDb(local);
  },

  async addMaintenanceLog(
    input: Omit<MaintenanceLog, 'id' | 'createdAt'> & { syncExpense?: boolean }
  ): Promise<MaintenanceLog> {
    const id = crypto.randomUUID();
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('maintenance_logs')
        .insert({
          id,
          vehicle_id: input.vehicleId,
          vehicle_name: input.vehicleName,
          tipo: input.tipo,
          fecha: input.fecha,
          kilometraje: Number(input.kilometraje || 0),
          proximo_service_km: input.proximoServiceKm ?? null,
          proxima_fecha: input.proximaFecha ?? null,
          taller: input.taller?.trim() || null,
          descripcion: input.descripcion.trim(),
          costo_brl: Number(input.costoBrl || 0),
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);

      // Update vehicle odometer and next service targets
      const vehiclePatch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (input.kilometraje > 0) vehiclePatch.kilometraje_actual = input.kilometraje;
      if (input.proximoServiceKm) vehiclePatch.proximo_service_km = input.proximoServiceKm;
      if (input.proximaFecha) vehiclePatch.proximo_mantenimiento = input.proximaFecha;
      await supabase.from('vehicles').update(vehiclePatch).eq('id', input.vehicleId);

      if (input.syncExpense && input.costoBrl > 0) {
        await this.addExpense({
          vehicleId: input.vehicleId,
          vehicleName: input.vehicleName,
          descripcion: `Servicio ${input.tipo}: ${input.descripcion}`,
          monto: input.costoBrl,
          moneda: 'BRL',
          fecha: input.fecha,
          categoria: input.tipo === 'Neumáticos' ? 'Neumáticos' : 'Mantenimiento',
        });
      }

      return mapMaintenanceFromDb(data);
    }

    const local = await readLocalDb();
    const log: MaintenanceLog = {
      id,
      vehicleId: input.vehicleId,
      vehicleName: input.vehicleName,
      tipo: input.tipo,
      fecha: input.fecha,
      kilometraje: Number(input.kilometraje || 0),
      proximoServiceKm: input.proximoServiceKm ?? null,
      proximaFecha: input.proximaFecha ?? null,
      taller: input.taller?.trim() || '',
      descripcion: input.descripcion.trim(),
      costoBrl: Number(input.costoBrl || 0),
      createdAt: new Date().toISOString(),
    };
    local.maintenanceLogs.unshift(log);

    local.fleet = local.fleet.map((v) => {
      if (v.id !== input.vehicleId) return v;
      return {
        ...v,
        kilometrajeActual: input.kilometraje > 0 ? Math.max(v.kilometrajeActual, input.kilometraje) : v.kilometrajeActual,
        proximoServiceKm: input.proximoServiceKm || v.proximoServiceKm,
        proximoMantenimiento: input.proximaFecha || v.proximoMantenimiento,
      };
    });

    if (input.syncExpense && input.costoBrl > 0) {
      local.expenses.unshift({
        id: crypto.randomUUID(),
        vehicleId: input.vehicleId,
        vehicleName: input.vehicleName,
        descripcion: `Servicio ${input.tipo}: ${input.descripcion}`,
        monto: input.costoBrl,
        moneda: 'BRL',
        fecha: input.fecha,
        categoria: input.tipo === 'Neumáticos' ? 'Neumáticos' : 'Mantenimiento',
      });
    }

    await writeLocalDb(local);
    return log;
  },

  async deleteMaintenanceLog(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('maintenance_logs').delete().eq('id', id);
      if (error) throw new Error(formatSupabaseError(error));
      return;
    }
    const local = await readLocalDb();
    local.maintenanceLogs = local.maintenanceLogs.filter((m) => m.id !== id);
    await writeLocalDb(local);
  },
};
