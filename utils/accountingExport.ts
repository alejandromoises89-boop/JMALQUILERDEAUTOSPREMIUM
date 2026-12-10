import * as XLSX from 'xlsx';
import { AppData, ExchangeRates } from '../types';
import { computeMonthlyFleetMetrics } from './analyticsUtils';

function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Protect spreadsheets against formula injection while keeping valid negative numbers intact
  const safe = /^[=+\-@\t\r]/.test(raw) && !/^-\d+(\.\d+)?$/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildRowsCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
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

export function downloadAccountingCsv({ data, rates }: { data: AppData; rates: ExchangeRates }) {
  const today = new Date().toISOString().slice(0, 10);
  const monthly = computeMonthlyFleetMetrics(data, rates, 12);
  const activeReservations = data.reservations.filter((r) => r.status !== 'Cancelada');
  const totalBilledBrl = activeReservations.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const totalCollectedBrl = activeReservations.reduce((acc, r) => acc + Number(r.pagado || 0), 0);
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
      'Ingresos Facturados (BRL)',
      'Cobrado (BRL)',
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
      'Fecha Retiro',
      'Fecha Devolucion',
      'Dias',
      'Tarifa Diaria BRL',
      'Descuento (%)',
      'Cargos Extra BRL',
      'Total Contrato BRL',
      'Total Contrato PYG',
      'Pagado BRL',
      'Saldo Pendiente BRL',
      'Caucion BRL',
      'Estado Caucion',
      'Metodo Pago',
      'Estado',
      'KM Salida',
      'KM Retorno',
      'Notas',
    ],
    data.reservations.map((r) => {
      const veh = data.fleet.find((v) => v.id === r.vehicleId || v.nombre === r.auto);
      const saldo = Math.max(0, Number(r.total || 0) - Number(r.pagado || 0));
      return [
        r.id,
        r.fechaRegistro.slice(0, 10),
        r.cliente,
        r.ci,
        r.celular,
        r.auto,
        veh?.placa || 'S/D',
        r.inicio,
        r.fin,
        r.dias,
        r.tarifaDiariaBrl,
        r.descuentoPorcentaje,
        r.cargosExtraBrl,
        r.total,
        Math.round(r.total * rates.PYG),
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
      const brl = e.moneda === 'PYG' ? Number((e.monto / rates.PYG).toFixed(2)) : e.monto;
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
      ['Total Facturado Activo', Number(totalBilledBrl.toFixed(2)), Math.round(totalBilledBrl * rates.PYG), `${activeReservations.length} contratos`],
      ['Total Cobrado', Number(totalCollectedBrl.toFixed(2)), Math.round(totalCollectedBrl * rates.PYG), ''],
      ['Cuentas por Cobrar', Number(Math.max(0, totalBilledBrl - totalCollectedBrl).toFixed(2)), Math.round(Math.max(0, totalBilledBrl - totalCollectedBrl) * rates.PYG), ''],
      ['Total Gastos Operativos', Number(totalExpensesBrl.toFixed(2)), Math.round(totalExpensesBrl * rates.PYG), `${data.expenses.length} egresos`],
      ['Utilidad Neta', Number((totalBilledBrl - totalExpensesBrl).toFixed(2)), Math.round((totalBilledBrl - totalExpensesBrl) * rates.PYG), ''],
    ]
  );

  const combinedCsv =
    '\uFEFF' +
    [
      '"JM ALQUILER - AUDITORIA CONTABLE Y FINANCIERA"',
      summaryHeader,
      '',
      '"EVOLUCION MENSUAL Y OCUPACION DE FLOTA"',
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

export function downloadAccountingExcel({ data, rates }: { data: AppData; rates: ExchangeRates }) {
  const today = new Date().toISOString().slice(0, 10);
  const monthly = computeMonthlyFleetMetrics(data, rates, 12);
  const activeReservations = data.reservations.filter((r) => r.status !== 'Cancelada');
  const totalBilledBrl = activeReservations.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const totalCollectedBrl = activeReservations.reduce((acc, r) => acc + Number(r.pagado || 0), 0);
  const totalExpensesBrl = data.expenses.reduce(
    (acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto),
    0
  );
  const netProfitBrl = totalBilledBrl - totalExpensesBrl;
  const heldDepositsBrl = activeReservations
    .filter((r) => r.depositoEstado === 'Retenido')
    .reduce((acc, r) => acc + Number(r.depositoBrl || 0), 0);
  const avgOccupancy =
    monthly.length > 0
      ? Number((monthly.reduce((acc, m) => acc + m.ocupacionPct, 0) / monthly.length).toFixed(1))
      : 0;

  const wb = XLSX.utils.book_new();

  // Sheet 1: Resumen Ejecutivo & Mensual
  const summaryRows = [
    { Concepto: 'Empresa / Razón Operativa', Valor_BRL: 'JM Alquiler — Ciudad del Este', Valor_PYG: '', Nota: `Emitido ${today}` },
    { Concepto: 'Tipo de Cambio Referencial', Valor_BRL: 1, Valor_PYG: rates.PYG, Nota: `1 BRL = USD ${rates.USD.toFixed(2)}` },
    { Concepto: 'Ingresos Facturados (Activos)', Valor_BRL: Number(totalBilledBrl.toFixed(2)), Valor_PYG: Math.round(totalBilledBrl * rates.PYG), Nota: `${activeReservations.length} contratos activos` },
    { Concepto: 'Total Cobrado', Valor_BRL: Number(totalCollectedBrl.toFixed(2)), Valor_PYG: Math.round(totalCollectedBrl * rates.PYG), Nota: '' },
    { Concepto: 'Saldo Pendiente por Cobrar', Valor_BRL: Number(Math.max(0, totalBilledBrl - totalCollectedBrl).toFixed(2)), Valor_PYG: Math.round(Math.max(0, totalBilledBrl - totalCollectedBrl) * rates.PYG), Nota: '' },
    { Concepto: 'Gastos Operativos Totales', Valor_BRL: Number(totalExpensesBrl.toFixed(2)), Valor_PYG: Math.round(totalExpensesBrl * rates.PYG), Nota: `${data.expenses.length} registros` },
    { Concepto: 'Utilidad Neta Estimada', Valor_BRL: Number(netProfitBrl.toFixed(2)), Valor_PYG: Math.round(netProfitBrl * rates.PYG), Nota: `Margen ${totalBilledBrl > 0 ? Math.round((netProfitBrl / totalBilledBrl) * 100) : 0}%` },
    { Concepto: 'Cauciones Retenidas en Garantía', Valor_BRL: Number(heldDepositsBrl.toFixed(2)), Valor_PYG: Math.round(heldDepositsBrl * rates.PYG), Nota: 'Pasivo reembolsable' },
    { Concepto: 'Ocupación Promedio Flota (12M)', Valor_BRL: `${avgOccupancy}%`, Valor_PYG: '', Nota: `${data.fleet.length} unidades en flota` },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 32 }, { wch: 18 }, { wch: 18 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen Ejecutivo');

  // Sheet 2: Evolución Mensual
  const monthlyRows = monthly.map((m) => ({
    Mes: m.label,
    Periodo: m.monthKey,
    Contratos: m.contratos,
    Dias_Ocupados: m.diasOcupados,
    Dias_Disponibles_Flota: m.diasDisponibles,
    Ocupacion_Pct: m.ocupacionPct,
    Ingresos_BRL: m.ingresos,
    Cobrado_BRL: m.cobrado,
    Gastos_BRL: m.gastos,
    Utilidad_Neta_BRL: m.utilidad,
    Ingresos_PYG: Math.round(m.ingresos * rates.PYG),
  }));
  const wsMonthly = XLSX.utils.json_to_sheet(monthlyRows);
  wsMonthly['!cols'] = [
    { wch: 12 }, { wch: 10 }, { wch: 11 }, { wch: 14 }, { wch: 20 },
    { wch: 14 }, { wch: 15 }, { wch: 15 }, { wch: 14 }, { wch: 18 }, { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMonthly, 'Evolucion Mensual');

  // Sheet 3: Reservas y Contratos
  const resRows = data.reservations.map((r) => {
    const veh = data.fleet.find((v) => v.id === r.vehicleId || v.nombre === r.auto);
    const saldo = Math.max(0, Number(r.total || 0) - Number(r.pagado || 0));
    return {
      Contrato_ID: r.id.slice(0, 8).toUpperCase(),
      Fecha_Registro: r.fechaRegistro.slice(0, 10),
      Cliente: r.cliente,
      Documento: r.ci,
      WhatsApp: r.celular,
      Direccion: r.direccion || '',
      Vehiculo: r.auto,
      Placa: veh?.placa || 'S/D',
      Retiro: r.inicio,
      Devolucion: r.fin,
      Dias: r.dias,
      Tarifa_Diaria_BRL: r.tarifaDiariaBrl,
      Descuento_Pct: r.descuentoPorcentaje,
      Cargos_Extra_BRL: r.cargosExtraBrl,
      Total_BRL: r.total,
      Total_PYG: Math.round(r.total * rates.PYG),
      Pagado_BRL: r.pagado,
      Saldo_Pendiente_BRL: saldo,
      Caucion_BRL: r.depositoBrl,
      Estado_Caucion: r.depositoEstado,
      Metodo_Pago: r.metodoPago,
      Estado: r.status,
      KM_Salida: r.kmSalida ?? '',
      KM_Retorno: r.kmRetorno ?? '',
      Observaciones: r.notas || '',
    };
  });
  const wsRes = XLSX.utils.json_to_sheet(resRows);
  wsRes['!cols'] = [
    { wch: 14 }, { wch: 14 }, { wch: 24 }, { wch: 15 }, { wch: 16 },
    { wch: 22 }, { wch: 22 }, { wch: 11 }, { wch: 12 }, { wch: 12 },
    { wch: 7 }, { wch: 15 }, { wch: 12 }, { wch: 15 }, { wch: 13 },
    { wch: 16 }, { wch: 13 }, { wch: 17 }, { wch: 13 }, { wch: 16 },
    { wch: 14 }, { wch: 13 }, { wch: 11 }, { wch: 11 }, { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRes, 'Reservas y Contratos');

  // Sheet 4: Gastos Operativos
  const expRows = data.expenses.map((e) => {
    const brl = e.moneda === 'PYG' ? Number((e.monto / rates.PYG).toFixed(2)) : e.monto;
    return {
      Fecha: e.fecha,
      Vehiculo: e.vehicleName || 'General Flota',
      Categoria: e.categoria,
      Concepto: e.descripcion,
      Monto_Original: e.monto,
      Moneda: e.moneda,
      Equivalente_BRL: brl,
      Equivalente_PYG: Math.round(brl * rates.PYG),
    };
  });
  const wsExp = XLSX.utils.json_to_sheet(expRows);
  wsExp['!cols'] = [
    { wch: 12 }, { wch: 22 }, { wch: 16 }, { wch: 32 }, { wch: 15 }, { wch: 9 }, { wch: 16 }, { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsExp, 'Libro de Gastos');

  // Sheet 5: Flota y Rentabilidad
  const fleetRows = data.fleet.map((v) => {
    const carRes = activeReservations.filter((r) => r.vehicleId === v.id || r.auto === v.nombre);
    const rev = carRes.reduce((acc, r) => acc + Number(r.total || 0), 0);
    const days = carRes.reduce((acc, r) => acc + Number(r.dias || 0), 0);
    const exp = data.expenses
      .filter((e) => e.vehicleId === v.id)
      .reduce((acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto), 0);
    return {
      Vehiculo: v.nombre,
      Placa: v.placa,
      Color: v.color,
      Pasajeros: v.pasajeros,
      Estado: v.estado,
      Tarifa_Diaria_BRL: v.precio,
      Odometro_KM: v.kilometrajeActual,
      Proximo_Service_KM: v.proximoServiceKm,
      Contratos_Activos: carRes.length,
      Dias_Alquilados: days,
      Ingresos_BRL: Number(rev.toFixed(2)),
      Gastos_BRL: Number(exp.toFixed(2)),
      Utilidad_Neta_BRL: Number((rev - exp).toFixed(2)),
    };
  });
  const wsFleet = XLSX.utils.json_to_sheet(fleetRows);
  wsFleet['!cols'] = [
    { wch: 24 }, { wch: 11 }, { wch: 15 }, { wch: 10 }, { wch: 12 },
    { wch: 16 }, { wch: 14 }, { wch: 17 }, { wch: 16 }, { wch: 14 },
    { wch: 14 }, { wch: 13 }, { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFleet, 'Flota y Rentabilidad');

  XLSX.writeFile(wb, `JM_Alquiler_Auditoria_Contable_${today}.xlsx`);
}
