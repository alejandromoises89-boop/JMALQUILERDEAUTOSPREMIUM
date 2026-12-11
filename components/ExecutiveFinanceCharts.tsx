import React, { useMemo, useState } from 'react';
import { BarChart3, CalendarPlus, FileSpreadsheet, TrendingUp, X } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExchangeRates } from '../types';
import { MonthlyFleetMetric } from '../utils/analyticsUtils';

type SeriesKey = 'ingresos' | 'cobrado' | 'depositosTotal' | 'flujoTotalRecibido';
type DisplayCurrency = 'BRL' | 'PYG';
type ChartMode = 'bar' | 'area';

interface ExpenseSlice {
  name: string;
  value: number; // BRL
}

interface ExecutiveFinanceChartsProps {
  monthlyMetrics: MonthlyFleetMetric[];
  expenseCategoryData: ExpenseSlice[];
  rates: ExchangeRates;
  isDark: boolean;
  chartWindowMonths: 3 | 6 | 12;
  onChangeWindowMonths: (months: 3 | 6 | 12) => void;
  onExportExcel: () => void;
  onNavigateReservations: () => void;
}

const EXPENSE_COLORS_LIGHT = ['#600010', '#B48917', '#2D2528', '#8F3A47', '#6E6467', '#15803D', '#A16207'];
const EXPENSE_COLORS_DARK = ['#E6C45A', '#C85A6A', '#60A5FA', '#34D399', '#A78BFA', '#F59E0B', '#9CA3AF'];

function formatMoney(brl: number, currency: DisplayCurrency, rates: ExchangeRates): string {
  if (currency === 'PYG') {
    return `Gs. ${Math.round(brl * rates.PYG).toLocaleString('es-PY')}`;
  }
  return `R$ ${Math.round(brl).toLocaleString('es-PY')}`;
}

