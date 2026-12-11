import * as XLSX from 'xlsx';
import { AppData, ExchangeRates, FixedClient, InspectionChecklist, Reservation, Vehicle } from '../types';
import { computeMonthlyFleetMetrics } from './analyticsUtils';

type CellPrimitive = string | number | boolean | null | undefined;
type SheetRow = Record<string, CellPrimitive>;

function sanitizeSpreadsheetString(raw: string): string {
  // Neutralize Excel/Calc formula injection while leaving standard negative numbers untouched
  return /^[=+\-@\t\r]/.test(raw) && !/^-\d+(\.\d+)?$/.test(raw) ? `'${raw}` : raw;
}

function sanitizeExcelCell(value: CellPrimitive): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean') return value;
  return sanitizeSpreadsheetString(String(value));
}

function sanitizeCsvCell(value: CellPrimitive): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = sanitizeSpreadsheetString(raw);
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildRowsCsv(headers: string[], rows: Array<Array<CellPrimitive>>): string {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  rows.forEach((row) => {
    lines.push(row.map(sanitizeCsvCell).join(','));
  });
  return lines.join('\r\n');
}

function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function matchVehicle(fleet: Vehicle[], reservation: Reservation): Vehicle | undefined {
  return fleet.find((v) =>
    reservation.vehicleId ? v.id === reservation.vehicleId : v.nombre === reservation.auto
  );
}

