import { INITIAL_FLEET } from '../constants';
import {
  AppData,
  Expense,
  FixedClient,
  MaintenanceLog,
  PublicCatalogData,
  Reservation,
  SmsOverviewResponse,
  SmsReminderLog,
  SmsReminderSettings,
  Vehicle,
  VehicleStatus,
  VehicleStatusMode,
} from '../types';

let memoryAdminToken: string | null = null;
let detectedStaticHost = false;

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (memoryAdminToken) {
    headers['Authorization'] = `Bearer ${memoryAdminToken}`;
  }
  return headers;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (res.status === 404 || res.status === 405) {
      detectedStaticHost = true;
      throw new Error(
        'Servidor API no disponible en este alojamiento estático. Configura VITE_API_BASE_URL o abre el enlace completo del servidor.'
      );
    }
    throw new Error(`Error ${res.status}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as any)?.error || `Error ${res.status}`);
  }
  return data as T;
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = 6000
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(input, {
      ...init,
      signal: controller ? controller.signal : init.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const apiService = {
  setToken(token: string | null) {
    memoryAdminToken = token;
  },

  hasToken(): boolean {
    return Boolean(memoryAdminToken);
  },

  isStaticMode(): boolean {
    return detectedStaticHost;
  },

  async getPublicCatalog(): Promise<PublicCatalogData> {
    try {
      const res = await fetchWithTimeout(apiUrl('/api/public/catalog'), {}, 6000);
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        detectedStaticHost = true;
        return { fleet: INITIAL_FLEET, occupiedRanges: [], storageBackend: 'local' };
      }
      detectedStaticHost = false;
      const parsed = await parseJsonOrThrow<PublicCatalogData>(res);
      if (!parsed || !Array.isArray(parsed.fleet)) {
        return { fleet: INITIAL_FLEET, occupiedRanges: [], storageBackend: 'local' };
      }
      return parsed;
    } catch {
      detectedStaticHost = true;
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
    if (detectedStaticHost) return { found: false };
    const res = await fetch(apiUrl(`/api/public/client-benefit?ci=${encodeURIComponent(ci)}`));
    return parseJsonOrThrow(res);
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
    const res = await fetch(apiUrl('/api/reservations'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<Reservation>(res);
  },

  // --- ADMIN AUTH ---
  async getAuthStatus(): Promise<{ mode: 'env' | 'claimed' | 'unclaimed'; configured: boolean }> {
    const res = await fetch(apiUrl('/api/auth/status'));
    return parseJsonOrThrow(res);
  },

  async claimAdminPasscode(passcode: string): Promise<string> {
    const res = await fetch(apiUrl('/api/auth/claim'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await parseJsonOrThrow<{ token: string }>(res);
    memoryAdminToken = data.token;
    return data.token;
  },

  async loginAdmin(passcode: string): Promise<string> {
    const res = await fetch(apiUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await parseJsonOrThrow<{ token: string }>(res);
    memoryAdminToken = data.token;
    return data.token;
  },

  logoutAdmin() {
    memoryAdminToken = null;
  },

  // --- ADMIN DATA ---
  async getAdminOverview(): Promise<AppData> {
    const res = await fetch(apiUrl('/api/admin/overview'), {
      headers: authHeaders(),
    });
    return parseJsonOrThrow<AppData>(res);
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
    const res = await fetch(apiUrl('/api/admin/reservations'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<Reservation>(res);
  },

  async updateReservation(id: string, patch: Partial<Reservation>): Promise<Reservation> {
    const res = await fetch(apiUrl(`/api/admin/reservations/${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<Reservation>(res);
  },

  async deleteReservation(id: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/admin/reservations/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async upsertVehicle(vehicle: Vehicle): Promise<Vehicle> {
    const res = await fetch(apiUrl(`/api/admin/vehicles/${encodeURIComponent(vehicle.id)}`), {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(vehicle),
    });
    return parseJsonOrThrow<Vehicle>(res);
  },

  async setVehicleStatus(
    id: string,
    estado: VehicleStatus,
    mode: VehicleStatusMode = 'manual'
  ): Promise<Vehicle> {
    const res = await fetch(apiUrl(`/api/admin/vehicles/${encodeURIComponent(id)}/status`), {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ estado, mode }),
    });
    return parseJsonOrThrow<Vehicle>(res);
  },

  async deleteVehicle(id: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/admin/vehicles/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async saveFixedClient(
    client: Omit<FixedClient, 'id' | 'totalRentals' | 'totalSpentBrl' | 'createdAt'> & { id?: string }
  ): Promise<FixedClient> {
    const res = await fetch(apiUrl('/api/admin/clients'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(client),
    });
    return parseJsonOrThrow<FixedClient>(res);
  },

  async deleteFixedClient(id: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/admin/clients/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async addExpense(expense: Omit<Expense, 'id'>): Promise<Expense> {
    const res = await fetch(apiUrl('/api/admin/expenses'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(expense),
    });
    return parseJsonOrThrow<Expense>(res);
  },

  async updateExpense(id: string, patch: Partial<Expense>): Promise<Expense> {
    const res = await fetch(apiUrl(`/api/admin/expenses/${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<Expense>(res);
  },

  async deleteExpense(id: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/admin/expenses/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async addMaintenanceLog(
    log: Omit<MaintenanceLog, 'id' | 'createdAt'> & { syncExpense?: boolean }
  ): Promise<MaintenanceLog> {
    const res = await fetch(apiUrl('/api/admin/maintenance'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(log),
    });
    return parseJsonOrThrow<MaintenanceLog>(res);
  },

  async updateMaintenanceLog(id: string, patch: Partial<MaintenanceLog>): Promise<MaintenanceLog> {
    const res = await fetch(apiUrl(`/api/admin/maintenance/${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<MaintenanceLog>(res);
  },

  async deleteMaintenanceLog(id: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/admin/maintenance/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async analyzeBusiness(rates: { PYG: number; USD: number }): Promise<string> {
    const res = await fetch(apiUrl('/api/ai/analyze'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ rates }),
    });
    const data = await parseJsonOrThrow<{ analysis: string }>(res);
    return data.analysis;
  },

  // --- ADMIN SMS REMINDERS ---
  async getSmsOverview(): Promise<SmsOverviewResponse> {
    const res = await fetch(apiUrl('/api/admin/sms'), {
      headers: authHeaders(),
    });
    return parseJsonOrThrow<SmsOverviewResponse>(res);
  },

  async saveSmsSettings(patch: Partial<SmsReminderSettings>): Promise<SmsReminderSettings> {
    const res = await fetch(apiUrl('/api/admin/sms/settings'), {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<SmsReminderSettings>(res);
  },

  async sendSmsReminder(reservationId: string, message?: string): Promise<SmsReminderLog> {
    const res = await fetch(apiUrl(`/api/admin/sms/send/${encodeURIComponent(reservationId)}`), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(message ? { message } : {}),
    });
    return parseJsonOrThrow<SmsReminderLog>(res);
  },

  async runSmsReminderCheck(): Promise<{
    providerConfigured: boolean;
    enabled: boolean;
    checkedAt: string;
    sent: number;
    failed: number;
    skipped: number;
  }> {
    const res = await fetch(apiUrl('/api/admin/sms/run-check'), {
      method: 'POST',
      headers: authHeaders(),
    });
    return parseJsonOrThrow(res);
  },
};