function formatAxisTick(value: number, currency: DisplayCurrency): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (currency === 'PYG') {
    if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}M`;
    if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
    return `${sign}${abs}`;
  }
  if (abs >= 1_000) return `${sign}R$${(abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
  return `${sign}R$${abs}`;
}

export const ExecutiveFinanceCharts: React.FC<ExecutiveFinanceChartsProps> = ({
  monthlyMetrics,
  expenseCategoryData,
  rates,
  isDark,
  chartWindowMonths,
  onChangeWindowMonths,
  onExportExcel,
  onNavigateReservations,
}) => {
  const [currency, setCurrency] = useState<DisplayCurrency>('BRL');
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    ingresos: true,
    cobrado: true,
    depositosTotal: true,
    flujoTotalRecibido: true,
  });

  const multiplier = currency === 'PYG' ? rates.PYG : 1;

  const palette = useMemo(
    () => ({
      ingresos: isDark ? '#E6C45A' : '#600010',
      cobrado: isDark ? '#34D399' : '#15803D',
      depositosTotal: isDark ? '#60A5FA' : '#B48917',
      flujoTotalRecibido: isDark ? '#F7F2EB' : '#181214',
      gastos: isDark ? '#C85A6A' : '#2D2528',
      ocupacion: isDark ? '#E6C45A' : '#9A7B22',
      grid: isDark ? '#2A2023' : '#EFEAE6',
      axis: isDark ? '#A99EA1' : '#6E6467',
      dotStroke: isDark ? '#151012' : '#FFFFFF',
    }),
    [isDark]
  );

  const seriesMeta: Array<{ key: SeriesKey; label: string; color: string; isLine?: boolean }> = useMemo(
    () => [
      { key: 'ingresos', label: 'Alquileres facturados', color: palette.ingresos },
      { key: 'cobrado', label: 'Alquileres cobrados', color: palette.cobrado },
      { key: 'depositosTotal', label: 'Depósitos / cauciones', color: palette.depositosTotal },
      { key: 'flujoTotalRecibido', label: 'Flujo recibido total', color: palette.flujoTotalRecibido, isLine: true },
    ],
    [palette]
  );

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // Always keep at least one series active so the chart never renders blank
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  const chartData = useMemo(
    () =>
      monthlyMetrics.map((m) => ({
        ...m,
        ingresosDisp: Math.round(m.ingresos * multiplier),
        cobradoDisp: Math.round(m.cobrado * multiplier),
        depositosDisp: Math.round(m.depositosTotal * multiplier),
        flujoDisp: Math.round(m.flujoTotalRecibido * multiplier),
        gastosDisp: Math.round(m.gastos * multiplier),
      })),
    [monthlyMetrics, multiplier]
  );

  const totals = useMemo(() => {
    const sum = {
      ingresos: 0,
      cobrado: 0,
      depositosTotal: 0,
      depositosRetenidos: 0,
      depositosDevueltos: 0,
      depositosAplicados: 0,
      contratos: 0,
      ocupacionSum: 0,
    };
    monthlyMetrics.forEach((m) => {
      sum.ingresos += m.ingresos;
      sum.cobrado += m.cobrado;
      sum.depositosTotal += m.depositosTotal;
      sum.depositosRetenidos += m.depositosRetenidos;
      sum.depositosDevueltos += m.depositosDevueltos;
      sum.depositosAplicados += m.depositosAplicados;
      sum.contratos += m.contratos;
      sum.ocupacionSum += m.ocupacionPct;
    });
    const avgOcc =
      monthlyMetrics.length > 0 ? Number((sum.ocupacionSum / monthlyMetrics.length).toFixed(1)) : 0;
    const collectionPct = sum.ingresos > 0 ? Math.round((sum.cobrado / sum.ingresos) * 100) : 0;
    return { ...sum, avgOcc, collectionPct };
  }, [monthlyMetrics]);

  const hasFinancialActivity = totals.ingresos > 0 || totals.depositosTotal > 0 || totals.cobrado > 0;

  const selectedMonth = useMemo(
    () => monthlyMetrics.find((m) => m.monthKey === selectedMonthKey) || null,
    [monthlyMetrics, selectedMonthKey]
  );

  const expenseDisplayData = useMemo(
    () =>
      expenseCategoryData.map((item) => ({
        name: item.name,
        brl: item.value,
        value: Math.round(item.value * multiplier),
      })),
    [expenseCategoryData, multiplier]
  );

  const totalExpensesDisplay = useMemo(
    () => expenseDisplayData.reduce((acc, item) => acc + item.brl, 0),
    [expenseDisplayData]
  );

  const handleChartClick = (state: { activePayload?: Array<{ payload?: MonthlyFleetMetric }> } | null) => {
    const key = state?.activePayload?.[0]?.payload?.monthKey;
    if (!key) return;
    setSelectedMonthKey((prev) => (prev === key ? null : key));
  };

  const renderRentalsDepositsTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: Array<{ payload?: MonthlyFleetMetric }>;
  }) => {
    if (!active || !payload || payload.length === 0) return null;
    const row = payload[0]?.payload;
    if (!row) return null;

    const altCurrency: DisplayCurrency = currency === 'BRL' ? 'PYG' : 'BRL';

    return (
      <div className="bg-white dark:bg-[#1B1417] border border-[#DFD6D0] dark:border-[#3A2E32] rounded-xl p-3.5 shadow-lg text-xs space-y-1.5 min-w-[250px]">
        <div className="flex items-center justify-between gap-4 border-b border-[#EFEAE6] dark:border-[#2D2326] pb-1.5">
          <span className="font-bold text-[#181214] dark:text-[#F7F2EB]">{row.label}</span>
          <span className="font-mono tabular-nums text-neutral-500 dark:text-[#A99EA1]">
            {row.contratos} contrato(s)
          </span>
        </div>

        <div className="space-y-1">
          <p className="font-mono tabular-nums flex justify-between gap-4 font-semibold" style={{ color: palette.ingresos }}>
            <span>Alquileres fact.:</span>
            <span>{formatMoney(row.ingresos, currency, rates)}</span>
          </p>
          <p className="font-mono tabular-nums flex justify-between gap-4 font-semibold" style={{ color: palette.cobrado }}>
            <span>Alquileres cobr.:</span>
            <span>{formatMoney(row.cobrado, currency, rates)}</span>
          </p>
          {row.pendienteCobro > 0 && (
            <p className="font-mono tabular-nums flex justify-between gap-4 text-neutral-500 dark:text-[#A99EA1]">
              <span>Por cobrar:</span>
              <span>{formatMoney(row.pendienteCobro, currency, rates)}</span>
            </p>
          )}
          {row.senasReserva > 0 && (
            <p className="font-mono tabular-nums flex justify-between gap-4 text-neutral-500 dark:text-[#A99EA1]">
              <span>Señas de reserva:</span>
              <span>{formatMoney(row.senasReserva, currency, rates)}</span>
            </p>
          )}
        </div>

        <div className="space-y-1 pt-1.5 border-t border-[#EFEAE6] dark:border-[#2D2326]">
          <p className="font-mono tabular-nums flex justify-between gap-4 font-semibold" style={{ color: palette.depositosTotal }}>
            <span>Depósitos totales:</span>
            <span>{formatMoney(row.depositosTotal, currency, rates)}</span>
          </p>
          <p className="font-mono tabular-nums flex justify-between gap-4 text-[11px] text-neutral-500 dark:text-[#A99EA1]">
            <span>Retenidos / Devueltos:</span>
            <span>
              {formatMoney(row.depositosRetenidos, currency, rates)} /{' '}
              {formatMoney(row.depositosDevueltos, currency, rates)}
            </span>
          </p>
          {row.depositosAplicados > 0 && (
            <p className="font-mono tabular-nums flex justify-between gap-4 text-[11px] text-red-700 dark:text-red-400">
              <span>Aplicados a daños:</span>
              <span>{formatMoney(row.depositosAplicados, currency, rates)}</span>
            </p>
          )}
          {row.depositosPendientes > 0 && (
            <p className="font-mono tabular-nums flex justify-between gap-4 text-[11px] text-neutral-500 dark:text-[#A99EA1]">
              <span>Pendientes de retiro:</span>
              <span>{formatMoney(row.depositosPendientes, currency, rates)}</span>
            </p>
          )}
        </div>

        <div className="pt-1.5 border-t border-[#EFEAE6] dark:border-[#2D2326] space-y-0.5">
          <p className="font-mono tabular-nums flex justify-between gap-4 font-bold text-[#181214] dark:text-[#F7F2EB]">
            <span>Flujo recibido:</span>
            <span>{formatMoney(row.flujoTotalRecibido, currency, rates)}</span>
          </p>
          <p className="font-mono tabular-nums text-[11px] text-neutral-400 dark:text-[#8A7E82] text-right">
            Eq. {formatMoney(row.flujoTotalRecibido, altCurrency, rates)}
          </p>
        </div>
      </div>
    );
  };

  const expenseColors = isDark ? EXPENSE_COLORS_DARK : EXPENSE_COLORS_LIGHT;

  return (
    <div className="space-y-6">
      {/* Primary Executive Chart: Monthly Rentals & Deposits Evolution */}
      <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="text-lg font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
              Evolución Mensual de Ingresos por Alquileres y Depósitos
            </h3>
            <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
              Facturación, cobros efectivos y cauciones en garantía · Haz clic en un mes o en una serie para filtrar
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Window Selector */}
            <div
              role="group"
              aria-label="Período de análisis"
              className="flex items-center gap-0.5 bg-[#F6F3EE] dark:bg-[#110C0E] p-1 rounded-lg border border-[#E5DDD8] dark:border-[#2D2326]"
            >
              {([3, 6, 12] as const).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => {
                    onChangeWindowMonths(win);
                    setSelectedMonthKey(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    chartWindowMonths === win
                      ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                      : 'text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                  }`}
                >
                  {win}M
                </button>
              ))}
            </div>

            {/* Currency Switch */}
            <div
              role="group"
              aria-label="Moneda del gráfico"
              className="flex items-center gap-0.5 bg-[#F6F3EE] dark:bg-[#110C0E] p-1 rounded-lg border border-[#E5DDD8] dark:border-[#2D2326]"
            >
              {(['BRL', 'PYG'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold font-mono transition-colors whitespace-nowrap shrink-0 ${
                    currency === cur
                      ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                      : 'text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                  }`}
                >
                  {cur === 'BRL' ? 'R$' : 'Gs.'}
                </button>
              ))}
            </div>

            {/* Chart Style Switch */}
            <div
              role="group"
              aria-label="Tipo de visualización"
              className="flex items-center gap-0.5 bg-[#F6F3EE] dark:bg-[#110C0E] p-1 rounded-lg border border-[#E5DDD8] dark:border-[#2D2326]"
            >
              <button
                type="button"
                onClick={() => setChartMode('bar')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'bar'
                    ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                    : 'text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                }`}
              >
                <BarChart3 size={13} /> Barras
              </button>
              <button
                type="button"
                onClick={() => setChartMode('area')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'area'
                    ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                    : 'text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                }`}
              >
                <TrendingUp size={13} /> Área
              </button>
            </div>

            {/* Direct Workbook Download */}
            <button
              type="button"
              onClick={onExportExcel}
              className="px-3.5 py-2 rounded-lg border border-emerald-700/25 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-700 hover:text-white dark:hover:bg-emerald-600 dark:hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet size={14} /> Descargar .xlsx
            </button>
          </div>
        </div>

        {/* Hairline Period Summary Strip (single-elevation, no nested cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#EFEAE6] dark:border-[#261D20] divide-y sm:divide-y-0 lg:divide-x divide-[#EFEAE6] dark:divide-[#261D20]">
          <div className="py-3 pr-4">
            <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
              Alquileres facturados ({chartWindowMonths}M)
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-0.5">
              {formatMoney(totals.ingresos, currency, rates)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-[#8F8387] font-mono tabular-nums">
              {totals.contratos} contrato(s) activo(s)
            </p>
          </div>

          <div className="py-3 lg:px-5">
            <p className="text-xs text-neutral-500 dark:text-[#A3979A]">Alquileres cobrados</p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatMoney(totals.cobrado, currency, rates)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-[#8F8387] font-mono tabular-nums">
              {totals.collectionPct}% recaudado del período
            </p>
          </div>

          <div className="py-3 pr-4 lg:px-5">
            <p className="text-xs text-neutral-500 dark:text-[#A3979A]">Depósitos y cauciones</p>
            <p
              className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-0.5"
              style={{ color: palette.depositosTotal }}
            >
              {formatMoney(totals.depositosTotal, currency, rates)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-[#8F8387] font-mono tabular-nums truncate">
              Ret. {formatMoney(totals.depositosRetenidos, currency, rates)} · Dev.{' '}
              {formatMoney(totals.depositosDevueltos, currency, rates)}
            </p>
          </div>

          <div className="py-3 lg:pl-5">
            <p className="text-xs text-neutral-500 dark:text-[#A3979A]">Flujo recibido total</p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-0.5">
              {formatMoney(
                totals.cobrado + totals.depositosRetenidos + totals.depositosAplicados,
                currency,
                rates
              )}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-[#8F8387] font-mono tabular-nums">
              Cobrados + dep. retenidos / aplicados
            </p>
          </div>
        </div>

        {/* Interactive Series Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {seriesMeta.map((series) => {
              const active = visibleSeries[series.key];
              return (
                <button
                  key={series.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleSeries(series.key)}
                  className={`inline-flex items-center gap-2 text-xs font-medium transition-opacity whitespace-nowrap ${
                    active
                      ? 'text-[#181214] dark:text-[#F7F2EB] opacity-100'
                      : 'text-neutral-400 dark:text-[#7D7175] opacity-45 line-through'
                  }`}
                >
                  {series.isLine ? (
                    <span
                      className="w-4 h-0.5 inline-block"
                      style={{ backgroundColor: series.color }}
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="w-2.5 h-2.5 rounded-sm inline-block"
                      style={{ backgroundColor: series.color }}
                      aria-hidden="true"
                    />
                  )}
                  {series.label}
                </button>
              );
            })}
          </div>

          {!hasFinancialActivity && (
            <button
              type="button"
              onClick={onNavigateReservations}
              className="text-xs font-semibold text-[#600010] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CalendarPlus size={13} /> Sin movimientos en este período · Registrar reserva
            </button>
          )}
        </div>

        {/* Main Recharts Viewport */}
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'bar' ? (
              <ComposedChart
                data={chartData}
                margin={{ top: 10, right: 12, left: 2, bottom: 4 }}
                onClick={handleChartClick}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={palette.grid} />
                <XAxis
                  dataKey="label"
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  stroke={palette.axis}
                />
                <YAxis
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                  stroke={palette.axis}
                  tickFormatter={(v: number) => formatAxisTick(v, currency)}
                />
                <Tooltip content={renderRentalsDepositsTooltip} cursor={{ fill: isDark ? 'rgba(212,175,55,0.06)' : 'rgba(96,0,16,0.04)' }} />
                {visibleSeries.ingresos && (
                  <Bar
                    dataKey="ingresosDisp"
                    name="Alquileres facturados"
                    fill={palette.ingresos}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  />
                )}
                {visibleSeries.cobrado && (
                  <Bar
                    dataKey="cobradoDisp"
                    name="Alquileres cobrados"
                    fill={palette.cobrado}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  />
                )}
                {visibleSeries.depositosTotal && (
                  <Bar
                    dataKey="depositosDisp"
                    name="Depósitos / cauciones"
                    fill={palette.depositosTotal}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  />
                )}
                {visibleSeries.flujoTotalRecibido && (
                  <Line
                    type="monotone"
                    dataKey="flujoDisp"
                    name="Flujo recibido total"
                    stroke={palette.flujoTotalRecibido}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: palette.flujoTotalRecibido, strokeWidth: 2, stroke: palette.dotStroke }}
                    activeDot={{ r: 6, fill: palette.flujoTotalRecibido, stroke: palette.ingresos, strokeWidth: 2 }}
                  />
                )}
              </ComposedChart>
            ) : (
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 12, left: 2, bottom: 4 }}
                onClick={handleChartClick}
              >
                <defs>
                  <linearGradient id="jmRentalsBilledGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.ingresos} stopOpacity={isDark ? 0.34 : 0.24} />
                    <stop offset="95%" stopColor={palette.ingresos} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="jmRentalsPaidGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.cobrado} stopOpacity={isDark ? 0.3 : 0.22} />
                    <stop offset="95%" stopColor={palette.cobrado} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="jmDepositsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.depositosTotal} stopOpacity={isDark ? 0.32 : 0.24} />
                    <stop offset="95%" stopColor={palette.depositosTotal} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={palette.grid} />
                <XAxis
                  dataKey="label"
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  stroke={palette.axis}
                />
                <YAxis
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                  stroke={palette.axis}
                  tickFormatter={(v: number) => formatAxisTick(v, currency)}
                />
                <Tooltip content={renderRentalsDepositsTooltip} />
                {visibleSeries.ingresos && (
                  <Area
                    type="monotone"
                    dataKey="ingresosDisp"
                    name="Alquileres facturados"
                    stroke={palette.ingresos}
                    strokeWidth={2.4}
                    fill="url(#jmRentalsBilledGrad)"
                  />
                )}
                {visibleSeries.cobrado && (
                  <Area
                    type="monotone"
                    dataKey="cobradoDisp"
                    name="Alquileres cobrados"
                    stroke={palette.cobrado}
                    strokeWidth={2.2}
                    fill="url(#jmRentalsPaidGrad)"
                  />
                )}
                {visibleSeries.depositosTotal && (
                  <Area
                    type="monotone"
                    dataKey="depositosDisp"
                    name="Depósitos / cauciones"
                    stroke={palette.depositosTotal}
                    strokeWidth={2.2}
                    fill="url(#jmDepositsGrad)"
                  />
                )}
                {visibleSeries.flujoTotalRecibido && (
                  <Area
                    type="monotone"
                    dataKey="flujoDisp"
                    name="Flujo recibido total"
                    stroke={palette.flujoTotalRecibido}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    fill="none"
                  />
                )}
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Pinned Month Readout on Click */}
        {selectedMonth && (
          <div className="pt-3 border-t border-[#EFEAE6] dark:border-[#261D20] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-neutral-700 dark:text-[#DCD2D5]">
              <span className="font-sans font-bold text-[#181214] dark:text-[#F7F2EB]">
                Detalle {selectedMonth.label}
              </span>
              <span>{selectedMonth.contratos} contrato(s)</span>
              <span>Alquileres: {formatMoney(selectedMonth.ingresos, currency, rates)}</span>
              <span>Cobrados: {formatMoney(selectedMonth.cobrado, currency, rates)}</span>
              <span>Depósitos: {formatMoney(selectedMonth.depositosTotal, currency, rates)}</span>
              <span>Gastos: {formatMoney(selectedMonth.gastos, currency, rates)}</span>
              <span>Ocupación: {selectedMonth.ocupacionPct}%</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onNavigateReservations}
                className="font-semibold text-[#600010] dark:text-[#D4AF37] hover:underline whitespace-nowrap"
              >
                Ver contratos
              </button>
              <button
                type="button"
                onClick={() => setSelectedMonthKey(null)}
                aria-label="Cerrar detalle del mes"
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-[#F7F2EB]"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Secondary Balanced 2-Column Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 h-[390px] flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h4 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                Ingresos, Gastos y Tasa de Ocupación
              </h4>
              <p className="text-xs text-neutral-500 dark:text-[#A3979A] mt-0.5 tabular-nums">
                Relación operativa mensual · Ocupación promedio {totals.avgOcc}% ({chartWindowMonths} meses)
              </p>
            </div>
          </div>

          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 6, left: 2, bottom: 4 }}>
                <defs>
                  <linearGradient id="jmIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.ingresos} stopOpacity={isDark ? 0.3 : 0.2} />
                    <stop offset="95%" stopColor={palette.ingresos} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={palette.grid} />
                <XAxis dataKey="label" fontSize={11} axisLine={false} tickLine={false} stroke={palette.axis} />
                <YAxis
                  yAxisId="left"
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                  stroke={palette.axis}
                  tickFormatter={(val: number) => formatAxisTick(val, currency)}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                  stroke={palette.ocupacion}
                  tickFormatter={(val: number) => `${val}%`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload as MonthlyFleetMetric | undefined;
                    if (!row) return null;
                    return (
                      <div className="bg-white dark:bg-[#1B1417] border border-[#DFD6D0] dark:border-[#3A2E32] rounded-xl p-3.5 shadow-lg text-xs space-y-1.5 min-w-[220px]">
                        <p className="font-bold text-[#181214] dark:text-[#F7F2EB] border-b border-[#EFEAE6] dark:border-[#2D2326] pb-1">
                          {row.label} · {row.contratos} contrato(s)
                        </p>
                        <p className="font-mono tabular-nums font-semibold flex justify-between gap-4" style={{ color: palette.ingresos }}>
                          <span>Ingresos:</span>
                          <span>{formatMoney(row.ingresos, currency, rates)}</span>
                        </p>
                        <p className="font-mono tabular-nums text-neutral-600 dark:text-[#C7BCB8] flex justify-between gap-4">
                          <span>Gastos:</span>
                          <span>{formatMoney(row.gastos, currency, rates)}</span>
                        </p>
                        <p className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold flex justify-between gap-4">
                          <span>Utilidad neta:</span>
                          <span>{formatMoney(row.utilidad, currency, rates)}</span>
                        </p>
                        <p className="font-mono tabular-nums font-bold flex justify-between gap-4 pt-1 border-t border-[#EFEAE6] dark:border-[#2D2326]" style={{ color: palette.ocupacion }}>
                          <span>Ocupación flota:</span>
                          <span>
                            {row.ocupacionPct}% ({row.diasOcupados}/{row.diasDisponibles}d)
                          </span>
                        </p>
                      </div>
                    );
                  }}
                />
                <Legend verticalAlign="top" height={30} wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="ingresosDisp"
                  name={`Ingresos (${currency === 'BRL' ? 'R$' : 'Gs.'})`}
                  stroke={palette.ingresos}
                  strokeWidth={2.2}
                  fill="url(#jmIncomeGrad)"
                />
                <Bar
                  yAxisId="left"
                  dataKey="gastosDisp"
                  name={`Gastos (${currency === 'BRL' ? 'R$' : 'Gs.'})`}
                  fill={palette.gastos}
                  radius={[4, 4, 0, 0]}
                  barSize={14}
                  opacity={0.85}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="ocupacionPct"
                  name="Ocupación (%)"
                  stroke={palette.ocupacion}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: palette.ocupacion, strokeWidth: 2, stroke: palette.dotStroke }}
                  activeDot={{ r: 5.5, fill: palette.ocupacion, stroke: palette.flujoTotalRecibido, strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 h-[390px] flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h4 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                Distribución de Gastos por Categoría
              </h4>
              <p className="text-xs text-neutral-500 dark:text-[#A99EA1] mt-0.5 tabular-nums">
                Total acumulado: {formatMoney(totalExpensesDisplay, currency, rates)}
              </p>
            </div>
          </div>
          {expenseDisplayData.length > 0 ? (
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseDisplayData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={94}
                    paddingAngle={2.5}
                  >
                    {expenseDisplayData.map((entry, index) => (
                      <Cell key={entry.name} fill={expenseColors[index % expenseColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0]?.payload as { name: string; brl: number } | undefined;
                      if (!item) return null;
                      const pct =
                        totalExpensesDisplay > 0
                          ? Math.round((item.brl / totalExpensesDisplay) * 100)
                          : 0;
                      return (
                        <div className="bg-white dark:bg-[#1B1417] border border-[#DFD6D0] dark:border-[#3A2E32] rounded-xl px-3.5 py-2.5 shadow-lg text-xs">
                          <p className="font-bold text-[#181214] dark:text-[#F7F2EB]">{item.name}</p>
                          <p className="font-mono tabular-nums text-neutral-700 dark:text-[#F3D87B] mt-0.5">
                            {formatMoney(item.brl, currency, rates)} ({pct}%)
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-neutral-400 dark:text-[#82767A]">
              Sin gastos registrados todavía.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