function formatChecklistSummary(checklist?: InspectionChecklist | null): string {
  if (!checklist) return 'Pendiente';
  const items: Array<[keyof Omit<InspectionChecklist, 'observaciones'>, string]> = [
    ['carroceriaOk', 'Carrocería'],
    ['neumaticosOk', 'Neumáticos'],
    ['lucesOk', 'Luces'],
    ['vidriosOk', 'Vidrios'],
    ['auxilioGatoOk', 'Auxilio/Gato'],
    ['documentosOk', 'Documentos'],
    ['limpiezaOk', 'Limpieza'],
  ];
  const issues = items.filter(([key]) => !checklist[key]).map(([, label]) => label);
  const base = issues.length === 0 ? 'OK (7/7)' : `Obs: ${issues.join(', ')}`;
  return checklist.observaciones?.trim() ? `${base} — ${checklist.observaciones.trim()}` : base;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

interface ColumnSpec {
  header: string;
  width: number;
  numFmt?: string;
}

function createFormattedSheet(
  columns: ColumnSpec[],
  rows: SheetRow[],
  options?: { autoFilter?: boolean; totalRow?: SheetRow }
): XLSX.WorkSheet {
  const headers = columns.map((c) => c.header);
  const aoa: Array<Array<string | number | boolean>> = [headers];

  rows.forEach((row) => {
    aoa.push(columns.map((col) => sanitizeExcelCell(row[col.header])));
  });

  if (options?.totalRow) {
    aoa.push(columns.map((col) => sanitizeExcelCell(options.totalRow?.[col.header])));
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((c) => ({ wch: c.width }));

  // Apply numeric display formats on data + total rows
  const totalRowCount = aoa.length;
  for (let r = 1; r < totalRowCount; r++) {
    for (let c = 0; c < columns.length; c++) {
      const fmt = columns[c].numFmt;
      if (!fmt) continue;
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (cell && cell.t === 'n') {
        cell.z = fmt;
      }
    }
  }

  if (options?.autoFilter !== false && rows.length > 0) {
    const lastCol = XLSX.utils.encode_col(columns.length - 1);
    const lastFilterRow = rows.length + 1; // exclude totals row from autofilter sorting
    ws['!autofilter'] = { ref: `A1:${lastCol}${lastFilterRow}` };
  }

  return ws;
}

const CONTRACT_COLUMNS: ColumnSpec[] = [
  { header: 'Contrato ID', width: 13 },
  { header: 'Estado', width: 13 },
  { header: 'Fecha Registro', width: 14 },
  { header: 'Cliente', width: 25 },
  { header: 'CI / RUC', width: 15 },
  { header: 'WhatsApp', width: 17 },
  { header: 'Dirección', width: 24 },
  { header: 'Vehículo', width: 23 },
  { header: 'Placa', width: 11 },
  { header: 'Color', width: 16 },
  { header: 'Transmisión', width: 22 },
  { header: 'Retiro', width: 12 },
  { header: 'Hora Retiro', width: 11 },
  { header: 'Devolución', width: 12 },
  { header: 'Hora Devolución', width: 14 },
  { header: 'Días', width: 7, numFmt: '#,##0' },
  { header: 'Tarifa Diaria (BRL)', width: 17, numFmt: '#,##0.00' },
  { header: 'Descuento (%)', width: 13, numFmt: '0.0' },
  { header: 'Subtotal (BRL)', width: 15, numFmt: '#,##0.00' },
  { header: 'Cargos Extra (BRL)', width: 17, numFmt: '#,##0.00' },
  { header: 'Total Contrato (BRL)', width: 18, numFmt: '#,##0.00' },
  { header: 'Total Contrato (PYG)', width: 19, numFmt: '#,##0' },
  { header: 'Total Contrato (USD)', width: 18, numFmt: '#,##0.00' },
  { header: 'Seña Reserva (BRL)', width: 17, numFmt: '#,##0.00' },
  { header: 'Pagado (BRL)', width: 14, numFmt: '#,##0.00' },
  { header: 'Saldo Pendiente (BRL)', width: 19, numFmt: '#,##0.00' },
  { header: 'Depósito / Caución (BRL)', width: 21, numFmt: '#,##0.00' },
  { header: 'Depósito / Caución (PYG)', width: 21, numFmt: '#,##0' },
  { header: 'Estado Depósito', width: 17 },
  { header: 'Método Pago', width: 14 },
  { header: 'KM Salida', width: 12, numFmt: '#,##0' },
  { header: 'KM Retorno', width: 12, numFmt: '#,##0' },
  { header: 'KM Recorridos', width: 14, numFmt: '#,##0' },
  { header: 'Combustible Salida', width: 17 },
  { header: 'Combustible Retorno', width: 18 },
  { header: 'Firma Digital', width: 14 },
  { header: 'Checklist Entrega', width: 26 },
  { header: 'Checklist Retorno', width: 26 },
  { header: 'Observaciones', width: 32 },
];

const DEPOSIT_COLUMNS: ColumnSpec[] = [
  { header: 'Contrato ID', width: 13 },
  { header: 'Fecha Retiro', width: 13 },
  { header: 'Fecha Devolución', width: 15 },
  { header: 'Cliente', width: 25 },
  { header: 'CI / RUC', width: 15 },
  { header: 'WhatsApp', width: 17 },
  { header: 'Vehículo', width: 23 },
  { header: 'Placa', width: 11 },
  { header: 'Estado Contrato', width: 15 },
  { header: 'Seña Reserva (BRL)', width: 17, numFmt: '#,##0.00' },
  { header: 'Depósito / Caución (BRL)', width: 21, numFmt: '#,##0.00' },
  { header: 'Depósito / Caución (PYG)', width: 21, numFmt: '#,##0' },
  { header: 'Depósito / Caución (USD)', width: 21, numFmt: '#,##0.00' },
  { header: 'Estado Depósito', width: 17 },
  { header: 'Método Pago', width: 14 },
  { header: 'Observaciones', width: 30 },
];

function buildContractsSheet(
  reservations: Reservation[],
  fleet: Vehicle[],
  rates: ExchangeRates
): XLSX.WorkSheet {
  const rows: SheetRow[] = reservations.map((r) => {
    const veh = matchVehicle(fleet, r);
    const total = Number(r.total || 0);
    const pagado = Number(r.pagado || 0);
    const saldo = Math.max(0, total - pagado);
    const deposito = Number(r.depositoBrl || 0);
    const kmRecorridos =
      typeof r.kmSalida === 'number' && typeof r.kmRetorno === 'number' && r.kmRetorno >= r.kmSalida
        ? r.kmRetorno - r.kmSalida
        : '';

    return {
      'Contrato ID': r.id.slice(0, 8).toUpperCase(),
      Estado: r.status,
      'Fecha Registro': (r.fechaRegistro || '').slice(0, 10),
      Cliente: r.cliente,
      'CI / RUC': r.ci,
      WhatsApp: r.celular,
      Dirección: r.direccion || '',
      Vehículo: r.auto,
      Placa: veh?.placa || 'S/D',
      Color: veh?.color || 'S/D',
      Transmisión: veh?.transmision || 'S/D',
      Retiro: r.inicio,
      'Hora Retiro': r.horaInicio || '09:00',
      Devolución: r.fin,
      'Hora Devolución': r.horaFin || '09:00',
      Días: Number(r.dias || 0),
      'Tarifa Diaria (BRL)': round2(r.tarifaDiariaBrl),
      'Descuento (%)': round2(r.descuentoPorcentaje),
      'Subtotal (BRL)': round2(r.subtotalBrl),
      'Cargos Extra (BRL)': round2(r.cargosExtraBrl),
      'Total Contrato (BRL)': round2(total),
      'Total Contrato (PYG)': Math.round(total * rates.PYG),
      'Total Contrato (USD)': round2(total * rates.USD),
      'Seña Reserva (BRL)': round2(r.reservaMonto),
      'Pagado (BRL)': round2(pagado),
      'Saldo Pendiente (BRL)': round2(saldo),
      'Depósito / Caución (BRL)': round2(deposito),
      'Depósito / Caución (PYG)': Math.round(deposito * rates.PYG),
      'Estado Depósito': r.depositoEstado,
      'Método Pago': r.metodoPago,
      'KM Salida': r.kmSalida ?? '',
      'KM Retorno': r.kmRetorno ?? '',
      'KM Recorridos': kmRecorridos,
      'Combustible Salida': r.combustibleSalida || 'Lleno',
      'Combustible Retorno': r.combustibleRetorno || '',
      'Firma Digital': r.signature ? 'Registrada' : 'Sin firma',
      'Checklist Entrega': formatChecklistSummary(r.checklistEntrega),
      'Checklist Retorno': formatChecklistSummary(r.checklistRetorno),
      Observaciones: r.notas || '',
    };
  });

  const active = reservations.filter((r) => r.status !== 'Cancelada');
  const sumTotal = active.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const sumPaid = active.reduce((acc, r) => acc + Number(r.pagado || 0), 0);
  const sumExtra = active.reduce((acc, r) => acc + Number(r.cargosExtraBrl || 0), 0);
  const sumSub = active.reduce((acc, r) => acc + Number(r.subtotalBrl || 0), 0);
  const sumSena = active.reduce((acc, r) => acc + Number(r.reservaMonto || 0), 0);
  const sumDep = active
    .filter((r) => r.depositoEstado !== 'Exonerado')
    .reduce((acc, r) => acc + Number(r.depositoBrl || 0), 0);
  const sumDays = active.reduce((acc, r) => acc + Number(r.dias || 0), 0);

  const totalRow: SheetRow | undefined =
    reservations.length > 0
      ? {
          'Contrato ID': 'TOTAL ACTIVO',
          Estado: `${active.length} de ${reservations.length}`,
          Días: sumDays,
          'Subtotal (BRL)': round2(sumSub),
          'Cargos Extra (BRL)': round2(sumExtra),
          'Total Contrato (BRL)': round2(sumTotal),
          'Total Contrato (PYG)': Math.round(sumTotal * rates.PYG),
          'Total Contrato (USD)': round2(sumTotal * rates.USD),
          'Seña Reserva (BRL)': round2(sumSena),
          'Pagado (BRL)': round2(sumPaid),
          'Saldo Pendiente (BRL)': round2(Math.max(0, sumTotal - sumPaid)),
          'Depósito / Caución (BRL)': round2(sumDep),
          'Depósito / Caución (PYG)': Math.round(sumDep * rates.PYG),
        }
      : undefined;

  return createFormattedSheet(CONTRACT_COLUMNS, rows, { totalRow });
}

function buildDepositsSheet(
  reservations: Reservation[],
  fleet: Vehicle[],
  rates: ExchangeRates
): XLSX.WorkSheet {
  const active = reservations.filter((r) => r.status !== 'Cancelada');
  const rows: SheetRow[] = active.map((r) => {
    const veh = matchVehicle(fleet, r);
    const dep = Number(r.depositoBrl || 0);
    return {
      'Contrato ID': r.id.slice(0, 8).toUpperCase(),
      'Fecha Retiro': r.inicio,
      'Fecha Devolución': r.fin,
      Cliente: r.cliente,
      'CI / RUC': r.ci,
      WhatsApp: r.celular,
      Vehículo: r.auto,
      Placa: veh?.placa || 'S/D',
      'Estado Contrato': r.status,
      'Seña Reserva (BRL)': round2(r.reservaMonto),
      'Depósito / Caución (BRL)': round2(dep),
      'Depósito / Caución (PYG)': Math.round(dep * rates.PYG),
      'Depósito / Caución (USD)': round2(dep * rates.USD),
      'Estado Depósito': r.depositoEstado,
      'Método Pago': r.metodoPago,
      Observaciones: r.notas || '',
    };
  });

  const nonExempt = active.filter((r) => r.depositoEstado !== 'Exonerado');
  const sumSena = active.reduce((acc, r) => acc + Number(r.reservaMonto || 0), 0);
  const sumDep = nonExempt.reduce((acc, r) => acc + Number(r.depositoBrl || 0), 0);

  const totalRow: SheetRow | undefined =
    active.length > 0
      ? {
          'Contrato ID': 'TOTAL',
          'Estado Contrato': `${active.length} activos`,
          'Seña Reserva (BRL)': round2(sumSena),
          'Depósito / Caución (BRL)': round2(sumDep),
          'Depósito / Caución (PYG)': Math.round(sumDep * rates.PYG),
          'Depósito / Caución (USD)': round2(sumDep * rates.USD),
        }
      : undefined;

  return createFormattedSheet(DEPOSIT_COLUMNS, rows, { totalRow });
}

function sumDepositsByStatus(reservations: Reservation[], status: Reservation['depositoEstado']): number {
  return reservations
    .filter((r) => r.depositoEstado === status)
    .reduce((acc, r) => acc + Number(r.depositoBrl || 0), 0);
}

export function buildAccountingWorkbook({
  data,
  rates,
}: {
  data: AppData;
  rates: ExchangeRates;
}): XLSX.WorkBook {
  const today = new Date().toISOString().slice(0, 10);
  const monthly = computeMonthlyFleetMetrics(data, rates, 12);
  const activeReservations = data.reservations.filter((r) => r.status !== 'Cancelada');
  const cancelledCount = data.reservations.length - activeReservations.length;

  const totalBilledBrl = activeReservations.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const totalCollectedBrl = activeReservations.reduce((acc, r) => acc + Number(r.pagado || 0), 0);
  const totalReceivablesBrl = Math.max(0, totalBilledBrl - totalCollectedBrl);
  const totalSenasBrl = activeReservations.reduce((acc, r) => acc + Number(r.reservaMonto || 0), 0);

  const heldDepositsBrl = sumDepositsByStatus(activeReservations, 'Retenido');
  const returnedDepositsBrl = sumDepositsByStatus(activeReservations, 'Devuelto');
  const appliedDepositsBrl = sumDepositsByStatus(activeReservations, 'Aplicado a Daños');
  const pendingDepositsBrl = sumDepositsByStatus(activeReservations, 'Pendiente');
  const totalDepositsBrl =
    heldDepositsBrl + returnedDepositsBrl + appliedDepositsBrl + pendingDepositsBrl;

  const totalExpensesBrl = data.expenses.reduce(
    (acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto),
    0
  );
  const netProfitBrl = totalBilledBrl - totalExpensesBrl;
  const totalCashInHandBrl = totalCollectedBrl + heldDepositsBrl + appliedDepositsBrl;
  const avgOccupancy =
    monthly.length > 0
      ? Number((monthly.reduce((acc, m) => acc + m.ocupacionPct, 0) / monthly.length).toFixed(1))
      : 0;

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `JM Alquiler — Reporte Financiero y Contratos (${today})`,
    Subject: 'Auditoría contable, evolución mensual de ingresos y depósitos, y libro de contratos',
    Author: 'JM Alquiler',
    CreatedDate: new Date(),
  };

  // 1. Resumen Ejecutivo
  const summaryColumns: ColumnSpec[] = [
    { header: 'Indicador Ejecutivo', width: 38 },
    { header: 'Valor (BRL)', width: 18, numFmt: '#,##0.00' },
    { header: 'Valor (PYG)', width: 20, numFmt: '#,##0' },
    { header: 'Valor (USD)', width: 16, numFmt: '#,##0.00' },
    { header: 'Detalle / Referencia', width: 34 },
  ];
  const summaryRows: SheetRow[] = [
    {
      'Indicador Ejecutivo': 'Empresa / Sede',
      'Valor (BRL)': 'JM Alquiler',
      'Detalle / Referencia': `Ciudad del Este, Paraguay · Emitido ${today}`,
    },
    {
      'Indicador Ejecutivo': 'Cotización Aplicada (base 1 BRL)',
      'Valor (BRL)': 1,
      'Valor (PYG)': Math.round(rates.PYG),
      'Valor (USD)': round2(rates.USD),
      'Detalle / Referencia': 'Tipo de cambio vigente al exportar',
    },
    {
      'Indicador Ejecutivo': 'Alquileres Facturados (Activos)',
      'Valor (BRL)': round2(totalBilledBrl),
      'Valor (PYG)': Math.round(totalBilledBrl * rates.PYG),
      'Valor (USD)': round2(totalBilledBrl * rates.USD),
      'Detalle / Referencia': `${activeReservations.length} contratos activos (${cancelledCount} cancelados)`,
    },
    {
      'Indicador Ejecutivo': 'Alquileres Cobrados',
      'Valor (BRL)': round2(totalCollectedBrl),
      'Valor (PYG)': Math.round(totalCollectedBrl * rates.PYG),
      'Valor (USD)': round2(totalCollectedBrl * rates.USD),
      'Detalle / Referencia': `${totalBilledBrl > 0 ? Math.round((totalCollectedBrl / totalBilledBrl) * 100) : 0}% cobrado sobre facturación`,
    },
    {
      'Indicador Ejecutivo': 'Saldo Pendiente por Cobrar',
      'Valor (BRL)': round2(totalReceivablesBrl),
      'Valor (PYG)': Math.round(totalReceivablesBrl * rates.PYG),
      'Valor (USD)': round2(totalReceivablesBrl * rates.USD),
      'Detalle / Referencia': 'Cuentas por cobrar de alquileres',
    },
    {
      'Indicador Ejecutivo': 'Señas / Adelantos de Reserva',
      'Valor (BRL)': round2(totalSenasBrl),
      'Valor (PYG)': Math.round(totalSenasBrl * rates.PYG),
      'Valor (USD)': round2(totalSenasBrl * rates.USD),
      'Detalle / Referencia': 'Monto de bloqueo comprometido',
    },
    {
      'Indicador Ejecutivo': 'Depósitos / Cauciones Totales',
      'Valor (BRL)': round2(totalDepositsBrl),
      'Valor (PYG)': Math.round(totalDepositsBrl * rates.PYG),
      'Valor (USD)': round2(totalDepositsBrl * rates.USD),
      'Detalle / Referencia': 'Excluye contratos cancelados y exonerados',
    },
    {
      'Indicador Ejecutivo': 'Depósitos Retenidos en Garantía',
      'Valor (BRL)': round2(heldDepositsBrl),
      'Valor (PYG)': Math.round(heldDepositsBrl * rates.PYG),
      'Valor (USD)': round2(heldDepositsBrl * rates.USD),
      'Detalle / Referencia': 'Pasivo reembolsable en custodia',
    },
    {
      'Indicador Ejecutivo': 'Depósitos Devueltos al Cliente',
      'Valor (BRL)': round2(returnedDepositsBrl),
      'Valor (PYG)': Math.round(returnedDepositsBrl * rates.PYG),
      'Valor (USD)': round2(returnedDepositsBrl * rates.USD),
      'Detalle / Referencia': 'Garantías cerradas y reintegradas',
    },
    {
      'Indicador Ejecutivo': 'Depósitos Aplicados a Daños',
      'Valor (BRL)': round2(appliedDepositsBrl),
      'Valor (PYG)': Math.round(appliedDepositsBrl * rates.PYG),
      'Valor (USD)': round2(appliedDepositsBrl * rates.USD),
      'Detalle / Referencia': 'Retención ejecutada por liquidación',
    },
    {
      'Indicador Ejecutivo': 'Depósitos Pendientes de Cobro',
      'Valor (BRL)': round2(pendingDepositsBrl),
      'Valor (PYG)': Math.round(pendingDepositsBrl * rates.PYG),
      'Valor (USD)': round2(pendingDepositsBrl * rates.USD),
      'Detalle / Referencia': 'A percibir al momento del retiro',
    },
    {
      'Indicador Ejecutivo': 'Flujo Recibido (Cobrados + Dep. Ret./Apl.)',
      'Valor (BRL)': round2(totalCashInHandBrl),
      'Valor (PYG)': Math.round(totalCashInHandBrl * rates.PYG),
      'Valor (USD)': round2(totalCashInHandBrl * rates.USD),
      'Detalle / Referencia': 'Liquidez bruta ingresada',
    },
    {
      'Indicador Ejecutivo': 'Gastos Operativos Totales',
      'Valor (BRL)': round2(totalExpensesBrl),
      'Valor (PYG)': Math.round(totalExpensesBrl * rates.PYG),
      'Valor (USD)': round2(totalExpensesBrl * rates.USD),
      'Detalle / Referencia': `${data.expenses.length} egresos registrados`,
    },
    {
      'Indicador Ejecutivo': 'Utilidad Neta Operativa',
      'Valor (BRL)': round2(netProfitBrl),
      'Valor (PYG)': Math.round(netProfitBrl * rates.PYG),
      'Valor (USD)': round2(netProfitBrl * rates.USD),
      'Detalle / Referencia': `Margen ${totalBilledBrl > 0 ? Math.round((netProfitBrl / totalBilledBrl) * 100) : 0}% (no incluye garantías retenidas)`,
    },
    {
      'Indicador Ejecutivo': 'Ocupación Promedio Flota (12M)',
      'Valor (BRL)': `${avgOccupancy}%`,
      'Detalle / Referencia': `${data.fleet.length} unidades · ${data.fixedClients.length} clientes fijos`,
    },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    createFormattedSheet(summaryColumns, summaryRows, { autoFilter: false }),
    'Resumen Ejecutivo'
  );

  // 2. Evolución Mensual — Ingresos por Alquileres, Depósitos y Ocupación
  const monthlyColumns: ColumnSpec[] = [
    { header: 'Mes', width: 11 },
    { header: 'Período', width: 10 },
    { header: 'Contratos', width: 11, numFmt: '#,##0' },
    { header: 'Alquileres Fact. (BRL)', width: 20, numFmt: '#,##0.00' },
    { header: 'Alquileres Fact. (PYG)', width: 21, numFmt: '#,##0' },
    { header: 'Alquileres Cobr. (BRL)', width: 20, numFmt: '#,##0.00' },
    { header: 'Saldo x Cobrar (BRL)', width: 19, numFmt: '#,##0.00' },
    { header: 'Señas Reserva (BRL)', width: 18, numFmt: '#,##0.00' },
    { header: 'Depósitos Totales (BRL)', width: 21, numFmt: '#,##0.00' },
    { header: 'Depósitos Totales (PYG)', width: 21, numFmt: '#,##0' },
    { header: 'Dep. Retenidos (BRL)', width: 19, numFmt: '#,##0.00' },
    { header: 'Dep. Devueltos (BRL)', width: 19, numFmt: '#,##0.00' },
    { header: 'Dep. Aplicados (BRL)', width: 19, numFmt: '#,##0.00' },
    { header: 'Dep. Pendientes (BRL)', width: 19, numFmt: '#,##0.00' },
    { header: 'Flujo Recibido (BRL)', width: 19, numFmt: '#,##0.00' },
    { header: 'Gastos (BRL)', width: 14, numFmt: '#,##0.00' },
    { header: 'Utilidad Neta (BRL)', width: 18, numFmt: '#,##0.00' },
    { header: 'Días Ocupados', width: 14, numFmt: '#,##0' },
    { header: 'Días Flota', width: 12, numFmt: '#,##0' },
    { header: 'Ocupación (%)', width: 14, numFmt: '0.0' },
  ];
  const monthlyRows: SheetRow[] = monthly.map((m) => ({
    Mes: m.label,
    Período: m.monthKey,
    Contratos: m.contratos,
    'Alquileres Fact. (BRL)': m.ingresos,
    'Alquileres Fact. (PYG)': Math.round(m.ingresos * rates.PYG),
    'Alquileres Cobr. (BRL)': m.cobrado,
    'Saldo x Cobrar (BRL)': m.pendienteCobro,
    'Señas Reserva (BRL)': m.senasReserva,
    'Depósitos Totales (BRL)': m.depositosTotal,
    'Depósitos Totales (PYG)': Math.round(m.depositosTotal * rates.PYG),
    'Dep. Retenidos (BRL)': m.depositosRetenidos,
    'Dep. Devueltos (BRL)': m.depositosDevueltos,
    'Dep. Aplicados (BRL)': m.depositosAplicados,
    'Dep. Pendientes (BRL)': m.depositosPendientes,
    'Flujo Recibido (BRL)': m.flujoTotalRecibido,
    'Gastos (BRL)': m.gastos,
    'Utilidad Neta (BRL)': m.utilidad,
    'Días Ocupados': m.diasOcupados,
    'Días Flota': m.diasDisponibles,
    'Ocupación (%)': m.ocupacionPct,
  }));
  const sumM = <K extends keyof (typeof monthly)[number]>(key: K) =>
    monthly.reduce((acc, m) => acc + Number(m[key] || 0), 0);
  const monthlyTotalRow: SheetRow = {
    Mes: 'TOTAL 12M',
    Período: '',
    Contratos: sumM('contratos'),
    'Alquileres Fact. (BRL)': sumM('ingresos'),
    'Alquileres Fact. (PYG)': Math.round(sumM('ingresos') * rates.PYG),
    'Alquileres Cobr. (BRL)': sumM('cobrado'),
    'Saldo x Cobrar (BRL)': sumM('pendienteCobro'),
    'Señas Reserva (BRL)': sumM('senasReserva'),
    'Depósitos Totales (BRL)': sumM('depositosTotal'),
    'Depósitos Totales (PYG)': Math.round(sumM('depositosTotal') * rates.PYG),
    'Dep. Retenidos (BRL)': sumM('depositosRetenidos'),
    'Dep. Devueltos (BRL)': sumM('depositosDevueltos'),
    'Dep. Aplicados (BRL)': sumM('depositosAplicados'),
    'Dep. Pendientes (BRL)': sumM('depositosPendientes'),
    'Flujo Recibido (BRL)': sumM('flujoTotalRecibido'),
    'Gastos (BRL)': sumM('gastos'),
    'Utilidad Neta (BRL)': sumM('utilidad'),
    'Días Ocupados': sumM('diasOcupados'),
    'Días Flota': sumM('diasDisponibles'),
    'Ocupación (%)': avgOccupancy,
  };
  XLSX.utils.book_append_sheet(
    wb,
    createFormattedSheet(monthlyColumns, monthlyRows, { totalRow: monthlyTotalRow }),
    'Ingresos y Depositos'
  );

  // 3. Contratos de Alquiler (completo)
  XLSX.utils.book_append_sheet(
    wb,
    buildContractsSheet(data.reservations, data.fleet, rates),
    'Contratos de Alquiler'
  );

  // 4. Control de Depósitos / Cauciones
  XLSX.utils.book_append_sheet(
    wb,
    buildDepositsSheet(data.reservations, data.fleet, rates),
    'Control de Depositos'
  );

  // 5. Libro de Gastos Operativos
  const expColumns: ColumnSpec[] = [
    { header: 'Fecha', width: 12 },
    { header: 'Vehículo', width: 23 },
    { header: 'Placa', width: 11 },
    { header: 'Categoría', width: 16 },
    { header: 'Concepto', width: 34 },
    { header: 'Monto Original', width: 16, numFmt: '#,##0.00' },
    { header: 'Moneda', width: 9 },
    { header: 'Equivalente (BRL)', width: 17, numFmt: '#,##0.00' },
    { header: 'Equivalente (PYG)', width: 19, numFmt: '#,##0' },
    { header: 'Equivalente (USD)', width: 17, numFmt: '#,##0.00' },
  ];
  const expRows: SheetRow[] = data.expenses.map((e) => {
    const veh = e.vehicleId ? data.fleet.find((v) => v.id === e.vehicleId) : undefined;
    const brl = e.moneda === 'PYG' ? round2(e.monto / rates.PYG) : round2(e.monto);
    return {
      Fecha: e.fecha,
      Vehículo: e.vehicleName || veh?.nombre || 'General Flota',
      Placa: veh?.placa || '-',
      Categoría: e.categoria,
      Concepto: e.descripcion,
      'Monto Original': round2(e.monto),
      Moneda: e.moneda,
      'Equivalente (BRL)': brl,
      'Equivalente (PYG)': Math.round(brl * rates.PYG),
      'Equivalente (USD)': round2(brl * rates.USD),
    };
  });
  const expTotalRow: SheetRow | undefined =
    data.expenses.length > 0
      ? {
          Fecha: 'TOTAL',
          Concepto: `${data.expenses.length} movimiento(s)`,
          'Equivalente (BRL)': round2(totalExpensesBrl),
          'Equivalente (PYG)': Math.round(totalExpensesBrl * rates.PYG),
          'Equivalente (USD)': round2(totalExpensesBrl * rates.USD),
        }
      : undefined;
  XLSX.utils.book_append_sheet(
    wb,
    createFormattedSheet(expColumns, expRows, { totalRow: expTotalRow }),
    'Libro de Gastos'
  );

  // 6. Flota y Rentabilidad
  const fleetColumns: ColumnSpec[] = [
    { header: 'Vehículo', width: 24 },
    { header: 'Placa', width: 11 },
    { header: 'Color', width: 16 },
    { header: 'Plazas', width: 8, numFmt: '#,##0' },
    { header: 'Estado', width: 12 },
    { header: 'Tarifa Diaria (BRL)', width: 17, numFmt: '#,##0.00' },
    { header: 'Contratos Activos', width: 16, numFmt: '#,##0' },
    { header: 'Días Alquilados', width: 15, numFmt: '#,##0' },
    { header: 'Alquileres (BRL)', width: 16, numFmt: '#,##0.00' },
    { header: 'Dep. Retenidos (BRL)', width: 19, numFmt: '#,##0.00' },
    { header: 'Gastos (BRL)', width: 14, numFmt: '#,##0.00' },
    { header: 'Utilidad Neta (BRL)', width: 18, numFmt: '#,##0.00' },
    { header: 'Odómetro (KM)', width: 14, numFmt: '#,##0' },
    { header: 'Próx. Service (KM)', width: 17, numFmt: '#,##0' },
    { header: 'Venc. Seguro', width: 13 },
    { header: 'Venc. Habilitación', width: 16 },
  ];
  const fleetRows: SheetRow[] = data.fleet.map((v) => {
    const carRes = activeReservations.filter((r) =>
      r.vehicleId ? r.vehicleId === v.id : r.auto === v.nombre
    );
    const rev = carRes.reduce((acc, r) => acc + Number(r.total || 0), 0);
    const heldDep = sumDepositsByStatus(carRes, 'Retenido');
    const days = carRes.reduce((acc, r) => acc + Number(r.dias || 0), 0);
    const exp = data.expenses
      .filter((e) => e.vehicleId === v.id)
      .reduce((acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto), 0);
    return {
      Vehículo: v.nombre,
      Placa: v.placa,
      Color: v.color,
      Plazas: v.pasajeros,
      Estado: v.estado,
      'Tarifa Diaria (BRL)': round2(v.precio),
      'Contratos Activos': carRes.length,
      'Días Alquilados': days,
      'Alquileres (BRL)': round2(rev),
      'Dep. Retenidos (BRL)': round2(heldDep),
      'Gastos (BRL)': round2(exp),
      'Utilidad Neta (BRL)': round2(rev - exp),
      'Odómetro (KM)': Number(v.kilometrajeActual || 0),
      'Próx. Service (KM)': Number(v.proximoServiceKm || 0),
      'Venc. Seguro': v.vencimientoSeguro || '',
      'Venc. Habilitación': v.vencimientoHabilitacion || '',
    };
  });
  const fleetTotalRow: SheetRow | undefined =
    data.fleet.length > 0
      ? {
          Vehículo: 'TOTAL FLOTA',
          Placa: `${data.fleet.length} unid.`,
          'Contratos Activos': activeReservations.length,
          'Días Alquilados': activeReservations.reduce((acc, r) => acc + Number(r.dias || 0), 0),
          'Alquileres (BRL)': round2(totalBilledBrl),
          'Dep. Retenidos (BRL)': round2(heldDepositsBrl),
          'Gastos (BRL)': round2(totalExpensesBrl),
          'Utilidad Neta (BRL)': round2(netProfitBrl),
        }
      : undefined;
  XLSX.utils.book_append_sheet(
    wb,
    createFormattedSheet(fleetColumns, fleetRows, { totalRow: fleetTotalRow }),
    'Flota y Rentabilidad'
  );

  // 7. Clientes Fijos
  const clientColumns: ColumnSpec[] = [
    { header: 'Nombre Completo', width: 26 },
    { header: 'CI / RUC', width: 15 },
    { header: 'WhatsApp', width: 17 },
    { header: 'Email', width: 24 },
    { header: 'Ciudad / País', width: 20 },
    { header: 'Dirección', width: 24 },
    { header: 'Licencia', width: 15 },
    { header: 'Venc. Licencia', width: 14 },
    { header: 'Categoría', width: 13 },
    { header: 'Descuento (%)', width: 13, numFmt: '0.0' },
    { header: 'Exonerado Caución', width: 17 },
    { header: 'Alquileres', width: 11, numFmt: '#,##0' },
    { header: 'Gasto Acum. (BRL)', width: 17, numFmt: '#,##0.00' },
    { header: 'Notas', width: 28 },
  ];
  const clientRows: SheetRow[] = data.fixedClients.map((c: FixedClient) => ({
    'Nombre Completo': c.fullName,
    'CI / RUC': c.documentId,
    WhatsApp: c.phone,
    Email: c.email || '',
    'Ciudad / País': c.cityCountry,
    Dirección: c.address,
    Licencia: c.driverLicenseNumber || '',
    'Venc. Licencia': c.driverLicenseExpiry || '',
    Categoría: c.tier,
    'Descuento (%)': round2(c.discountPercent),
    'Exonerado Caución': c.depositExempt ? 'Sí' : 'No',
    Alquileres: Number(c.totalRentals || 0),
    'Gasto Acum. (BRL)': round2(c.totalSpentBrl),
    Notas: c.notes || '',
  }));
  XLSX.utils.book_append_sheet(wb, createFormattedSheet(clientColumns, clientRows), 'Clientes Fijos');

  // 8. Historial de Mantenimiento
  const maintColumns: ColumnSpec[] = [
    { header: 'Fecha', width: 12 },
    { header: 'Vehículo', width: 23 },
    { header: 'Tipo', width: 16 },
    { header: 'Kilometraje', width: 13, numFmt: '#,##0' },
    { header: 'Próx. Service (KM)', width: 17, numFmt: '#,##0' },
    { header: 'Próxima Fecha', width: 14 },
    { header: 'Taller / Proveedor', width: 22 },
    { header: 'Descripción', width: 34 },
    { header: 'Costo (BRL)', width: 14, numFmt: '#,##0.00' },
    { header: 'Costo (PYG)', width: 16, numFmt: '#,##0' },
  ];
  const maintRows: SheetRow[] = data.maintenanceLogs.map((m) => ({
    Fecha: m.fecha,
    Vehículo: m.vehicleName,
    Tipo: m.tipo,
    Kilometraje: Number(m.kilometraje || 0),
    'Próx. Service (KM)': m.proximoServiceKm ?? '',
    'Próxima Fecha': m.proximaFecha || '',
    'Taller / Proveedor': m.taller || '',
    Descripción: m.descripcion,
    'Costo (BRL)': round2(m.costoBrl),
    'Costo (PYG)': Math.round(Number(m.costoBrl || 0) * rates.PYG),
  }));
  const sumMaintBrl = data.maintenanceLogs.reduce((acc, m) => acc + Number(m.costoBrl || 0), 0);
  const maintTotalRow: SheetRow | undefined =
    data.maintenanceLogs.length > 0
      ? {
          Fecha: 'TOTAL',
          Descripción: `${data.maintenanceLogs.length} intervención(es)`,
          'Costo (BRL)': round2(sumMaintBrl),
          'Costo (PYG)': Math.round(sumMaintBrl * rates.PYG),
        }
      : undefined;
  XLSX.utils.book_append_sheet(
    wb,
    createFormattedSheet(maintColumns, maintRows, { totalRow: maintTotalRow }),
    'Mantenimiento'
  );

  return wb;
}

export function downloadAccountingExcel({ data, rates }: { data: AppData; rates: ExchangeRates }) {
  const today = new Date().toISOString().slice(0, 10);
  const wb = buildAccountingWorkbook({ data, rates });
  XLSX.writeFile(wb, `JM_Alquiler_Reporte_Financiero_Contratos_${today}.xlsx`);
}

export function downloadContractsExcel({
  reservations,
  fleet,
  rates,
  filterLabel,
}: {
  reservations: Reservation[];
  fleet: Vehicle[];
  rates: ExchangeRates;
  filterLabel?: string;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const active = reservations.filter((r) => r.status !== 'Cancelada');
  const sumTotal = active.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const sumPaid = active.reduce((acc, r) => acc + Number(r.pagado || 0), 0);
  const sumHeld = sumDepositsByStatus(active, 'Retenido');
  const sumReturned = sumDepositsByStatus(active, 'Devuelto');
  const sumApplied = sumDepositsByStatus(active, 'Aplicado a Daños');
  const sumPendingDep = sumDepositsByStatus(active, 'Pendiente');

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `JM Alquiler — Contratos de Alquiler (${today})`,
    Author: 'JM Alquiler',
    CreatedDate: new Date(),
  };

  XLSX.utils.book_append_sheet(
    wb,
    buildContractsSheet(reservations, fleet, rates),
    'Contratos de Alquiler'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildDepositsSheet(reservations, fleet, rates),
    'Control de Depositos'
  );

  const summaryCols: ColumnSpec[] = [
    { header: 'Concepto', width: 34 },
    { header: 'Valor (BRL)', width: 17, numFmt: '#,##0.00' },
    { header: 'Valor (PYG)', width: 19, numFmt: '#,##0' },
    { header: 'Referencia', width: 28 },
  ];
  const summaryRows: SheetRow[] = [
    { Concepto: 'Fecha de Exportación', 'Valor (BRL)': today, Referencia: filterLabel || 'Todos los contratos' },
    { Concepto: 'Contratos Exportados', 'Valor (BRL)': reservations.length, Referencia: `${active.length} activos` },
    {
      Concepto: 'Total Alquileres Activos',
      'Valor (BRL)': round2(sumTotal),
      'Valor (PYG)': Math.round(sumTotal * rates.PYG),
      Referencia: '',
    },
    {
      Concepto: 'Total Cobrado',
      'Valor (BRL)': round2(sumPaid),
      'Valor (PYG)': Math.round(sumPaid * rates.PYG),
      Referencia: '',
    },
    {
      Concepto: 'Saldo Pendiente por Cobrar',
      'Valor (BRL)': round2(Math.max(0, sumTotal - sumPaid)),
      'Valor (PYG)': Math.round(Math.max(0, sumTotal - sumPaid) * rates.PYG),
      Referencia: '',
    },
    {
      Concepto: 'Depósitos Retenidos',
      'Valor (BRL)': round2(sumHeld),
      'Valor (PYG)': Math.round(sumHeld * rates.PYG),
      Referencia: 'En garantía',
    },
    {
      Concepto: 'Depósitos Devueltos',
      'Valor (BRL)': round2(sumReturned),
      'Valor (PYG)': Math.round(sumReturned * rates.PYG),
      Referencia: 'Reintegrados',
    },
    {
      Concepto: 'Depósitos Aplicados a Daños',
      'Valor (BRL)': round2(sumApplied),
      'Valor (PYG)': Math.round(sumApplied * rates.PYG),
      Referencia: '',
    },
    {
      Concepto: 'Depósitos Pendientes',
      'Valor (BRL)': round2(sumPendingDep),
      'Valor (PYG)': Math.round(sumPendingDep * rates.PYG),
      Referencia: '',
    },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    createFormattedSheet(summaryCols, summaryRows, { autoFilter: false }),
    'Resumen Seleccion'
  );

  const safeSlug = filterLabel
    ? `_${filterLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`
    : '';
  XLSX.writeFile(wb, `JM_Alquiler_Contratos${safeSlug}_${today}.xlsx`);
}

export function downloadAccountingCsv({ data, rates }: { data: AppData; rates: ExchangeRates }) {
  const today = new Date().toISOString().slice(0, 10);
  const monthly = computeMonthlyFleetMetrics(data, rates, 12);
  const activeReservations = data.reservations.filter((r) => r.status !== 'Cancelada');
  const totalBilledBrl = activeReservations.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const totalCollectedBrl = activeReservations.reduce((acc, r) => acc + Number(r.pagado || 0), 0);
  const heldDepositsBrl = sumDepositsByStatus(activeReservations, 'Retenido');
  const totalDepositsBrl = activeReservations
    .filter((r) => r.depositoEstado !== 'Exonerado')
    .reduce((acc, r) => acc + Number(r.depositoBrl || 0), 0);
  const totalExpensesBrl = data.expenses.reduce(
    (acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto),
    0
  );

  const sectionMonthly = buildRowsCsv(
    [
      'Mes',
      'Contratos',
      'Dias Ocupados',
      'Dias Disponibles Flota',
      'Ocupacion (%)',
      'Alquileres Facturados (BRL)',
      'Cobrado (BRL)',
      'Depositos Totales (BRL)',
      'Depositos Retenidos (BRL)',
      'Depositos Devueltos (BRL)',
      'Gastos Operativos (BRL)',
      'Utilidad Neta (BRL)',
    ],
    monthly.map((m) => [
      m.label,
      m.contratos,
      m.diasOcupados,
      m.diasDisponibles,
      m.ocupacionPct,
      m.ingresos,
      m.cobrado,
      m.depositosTotal,
      m.depositosRetenidos,
      m.depositosDevueltos,
      m.gastos,
      m.utilidad,
    ])
  );

  const sectionReservations = buildRowsCsv(
    [
      'ID Contrato',
      'Fecha Registro',
      'Cliente',
      'CI / RUC',
      'Telefono',
      'Vehiculo',
      'Placa',
      'Color',
      'Fecha Retiro',
      'Fecha Devolucion',
      'Dias',
      'Tarifa Diaria BRL',
      'Descuento (%)',
      'Cargos Extra BRL',
      'Total Contrato BRL',
      'Total Contrato PYG',
      'Sena Reserva BRL',
      'Pagado BRL',
      'Saldo Pendiente BRL',
      'Deposito Caucion BRL',
      'Estado Deposito',
      'Metodo Pago',
      'Estado',
      'KM Salida',
      'KM Retorno',
      'Notas',
    ],
    data.reservations.map((r) => {
      const veh = matchVehicle(data.fleet, r);
      const saldo = Math.max(0, Number(r.total || 0) - Number(r.pagado || 0));
      return [
        r.id,
        (r.fechaRegistro || '').slice(0, 10),
        r.cliente,
        r.ci,
        r.celular,
        r.auto,
        veh?.placa || 'S/D',
        veh?.color || 'S/D',
        r.inicio,
        r.fin,
        r.dias,
        r.tarifaDiariaBrl,
        r.descuentoPorcentaje,
        r.cargosExtraBrl,
        r.total,
        Math.round(r.total * rates.PYG),
        r.reservaMonto,
        r.pagado,
        saldo,
        r.depositoBrl,
        r.depositoEstado,
        r.metodoPago,
        r.status,
        r.kmSalida ?? '',
        r.kmRetorno ?? '',
        r.notas || '',
      ];
    })
  );

  const sectionExpenses = buildRowsCsv(
    ['Fecha', 'Vehiculo', 'Categoria', 'Descripcion', 'Monto Original', 'Moneda', 'Equivalente BRL', 'Equivalente PYG'],
    data.expenses.map((e) => {
      const brl = e.moneda === 'PYG' ? round2(e.monto / rates.PYG) : round2(e.monto);
      return [
        e.fecha,
        e.vehicleName || 'General Flota',
        e.categoria,
        e.descripcion,
        e.monto,
        e.moneda,
        brl,
        Math.round(brl * rates.PYG),
      ];
    })
  );

  const summaryHeader = buildRowsCsv(
    ['Indicador Contable', 'Valor BRL', 'Valor Guaranies (PYG)', 'Referencia'],
    [
      ['Fecha Exportacion', '', '', today],
      ['Tipo Cambio Aplicado', 1, rates.PYG, `USD ${rates.USD.toFixed(2)}`],
      ['Total Alquileres Activos', round2(totalBilledBrl), Math.round(totalBilledBrl * rates.PYG), `${activeReservations.length} contratos`],
      ['Total Cobrado', round2(totalCollectedBrl), Math.round(totalCollectedBrl * rates.PYG), ''],
      ['Cuentas por Cobrar', round2(Math.max(0, totalBilledBrl - totalCollectedBrl)), Math.round(Math.max(0, totalBilledBrl - totalCollectedBrl) * rates.PYG), ''],
      ['Depositos Totales', round2(totalDepositsBrl), Math.round(totalDepositsBrl * rates.PYG), 'No exonerados'],
      ['Depositos Retenidos', round2(heldDepositsBrl), Math.round(heldDepositsBrl * rates.PYG), 'En garantia'],
      ['Total Gastos Operativos', round2(totalExpensesBrl), Math.round(totalExpensesBrl * rates.PYG), `${data.expenses.length} egresos`],
      ['Utilidad Neta', round2(totalBilledBrl - totalExpensesBrl), Math.round((totalBilledBrl - totalExpensesBrl) * rates.PYG), ''],
    ]
  );

  const combinedCsv =
    '\uFEFF' +
    [
      '"JM ALQUILER - AUDITORIA CONTABLE Y FINANCIERA"',
      summaryHeader,
      '',
      '"EVOLUCION MENSUAL DE INGRESOS, DEPOSITOS Y OCUPACION"',
      sectionMonthly,
      '',
      '"LIBRO DE RESERVAS Y CONTRATOS"',
      sectionReservations,
      '',
      '"LIBRO DE GASTOS OPERATIVOS"',
      sectionExpenses,
    ].join('\r\n');

  const blob = new Blob([combinedCsv], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, `JM_Alquiler_Auditoria_Contable_${today}.csv`);
}
