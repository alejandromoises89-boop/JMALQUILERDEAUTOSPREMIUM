// Timezone-safe YYYY-MM-DD local date helpers (prevents UTC -1 day shifts in Paraguay/Brazil)

export function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayYmd(): string {
  return formatYmd(new Date());
}

export function parseLocalYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDisplayDate(ymd: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const dt = parseLocalYmd(ymd);
  return dt.toLocaleDateString('es-PY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(ymd: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const dt = parseLocalYmd(ymd);
  return dt.toLocaleDateString('es-PY', {
    day: '2-digit',
    month: '2-digit',
  });
}

export function calculateRentalDays(startYmd: string, endYmd: string): number {
  if (!startYmd || !endYmd) return 0;
  const [sy, sm, sd] = startYmd.split('-').map(Number);
  const [ey, em, ed] = endYmd.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  const diff = Math.round((endUtc - startUtc) / (1000 * 60 * 60 * 24));
  return diff < 0 ? 0 : diff + 1;
}

export function datesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA <= endB && endA >= startB;
}

export function findRangeConflict<T extends { inicio: string; fin: string; status?: string }>(
  startYmd: string,
  endYmd: string,
  reservations: T[]
): T | undefined {
  return reservations.find(
    (r) => r.status !== 'Cancelada' && datesOverlap(startYmd, endYmd, r.inicio, r.fin)
  );
}

export function isDateOccupied<T extends { inicio: string; fin: string; status?: string }>(
  ymd: string,
  reservations: T[]
): boolean {
  return reservations.some(
    (r) => r.status !== 'Cancelada' && ymd >= r.inicio && ymd <= r.fin
  );
}

export function daysUntil(ymd?: string): number | null {
  if (!ymd) return null;
  const today = getTodayYmd();
  const [ty, tm, td] = today.split('-').map(Number);
  const [vy, vm, vd] = ymd.split('-').map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const vUtc = Date.UTC(vy, vm - 1, vd);
  return Math.round((vUtc - tUtc) / (1000 * 60 * 60 * 24));
}
