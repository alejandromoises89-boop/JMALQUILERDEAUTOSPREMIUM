import {
  AppData,
  Expense,
  FixedClient,
  MaintenanceLog,
  PublicCatalogData,
  Reservation,
  Vehicle,
} from '../types';

let memoryAdminToken: string | null = null;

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
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as any)?.error || `Error ${res.status}`);
  }
  return data as T;
}

export const apiService = {
  setToken(token: string | null) {
    memoryAdminToken = token;
  },

  hasToken(): boolean {
    return Boolean(memoryAdminToken);
  },

  async getPublicCatalog(): Promise<PublicCatalogData> {
    const res = await fetch('/api/public/catalog');
    return parseJsonOrThrow<PublicCatalogData>(res);
  },

  async lookupClientBenefit(ci: string): Promise<{
    found: boolean;
    firstName?: string;
    tier?: FixedClient['tier'];
    discountPercent?: number;
    depositExempt?: boolean;
  }> {
    const res = await fetch(`/api/public/client-benefit?ci=${encodeURIComponent(ci)}`);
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
    const res = await fetch('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<Reservation>(res);
  },

  // --- ADMIN AUTH ---
  async getAuthStatus(): Promise<{ mode: 'env' | 'claimed' | 'unclaimed'; configured: boolean }> {
    const res = await fetch('/api/auth/status');
    return parseJsonOrThrow(res);
  },

  async claimAdminPasscode(passcode: string): Promise<string> {
    const res = await fetch('/api/auth/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await parseJsonOrThrow<{ token: string }>(res);
    memoryAdminToken = data.token;
    return data.token;
  },

  async loginAdmin(passcode: string): Promise<string> {
    const res = await fetch('/api/auth/login', {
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
    const res = await fetch('/api/admin/overview', {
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
    const res = await fetch('/api/admin/reservations', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<Reservation>(res);
  },

  async updateReservation(id: string, patch: Partial<Reservation>): Promise<Reservation> {
    const res = await fetch(`/api/admin/reservations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<Reservation>(res);
  },

  async deleteReservation(id: string): Promise<void> {
    const res = await fetch(`/api/admin/reservations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async upsertVehicle(vehicle: Vehicle): Promise<Vehicle> {
    const res = await fetch(`/api/admin/vehicles/${encodeURIComponent(vehicle.id)}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(vehicle),
    });
    return parseJsonOrThrow<Vehicle>(res);
  },

  async saveFixedClient(
    client: Omit<FixedClient, 'id' | 'totalRentals' | 'totalSpentBrl' | 'createdAt'> & { id?: string }
  ): Promise<FixedClient> {
    const res = await fetch('/api/admin/clients', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(client),
    });
    return parseJsonOrThrow<FixedClient>(res);
  },

  async deleteFixedClient(id: string): Promise<void> {
    const res = await fetch(`/api/admin/clients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async addExpense(expense: Omit<Expense, 'id'>): Promise<Expense> {
    const res = await fetch('/api/admin/expenses', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(expense),
    });
    return parseJsonOrThrow<Expense>(res);
  },

  async deleteExpense(id: string): Promise<void> {
    const res = await fetch(`/api/admin/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async addMaintenanceLog(
    log: Omit<MaintenanceLog, 'id' | 'createdAt'> & { syncExpense?: boolean }
  ): Promise<MaintenanceLog> {
    const res = await fetch('/api/admin/maintenance', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(log),
    });
    return parseJsonOrThrow<MaintenanceLog>(res);
  },

  async deleteMaintenanceLog(id: string): Promise<void> {
    const res = await fetch(`/api/admin/maintenance/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await parseJsonOrThrow(res);
  },

  async analyzeBusiness(rates: { PYG: number; USD: number }): Promise<string> {
    const res = await fetch('/api/ai/analyze', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ rates }),
    });
    const data = await parseJsonOrThrow<{ analysis: string }>(res);
    return data.analysis;
  },
};
