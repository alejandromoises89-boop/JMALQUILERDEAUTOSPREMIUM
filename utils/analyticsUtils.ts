import { AppData, ExchangeRates } from '../types';

export interface MonthlyFleetMetric {
  monthKey: string;
  label: string;
  ingresos: number;
  cobrado: number;
  pendienteCobro: number;
  senasReserva: number;
  depositosTotal: number;
  depositosRetenidos: number;
  depositosDevueltos: number;
  depositosAplicados: number;
  depositosPendientes: number;
  flujoTotalRecibido: number;
  gastos: number;
  utilidad: number;
  contratos: number;
  diasOcupados: number;
  diasDisponibles: number;
  ocupacionPct: number;
}

const MONTH_SHORT_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${MONTH_SHORT_ES[m - 1]} ${String(y).slice(-2)}`;
}

function getDaysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

function toMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function enumerateMonthRange(monthCount: number, latestYm?: string): string[] {
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const anchorYm = latestYm && latestYm > currentYm ? latestYm : currentYm;
  const [anchorY, anchorM] = anchorYm.split('-').map(Number);

  const keys: string[] = [];
  for (let i = monthCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(anchorY, anchorM - 1 - i, 1));
    keys.push(toMonthKey(d));
  }
  return keys;
}

export function computeMonthlyFleetMetrics(
  data: AppData,
  rates: ExchangeRates,
  monthWindow = 6
): MonthlyFleetMetric[] {
  const activeReservations = data.reservations.filter((r) => r.status !== 'Cancelada');
  const fleetCount = Math.max(1, data.fleet.length);

  // Determine latest month appearing across reservations/expenses
  const allMonthKeys: string[] = [];
  activeReservations.forEach((r) => {
    if (/^\d{4}-\d{2}/.test(r.inicio)) allMonthKeys.push(r.inicio.slice(0, 7));
    if (/^\d{4}-\d{2}/.test(r.fin)) allMonthKeys.push(r.fin.slice(0, 7));
  });
  data.expenses.forEach((e) => {
    if (/^\d{4}-\d{2}/.test(e.fecha)) allMonthKeys.push(e.fecha.slice(0, 7));
  });
  allMonthKeys.sort();
  const latestYm = allMonthKeys[allMonthKeys.length - 1];

  const baseMonths = enumerateMonthRange(monthWindow, latestYm);
  const monthSet = new Set(baseMonths);
  allMonthKeys.forEach((k) => {
    if (monthWindow >= 12) monthSet.add(k);
  });

  const sortedMonths = Array.from(monthSet).sort().slice(-monthWindow);

  // Precompute exact occupied unit-days per month without double-counting overlapping edits
  const occupiedUnitDaysByMonth: Record<string, Set<string>> = {};
  sortedMonths.forEach((ym) => {
    occupiedUnitDaysByMonth[ym] = new Set();
  });

  activeReservations.forEach((r) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(r.fin)) return;
    const [sy, sm, sd] = r.inicio.split('-').map(Number);
    const [ey, em, ed] = r.fin.split('-').map(Number);
    const startUtc = Date.UTC(sy, sm - 1, sd);
    const endUtc = Date.UTC(ey, em - 1, ed);
    const maxSpanDays = Math.min(365, Math.max(1, Math.round((endUtc - startUtc) / 86400000) + 1));

    for (let i = 0; i < maxSpanDays; i++) {
      const cur = new Date(startUtc + i * 86400000);
      const ym = toMonthKey(cur);
      const bucket = occupiedUnitDaysByMonth[ym];
      if (bucket) {
        const ymd = `${ym}-${String(cur.getUTCDate()).padStart(2, '0')}`;
        bucket.add(`${r.vehicleId || r.auto}__${ymd}`);
      }
    }
  });

  return sortedMonths.map((ym) => {
    const [y, m] = ym.split('-').map(Number);
    const daysInMonth = getDaysInMonth(y, m - 1);
    const diasDisponibles = daysInMonth * fleetCount;
    const diasOcupados = occupiedUnitDaysByMonth[ym]?.size ?? 0;
    const ocupacionPct = Math.min(100, Number(((diasOcupados / diasDisponibles) * 100).toFixed(1)));

    const monthRes = activeReservations.filter((r) => r.inicio.slice(0, 7) === ym);
    const ingresos = Math.round(monthRes.reduce((acc, r) => acc + Number(r.total || 0), 0));
    const cobrado = Math.round(monthRes.reduce((acc, r) => acc + Number(r.pagado || 0), 0));
    const pendienteCobro = Math.max(0, ingresos - cobrado);
    const senasReserva = Math.round(monthRes.reduce((acc, r) => acc + Number(r.reservaMonto || 0), 0));

    let depositosRetenidos = 0;
    let depositosDevueltos = 0;
    let depositosAplicados = 0;
    let depositosPendientes = 0;

    monthRes.forEach((r) => {
      const dep = Math.max(0, Number(r.depositoBrl || 0));
      if (dep === 0 || r.depositoEstado === 'Exonerado') return;
      if (r.depositoEstado === 'Retenido') depositosRetenidos += dep;
      else if (r.depositoEstado === 'Devuelto') depositosDevueltos += dep;
      else if (r.depositoEstado === 'Aplicado a Daños') depositosAplicados += dep;
      else depositosPendientes += dep;
    });

    depositosRetenidos = Math.round(depositosRetenidos);
    depositosDevueltos = Math.round(depositosDevueltos);
    depositosAplicados = Math.round(depositosAplicados);
    depositosPendientes = Math.round(depositosPendientes);

    const depositosTotal =
      depositosRetenidos + depositosDevueltos + depositosAplicados + depositosPendientes;
    const flujoTotalRecibido = cobrado + depositosRetenidos + depositosAplicados;

    const monthExp = data.expenses.filter((e) => e.fecha.slice(0, 7) === ym);
    const gastos = Math.round(
      monthExp.reduce((acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto), 0)
    );

    return {
      monthKey: ym,
      label: formatMonthLabel(ym),
      ingresos,
      cobrado,
      pendienteCobro,
      senasReserva,
      depositosTotal,
      depositosRetenidos,
      depositosDevueltos,
      depositosAplicados,
      depositosPendientes,
      flujoTotalRecibido,
      gastos,
      utilidad: ingresos - gastos,
      contratos: monthRes.length,
      diasOcupados,
      diasDisponibles,
      ocupacionPct,
    };
  });
}
