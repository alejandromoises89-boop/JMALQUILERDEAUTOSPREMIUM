import type { AppData, ExchangeRates } from '../types';
import { daysUntil } from '../utils/dateUtils';

export const geminiService = {
  analyzeBusiness: async (data: AppData, rates: ExchangeRates): Promise<string> => {
    const activeReservations = data.reservations.filter((r) => r.status !== 'Cancelada');
    const totalRevenue = activeReservations.reduce((acc, r) => acc + Number(r.total || 0), 0);
    const totalCollected = activeReservations.reduce((acc, r) => acc + Number(r.pagado || 0), 0);
    const pendingReceivables = Math.max(0, totalRevenue - totalCollected);
    const heldDeposits = activeReservations
      .filter((r) => r.depositoEstado === 'Retenido')
      .reduce((acc, r) => acc + Number(r.depositoBrl || 0), 0);

    const totalExpenses = data.expenses.reduce(
      (acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto),
      0
    );
    const netProfit = totalRevenue - totalExpenses;
    const marginPct = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;

    const unitStats = data.fleet.map((v) => {
      const unitRes = activeReservations.filter((r) =>
        r.vehicleId ? r.vehicleId === v.id : r.auto === v.nombre
      );
      const rev = unitRes.reduce((acc, r) => acc + Number(r.total || 0), 0);
      const exp = data.expenses
        .filter((e) => e.vehicleId === v.id)
        .reduce((acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto), 0);
      return {
        label: `${v.nombre} (${v.placa})`,
        rev,
        exp,
        net: rev - exp,
        kmLeft: Number(v.proximoServiceKm || 0) - Number(v.kilometrajeActual || 0),
        vehicle: v,
      };
    });

    const topUnit = [...unitStats].sort((a, b) => b.net - a.net)[0];
    const serviceAlerts = unitStats
      .filter((u) => Number(u.vehicle.proximoServiceKm || 0) > 0 && u.kmLeft <= 2000)
      .map((u) =>
        u.kmLeft <= 0
          ? `• ${u.label}: service vencido por ${Math.abs(u.kmLeft).toLocaleString('es-PY')} km.`
          : `• ${u.label}: faltan ${u.kmLeft.toLocaleString('es-PY')} km para el próximo service.`
      );

    const docAlerts: string[] = [];
    const docFields: Array<[keyof AppData['fleet'][number], string]> = [
      ['vencimientoSeguro', 'Seguro'],
      ['vencimientoHabilitacion', 'Habilitación'],
      ['vencimientoCartaVerde', 'Carta Verde'],
      ['vencimientoCuota', 'Cuota'],
    ];
    data.fleet.forEach((v) => {
      docFields.forEach(([field, label]) => {
        const val = v[field];
        if (typeof val !== 'string' || !val) return;
        const d = daysUntil(val);
        if (d !== null && d <= 20) {
          docAlerts.push(
            d < 0
              ? `• ${v.nombre} (${v.placa}) — ${label} vencido hace ${Math.abs(d)} día(s).`
              : `• ${v.nombre} (${v.placa}) — ${label} vence en ${d} día(s).`
          );
        }
      });
    });

    const fmt = (brl: number) =>
      `R$ ${Math.round(brl).toLocaleString('es-PY')} (Gs. ${Math.round(brl * rates.PYG).toLocaleString('es-PY')})`;

    const lines = [
      '1. Diagnóstico financiero (datos reales de Supabase)',
      `• Facturación activa (${activeReservations.length} contratos): ${fmt(totalRevenue)}.`,
      `• Cobrado: R$ ${Math.round(totalCollected).toLocaleString('es-PY')} · Saldo por cobrar: R$ ${Math.round(pendingReceivables).toLocaleString('es-PY')}.`,
      `• Gastos operativos: R$ ${Math.round(totalExpenses).toLocaleString('es-PY')} · Utilidad neta: ${fmt(netProfit)} (margen ${marginPct}%).`,
      `• Depósitos / cauciones retenidos en garantía: R$ ${Math.round(heldDeposits).toLocaleString('es-PY')}.`,
      topUnit
        ? `• Unidad más rentable: ${topUnit.label} con neto de R$ ${Math.round(topUnit.net).toLocaleString('es-PY')}.`
        : '• Aún no hay unidades registradas para comparar rentabilidad.',
      '',
      '2. Prioridades mecánicas y documentales',
      ...(serviceAlerts.length > 0 ? serviceAlerts : ['• Todas las unidades están dentro de rango de kilometraje de service.']),
      ...(docAlerts.length > 0 ? docAlerts : ['• Sin vencimientos documentales críticos en los próximos 20 días.']),
      '',
      '3. Cartera de clientes y seguimiento',
      `• Clientes fijos registrados: ${data.fixedClients.length}.`,
      pendingReceivables > 0
        ? `• Prioridad comercial: gestionar el cobro de R$ ${Math.round(pendingReceivables).toLocaleString('es-PY')} pendientes en contratos activos.`
        : '• Cobranza al día: sin saldos pendientes en contratos activos.',
    ];

    return lines.join('\n');
  },
};
