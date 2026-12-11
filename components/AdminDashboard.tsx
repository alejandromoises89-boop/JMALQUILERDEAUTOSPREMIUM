import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Award,
  Banknote,
  BellRing,
  BrainCircuit,
  Calendar,
  CalendarPlus,
  Car,
  CheckCircle2,
  Coins,
  Edit3,
  FileDown,
  FileSearch,
  FileSpreadsheet,
  History,
  KeyRound,
  Landmark,
  LogOut,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ExecutiveFinanceCharts } from './ExecutiveFinanceCharts';
import { SmartVehicleImage } from './SmartVehicleImage';
import { SmsRemindersPanel } from './SmsRemindersPanel';
import { VehicleEditorModal } from './VehicleEditorModal';
import { EXCESS_KM_FEE_BRL, EXCESS_KM_LIMIT_PER_DAY, FEE_WASHING_BRL } from '../constants';
import { apiService } from '../services/apiService';
import { geminiService } from '../services/geminiService';
import {
  downloadAccountingCsv,
  downloadAccountingExcel,
  downloadContractsExcel,
} from '../utils/accountingExport';
import { computeMonthlyFleetMetrics } from '../utils/analyticsUtils';
import { downloadRentalContractPdf } from '../utils/contractPdf';
import {
  getVehicleCabinGallery,
  getVehicleExteriorPhoto,
  getVehiclePhotoAudit,
} from '../utils/vehicleImages';
import { buildClientConfirmationWhatsAppUrl } from '../utils/whatsappUtils';
import {
  AppData,
  ClientTier,
  DepositStatus,
  ExchangeRates,
  ExpenseCategory,
  FixedClient,
  InspectionChecklist,
  MaintenanceType,
  PaymentMethod,
  Reservation,
  ReservationStatus,
  Vehicle,
  VehicleStatus,
  VehicleStatusMode,
} from '../types';
import {
  calculateRentalDays,
  daysUntil,
  findRangeConflict,
  formatDisplayDate,
  formatShortDate,
  formatYmd,
  getTodayYmd,
  isDateOccupied,
} from '../utils/dateUtils';

interface AdminDashboardProps {
  data: AppData;
  rates: ExchangeRates;
  isDark?: boolean;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

type AdminSection =
  | 'OVERVIEW'
  | 'RESERVATIONS'
  | 'CLIENTS'
  | 'MAINTENANCE'
  | 'FLEET'
  | 'EXPENSES'
  | 'SMS';

const DEFAULT_CHECKLIST: InspectionChecklist = {
  carroceriaOk: true,
  neumaticosOk: true,
  lucesOk: true,
  vidriosOk: true,
  auxilioGatoOk: true,
  documentosOk: true,
  limpiezaOk: true,
  observaciones: '',
};

function getExpiryBadge(dateStr?: string) {
  const days = daysUntil(dateStr);
  if (days === null) {
    return { label: 'Sin fecha', tone: 'text-neutral-400 dark:text-[#7E7276]' };
  }
  if (days < 0) {
    return {
      label: `Vencido hace ${Math.abs(days)}d`,
      tone: 'text-red-700 dark:text-red-400 font-semibold',
    };
  }
  if (days <= 15) {
    return {
      label: `Vence en ${days}d`,
      tone: 'text-amber-700 dark:text-amber-300 font-semibold',
    };
  }
  return { label: `En ${days}d`, tone: 'text-emerald-700 dark:text-emerald-400' };
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  data,
  rates,
  isDark = false,
  onRefresh,
  onLogout,
}) => {
  const [section, setSection] = useState<AdminSection>('OVERVIEW');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // AI Insights
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);

  // Reservation states
  const [resSearch, setResSearch] = useState('');
  const [resStatusFilter, setResStatusFilter] = useState<'TODAS' | ReservationStatus>('TODAS');
  const [confirmDeleteResId, setConfirmDeleteResId] = useState<string | null>(null);
  const [editingRes, setEditingRes] = useState<Reservation | null>(null);
  const [manualRes, setManualRes] = useState({
    vehicleId: data.fleet[0]?.id || '1',
    fixedClientId: '',
    cliente: '',
    ci: '',
    celular: '',
    inicio: getTodayYmd(),
    fin: getTodayYmd(),
    status: 'Confirmada' as ReservationStatus,
    metodoPago: 'Efectivo' as Reservation['metodoPago'],
    pagado: 0,
    depositoBrl: 0,
    depositoEstado: 'Pendiente' as DepositStatus,
    overrideTotalBrl: '',
    notas: '',
  });

  // Fixed Clients (Gestión de Clientes) states
  const [clientSearch, setClientSearch] = useState('');
  const [clientTierFilter, setClientTierFilter] = useState<'TODOS' | ClientTier>('TODOS');
  const [confirmDeleteClientId, setConfirmDeleteClientId] = useState<string | null>(null);
  const [selectedClientHistoryId, setSelectedClientHistoryId] = useState<string | null>(null);
  const [clientForm, setClientForm] = useState<{
    id?: string;
    fullName: string;
    documentId: string;
    phone: string;
    email: string;
    address: string;
    cityCountry: string;
    driverLicenseNumber: string;
    driverLicenseExpiry: string;
    tier: ClientTier;
    discountPercent: number;
    depositExempt: boolean;
    notes: string;
  }>({
    fullName: '',
    documentId: '',
    phone: '',
    email: '',
    address: 'Ciudad del Este',
    cityCountry: 'Paraguay',
    driverLicenseNumber: '',
    driverLicenseExpiry: '',
    tier: 'Frecuente',
    discountPercent: 5,
    depositExempt: false,
    notes: '',
  });

  // Analytics Chart Controls
  const [chartWindowMonths, setChartWindowMonths] = useState<3 | 6 | 12>(6);

  // Fleet & Preventive Maintenance states
  const [vehicleEdits, setVehicleEdits] = useState<Record<string, Vehicle>>({});
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicleTarget, setEditingVehicleTarget] = useState<Vehicle | null>(null);
  const [confirmDeleteVehicleId, setConfirmDeleteVehicleId] = useState<string | null>(null);
  const [maintFilterVeh, setMaintFilterVeh] = useState<string>('TODOS');
  const [maintFilterType, setMaintFilterType] = useState<'TODOS' | MaintenanceType>('TODOS');
  const [confirmDeleteMaintId, setConfirmDeleteMaintId] = useState<string | null>(null);
  const [editingMaintId, setEditingMaintId] = useState<string | null>(null);
  const [maintForm, setMaintForm] = useState({
    vehicleId: data.fleet[0]?.id || '1',
    tipo: 'Preventivo' as MaintenanceType,
    fecha: getTodayYmd(),
    kilometraje: data.fleet[0]?.kilometrajeActual || 0,
    proximoServiceKm: (data.fleet[0]?.kilometrajeActual || 0) + 5000,
    proximaFecha: '',
    taller: '',
    descripcion: '',
    costoBrl: 0,
    syncExpense: true,
  });

  // Expense states
  const [expFilterCat, setExpFilterCat] = useState<'TODAS' | ExpenseCategory>('TODAS');
  const [expFilterVeh, setExpFilterVeh] = useState<string>('TODOS');
  const [confirmDeleteExpId, setConfirmDeleteExpId] = useState<string | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [newExpense, setNewExpense] = useState({
    vehicleId: '',
    descripcion: '',
    monto: 0,
    moneda: 'BRL' as 'BRL' | 'PYG',
    categoria: 'Mantenimiento' as ExpenseCategory,
    fecha: getTodayYmd(),
  });

  const notify = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  // --- FINANCIAL AGGREGATIONS ---
  const activeReservations = useMemo(
    () => data.reservations.filter((r) => r.status !== 'Cancelada'),
    [data.reservations]
  );

  const totalBilledBrl = useMemo(
    () => activeReservations.reduce((acc, r) => acc + Number(r.total || 0), 0),
    [activeReservations]
  );

  const totalCollectedBrl = useMemo(
    () => activeReservations.reduce((acc, r) => acc + Number(r.pagado || 0), 0),
    [activeReservations]
  );

  const pendingReceivablesBrl = Math.max(0, totalBilledBrl - totalCollectedBrl);

  const heldDepositsBrl = useMemo(
    () =>
      activeReservations
        .filter((r) => r.depositoEstado === 'Retenido')
        .reduce((acc, r) => acc + Number(r.depositoBrl || 0), 0),
    [activeReservations]
  );

  const totalExpensesBrl = useMemo(
    () =>
      data.expenses.reduce(
        (acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto),
        0
      ),
    [data.expenses, rates.PYG]
  );

  const netProfitBrl = totalBilledBrl - totalExpensesBrl;
  const marginPercent = totalBilledBrl > 0 ? Math.round((netProfitBrl / totalBilledBrl) * 100) : 0;

  // --- LATEST ODOMETER & AUTOMATIC MAINTENANCE ALERT ENGINE ---
  const vehicleOdometerMap = useMemo(() => {
    const map: Record<
      string,
      {
        latestOdometer: number;
        serviceLimitKm: number;
        kmRemaining: number;
        severity: 'CRITICAL' | 'WARNING' | 'OK';
      }
    > = {};

    data.fleet.forEach((v) => {
      const logMaxKm = data.maintenanceLogs
        .filter((m) => m.vehicleId === v.id)
        .reduce((max, m) => Math.max(max, Number(m.kilometraje || 0)), 0);
      const resMaxKm = data.reservations
        .filter((r) => (r.vehicleId ? r.vehicleId === v.id : r.auto === v.nombre))
        .reduce(
          (max, r) => Math.max(max, Number(r.kmRetorno || 0), Number(r.kmSalida || 0)),
          0
        );
      const latestOdometer = Math.max(Number(v.kilometrajeActual || 0), logMaxKm, resMaxKm);
      const serviceLimitKm = Number(v.proximoServiceKm || 0);
      const kmRemaining = serviceLimitKm - latestOdometer;
      const severity: 'CRITICAL' | 'WARNING' | 'OK' =
        serviceLimitKm > 0 && kmRemaining <= 500
          ? 'CRITICAL'
          : serviceLimitKm > 0 && kmRemaining <= 2000
          ? 'WARNING'
          : 'OK';

      map[v.id] = { latestOdometer, serviceLimitKm, kmRemaining, severity };
    });

    return map;
  }, [data.fleet, data.maintenanceLogs, data.reservations]);

  const maintenanceNotifications = useMemo(() => {
    return data.fleet
      .map((v) => ({
        vehicle: v,
        ...vehicleOdometerMap[v.id],
      }))
      .filter((item) => item.severity !== 'OK')
      .sort((a, b) => a.kmRemaining - b.kmRemaining);
  }, [data.fleet, vehicleOdometerMap]);

  const vehicleFinancials = useMemo(() => {
    return data.fleet.map((v) => {
      const carRes = activeReservations.filter((r) =>
        r.vehicleId ? r.vehicleId === v.id : r.auto === v.nombre
      );
      const revenue = carRes.reduce((acc, r) => acc + Number(r.total || 0), 0);
      const rentedDays = carRes.reduce((acc, r) => acc + Number(r.dias || 0), 0);
      const carExpenses = data.expenses
        .filter((e) => e.vehicleId === v.id)
        .reduce((acc, e) => acc + (e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto), 0);
      const odo = vehicleOdometerMap[v.id];
      return {
        vehicle: v,
        rentalsCount: carRes.length,
        rentedDays,
        revenue,
        expenses: carExpenses,
        net: revenue - carExpenses,
        latestOdometer: odo?.latestOdometer ?? Number(v.kilometrajeActual || 0),
        kmToService: odo?.kmRemaining ?? (v.proximoServiceKm || 0) - (v.kilometrajeActual || 0),
        severity: odo?.severity ?? 'OK',
      };
    });
  }, [data.fleet, activeReservations, data.expenses, rates.PYG, vehicleOdometerMap]);

  // Monthly rental income, deposits & fleet occupancy series for Recharts
  const monthlyMetricsData = useMemo(
    () => computeMonthlyFleetMetrics(data, rates, chartWindowMonths),
    [data, rates, chartWindowMonths]
  );

  const filteredMaintenanceLogs = useMemo(() => {
    return data.maintenanceLogs.filter((log) => {
      if (maintFilterVeh !== 'TODOS' && log.vehicleId !== maintFilterVeh) return false;
      if (maintFilterType !== 'TODOS' && log.tipo !== maintFilterType) return false;
      return true;
    });
  }, [data.maintenanceLogs, maintFilterVeh, maintFilterType]);

  const expenseCategoryData = useMemo(() => {
    const map: Record<string, number> = {};
    data.expenses.forEach((e) => {
      const brl = e.moneda === 'PYG' ? e.monto / rates.PYG : e.monto;
      map[e.categoria] = (map[e.categoria] || 0) + Math.round(brl);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [data.expenses, rates.PYG]);

  // 14-Day Occupancy Matrix (Zero-Overlap Visual Verifier)
  const next14Days = useMemo(() => {
    const list: string[] = [];
    const base = new Date();
    for (let i = 0; i < 14; i++) {
      const dt = new Date(base);
      dt.setDate(base.getDate() + i);
      list.push(formatYmd(dt));
    }
    return list;
  }, []);

  // Filtered Reservations
  const filteredReservations = useMemo(() => {
    const q = resSearch.trim().toLowerCase();
    return data.reservations.filter((r) => {
      if (resStatusFilter !== 'TODAS' && r.status !== resStatusFilter) return false;
      if (!q) return true;
      return (
        r.cliente.toLowerCase().includes(q) ||
        r.ci.toLowerCase().includes(q) ||
        r.auto.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [data.reservations, resSearch, resStatusFilter]);

  // Filtered Fixed Clients
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    return data.fixedClients.filter((c) => {
      if (clientTierFilter !== 'TODOS' && c.tier !== clientTierFilter) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.documentId.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [data.fixedClients, clientSearch, clientTierFilter]);

  // Filtered Expenses
  const filteredExpenses = useMemo(() => {
    return data.expenses.filter((e) => {
      if (expFilterCat !== 'TODAS' && e.categoria !== expFilterCat) return false;
      if (expFilterVeh !== 'TODOS' && (e.vehicleId || '') !== expFilterVeh) return false;
      return true;
    });
  }, [data.expenses, expFilterCat, expFilterVeh]);

  // Manual Reservation Conflict Check
  const manualResConflict = useMemo(() => {
    if (!manualRes.vehicleId || !manualRes.inicio || !manualRes.fin) return undefined;
    const carRes = data.reservations.filter(
      (r) => r.vehicleId === manualRes.vehicleId && r.status !== 'Cancelada'
    );
    return findRangeConflict(manualRes.inicio, manualRes.fin, carRes);
  }, [data.reservations, manualRes.vehicleId, manualRes.inicio, manualRes.fin]);

  // --- HANDLERS ---
  const handleSelectFixedClientForRes = (clientId: string) => {
    const found = data.fixedClients.find((c) => c.id === clientId);
    if (!found) {
      setManualRes((prev) => ({ ...prev, fixedClientId: '' }));
      return;
    }
    setManualRes((prev) => ({
      ...prev,
      fixedClientId: found.id,
      cliente: found.fullName,
      ci: found.documentId,
      celular: found.phone,
      depositoEstado: found.depositExempt ? 'Exonerado' : prev.depositoEstado,
    }));
  };

  const handleCreateManualReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualRes.cliente.trim() || !manualRes.inicio || !manualRes.fin) {
      notify('error', 'Completa el cliente, vehículo y rango de fechas.');
      return;
    }
    if (manualResConflict) {
      notify(
        'error',
        `Cruce de fechas detectado: ${formatDisplayDate(manualResConflict.inicio)} al ${formatDisplayDate(
          manualResConflict.fin
        )}.`
      );
      return;
    }
    try {
      await apiService.createAdminReservation({
        vehicleId: manualRes.vehicleId,
        clientId: manualRes.fixedClientId || undefined,
        cliente: manualRes.cliente,
        ci: manualRes.ci || 'S/D',
        celular: manualRes.celular || 'S/D',
        inicio: manualRes.inicio,
        fin: manualRes.fin,
        status: manualRes.status,
        metodoPago: manualRes.metodoPago,
        pagado: Number(manualRes.pagado || 0),
        depositoBrl: Number(manualRes.depositoBrl || 0),
        depositoEstado: manualRes.depositoEstado,
        overrideTotalBrl: manualRes.overrideTotalBrl ? Number(manualRes.overrideTotalBrl) : undefined,
        notas: manualRes.notas || undefined,
      });
      setManualRes((prev) => ({
        ...prev,
        fixedClientId: '',
        cliente: '',
        ci: '',
        celular: '',
        pagado: 0,
        depositoBrl: 0,
        overrideTotalBrl: '',
        notas: '',
      }));
      await onRefresh();
      notify('success', 'Reserva registrada con descuento de perfil y fechas bloqueadas.');
    } catch (err: any) {
      notify('error', err.message || 'No se pudo registrar la reserva.');
    }
  };

  const handleSaveFixedClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientForm.fullName.trim() || !clientForm.documentId.trim() || !clientForm.phone.trim()) {
      notify('error', 'Nombre completo, documento y WhatsApp son obligatorios.');
      return;
    }
    try {
      await apiService.saveFixedClient(clientForm);
      setClientForm({
        fullName: '',
        documentId: '',
        phone: '',
        email: '',
        address: 'Ciudad del Este',
        cityCountry: 'Paraguay',
        driverLicenseNumber: '',
        driverLicenseExpiry: '',
        tier: 'Frecuente',
        discountPercent: 10,
        depositExempt: false,
        notes: '',
      });
      await onRefresh();
      notify('success', 'Cliente fijo guardado en la base de datos.');
    } catch (err: any) {
      notify('error', err.message || 'Error guardando cliente.');
    }
  };

  const handleSaveVehicle = async (v: Vehicle) => {
    try {
      const exists = data.fleet.some((item) => item.id === v.id);
      await apiService.upsertVehicle(v);
      setVehicleEdits((prev) => {
        const next = { ...prev };
        delete next[v.id];
        return next;
      });
      await onRefresh();
      notify('success', exists ? `Unidad ${v.nombre} actualizada.` : `Nueva unidad ${v.nombre} agregada a la flota.`);
    } catch (err: any) {
      notify('error', err.message || 'Error guardando unidad.');
      throw err;
    }
  };

  const handleDeleteVehicle = async (v: Vehicle) => {
    try {
      await apiService.deleteVehicle(v.id);
      setConfirmDeleteVehicleId(null);
      await onRefresh();
      notify('success', `Unidad ${v.nombre} eliminada de la flota.`);
    } catch (err: any) {
      setConfirmDeleteVehicleId(null);
      notify('error', err.message || 'No se pudo eliminar la unidad.');
    }
  };

  const handleQuickStatusChange = async (
    v: Vehicle,
    estado: VehicleStatus,
    mode: VehicleStatusMode
  ) => {
    setStatusUpdatingId(v.id);
    try {
      await apiService.setVehicleStatus(v.id, estado, mode);
      setVehicleEdits((prev) => {
        if (!prev[v.id]) return prev;
        const next = { ...prev };
        delete next[v.id];
        return next;
      });
      await onRefresh();
      notify(
        'success',
        mode === 'auto'
          ? `${v.nombre} actualizado en modo automático según reservas activas.`
          : `${v.nombre} marcado como "${estado}" con un clic.`
      );
    } catch (err: any) {
      notify('error', err.message || 'No se pudo cambiar el estado del vehículo.');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    const vehicle = data.fleet.find((v) => v.id === maintForm.vehicleId);
    if (!vehicle || !maintForm.descripcion.trim()) {
      notify('error', 'Selecciona el vehículo y describe el trabajo realizado.');
      return;
    }
    try {
      if (editingMaintId) {
        await apiService.updateMaintenanceLog(editingMaintId, {
          vehicleId: vehicle.id,
          vehicleName: vehicle.nombre,
          tipo: maintForm.tipo,
          fecha: maintForm.fecha,
          kilometraje: Number(maintForm.kilometraje || 0),
          proximoServiceKm: maintForm.proximoServiceKm ? Number(maintForm.proximoServiceKm) : null,
          proximaFecha: maintForm.proximaFecha || null,
          taller: maintForm.taller,
          descripcion: maintForm.descripcion,
          costoBrl: Number(maintForm.costoBrl || 0),
        });
        setEditingMaintId(null);
        setMaintForm((prev) => ({ ...prev, descripcion: '', costoBrl: 0, taller: '', proximaFecha: '' }));
        await onRefresh();
        notify('success', 'Registro mecánico actualizado correctamente.');
      } else {
        await apiService.addMaintenanceLog({
          vehicleId: vehicle.id,
          vehicleName: vehicle.nombre,
          tipo: maintForm.tipo,
          fecha: maintForm.fecha,
          kilometraje: Number(maintForm.kilometraje || 0),
          proximoServiceKm: maintForm.proximoServiceKm ? Number(maintForm.proximoServiceKm) : null,
          proximaFecha: maintForm.proximaFecha || null,
          taller: maintForm.taller,
          descripcion: maintForm.descripcion,
          costoBrl: Number(maintForm.costoBrl || 0),
          syncExpense: maintForm.syncExpense,
        });
        setMaintForm((prev) => ({ ...prev, descripcion: '', costoBrl: 0, taller: '' }));
        await onRefresh();
        notify('success', 'Registro mecánico guardado y odómetro actualizado.');
      }
    } catch (err: any) {
      notify('error', err.message || 'Error guardando registro mecánico.');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpense.descripcion.trim() || newExpense.monto < 0) {
      notify('error', 'Ingresa descripción y monto válido del gasto.');
      return;
    }
    const veh = data.fleet.find((v) => v.id === newExpense.vehicleId);
    try {
      if (editingExpenseId) {
        await apiService.updateExpense(editingExpenseId, {
          vehicleId: veh?.id || null,
          vehicleName: veh?.nombre || 'General Flota',
          descripcion: newExpense.descripcion,
          monto: Number(newExpense.monto),
          moneda: newExpense.moneda,
          categoria: newExpense.categoria,
          fecha: newExpense.fecha,
        });
        setEditingExpenseId(null);
        setNewExpense({
          vehicleId: '',
          descripcion: '',
          monto: 0,
          moneda: 'BRL',
          categoria: 'Mantenimiento',
          fecha: getTodayYmd(),
        });
        await onRefresh();
        notify('success', 'Gasto actualizado en el libro financiero.');
      } else {
        await apiService.addExpense({
          vehicleId: veh?.id || null,
          vehicleName: veh?.nombre || 'General Flota',
          descripcion: newExpense.descripcion,
          monto: Number(newExpense.monto),
          moneda: newExpense.moneda,
          categoria: newExpense.categoria,
          fecha: newExpense.fecha,
        });
        setNewExpense((prev) => ({ ...prev, descripcion: '', monto: 0 }));
        await onRefresh();
        notify('success', 'Gasto registrado en el libro financiero.');
      }
    } catch (err: any) {
      notify('error', err.message || 'Error guardando gasto.');
    }
  };

  const handleSaveReservationCheckInOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRes) return;
    try {
      await apiService.updateReservation(editingRes.id, {
        vehicleId: editingRes.vehicleId,
        auto: editingRes.auto,
        cliente: editingRes.cliente,
        ci: editingRes.ci,
        celular: editingRes.celular,
        direccion: editingRes.direccion,
        inicio: editingRes.inicio,
        fin: editingRes.fin,
        horaInicio: editingRes.horaInicio,
        horaFin: editingRes.horaFin,
        tarifaDiariaBrl: Number(editingRes.tarifaDiariaBrl || 0),
        descuentoPorcentaje: Number(editingRes.descuentoPorcentaje || 0),
        total: Number(editingRes.total || 0),
        metodoPago: editingRes.metodoPago,
        status: editingRes.status,
        pagado: Number(editingRes.pagado || 0),
        cargosExtraBrl: Number(editingRes.cargosExtraBrl || 0),
        depositoBrl: Number(editingRes.depositoBrl || 0),
        depositoEstado: editingRes.depositoEstado,
        kmSalida: editingRes.kmSalida ?? null,
        kmRetorno: editingRes.kmRetorno ?? null,
        combustibleSalida: editingRes.combustibleSalida,
        combustibleRetorno: editingRes.combustibleRetorno,
        checklistEntrega: editingRes.checklistEntrega || DEFAULT_CHECKLIST,
        checklistRetorno: editingRes.checklistRetorno || DEFAULT_CHECKLIST,
        notas: editingRes.notas,
      });
      setEditingRes(null);
      await onRefresh();
      notify('success', 'Reserva, cliente, liquidación e inspección actualizados.');
    } catch (err: any) {
      notify('error', err.message || 'Error actualizando la reserva.');
    }
  };

  const handleRunAiAnalysis = async () => {
    setLoadingAi(true);
    try {
      const text = await geminiService.analyzeBusiness(data, rates);
      setAiAnalysis(text);
    } catch (err: any) {
      setAiAnalysis(`No se pudo generar el reporte: ${err.message}`);
    } finally {
      setLoadingAi(false);
    }
  };

  const handleExportCsv = () => {
    downloadAccountingCsv({ data, rates });
    notify('success', 'Auditoría contable descargada en formato CSV.');
  };

  const handleExportExcel = () => {
    downloadAccountingExcel({ data, rates });
    notify(
      'success',
      'Planilla Excel (.xlsx) descargada con reporte financiero completo, depósitos y contratos (8 hojas).'
    );
  };

  const handleExportContractsExcel = () => {
    const isFiltered = resStatusFilter !== 'TODAS' || resSearch.trim().length > 0;
    const filterLabel = isFiltered
      ? [resStatusFilter !== 'TODAS' ? resStatusFilter : '', resSearch.trim()]
          .filter(Boolean)
          .join(' - ')
      : undefined;
    downloadContractsExcel({
      reservations: filteredReservations,
      fleet: data.fleet,
      rates,
      filterLabel,
    });
    notify(
      'success',
      `Se exportaron ${filteredReservations.length} contrato(s) y su control de depósitos a Excel (.xlsx).`
    );
  };

  const navItems: { id: AdminSection; label: string; icon: React.ElementType }[] = [
    { id: 'OVERVIEW', label: 'Finanzas & KPIs', icon: Activity },
    { id: 'RESERVATIONS', label: 'Agenda & Reservas', icon: FileSearch },
    { id: 'CLIENTS', label: 'Gestión de Clientes', icon: Users },
    { id: 'MAINTENANCE', label: 'Mantenimiento', icon: Wrench },
    { id: 'FLEET', label: 'Flota & Vencimientos', icon: Car },
    { id: 'EXPENSES', label: 'Libro de Gastos', icon: Banknote },
    { id: 'SMS', label: 'Recordatorios SMS', icon: MessageSquare },
  ];

  const redAlertsCount = maintenanceNotifications.filter((n) => n.severity === 'CRITICAL').length;
  const yellowAlertsCount = maintenanceNotifications.filter((n) => n.severity === 'WARNING').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Toolbar */}
      <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#F6F3EE] dark:bg-[#110C0E] p-1 rounded-xl">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                section === item.id
                  ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] shadow-sm'
                  : 'text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
              }`}
            >
              <item.icon size={14} />
              {item.label}
              {item.id === 'MAINTENANCE' && maintenanceNotifications.length > 0 && (
                <span
                  className={`ml-1 font-mono text-[11px] font-bold ${
                    section === item.id
                      ? 'text-[#D4AF37] dark:text-[#140F10]'
                      : redAlertsCount > 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  ({maintenanceNotifications.length})
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            title="Descargar reporte financiero completo y contratos de alquiler en Excel (.xlsx)"
            className="px-3.5 py-2 rounded-xl border border-emerald-700/25 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-700 hover:text-white dark:hover:bg-emerald-600 dark:hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <FileSpreadsheet size={14} /> Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] text-xs font-semibold text-neutral-800 dark:text-[#EBE2DE] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileDown size={14} /> Exportar CSV
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2 rounded-xl bg-[#181214] dark:bg-[#22191C] dark:border dark:border-[#3A2E32] text-white text-xs font-semibold hover:bg-[#600010] dark:hover:bg-[#D4AF37] dark:hover:text-[#140F10] flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <LogOut size={14} /> Cerrar Sesión
          </button>
        </div>
      </div>

      {/* Automatic Preventive Maintenance Notifications (Red / Yellow by Latest Odometer) */}
      {maintenanceNotifications.length > 0 && (
        <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BellRing size={17} className={redAlertsCount > 0 ? 'text-red-700 dark:text-red-400' : 'text-amber-600 dark:text-amber-300'} />
              <div>
                <h3 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                  Notificaciones Automáticas de Mantenimiento Preventivo
                </h3>
                <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
                  Evaluación por última lectura de odómetro ·{' '}
                  {redAlertsCount > 0 && (
                    <span className="text-red-700 dark:text-red-400 font-semibold">{redAlertsCount} crítico(s) en rojo</span>
                  )}
                  {redAlertsCount > 0 && yellowAlertsCount > 0 && ' · '}
                  {yellowAlertsCount > 0 && (
                    <span className="text-amber-700 dark:text-amber-300 font-semibold">{yellowAlertsCount} próximo(s) en amarillo</span>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSection('MAINTENANCE')}
              className="text-xs font-semibold text-[#600010] dark:text-[#D4AF37] hover:underline whitespace-nowrap"
            >
              Ver plan preventivo completo
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {maintenanceNotifications.map(({ vehicle, latestOdometer, serviceLimitKm, kmRemaining, severity }) => {
              const isRed = severity === 'CRITICAL';
              return (
                <div
                  key={vehicle.id}
                  className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                    isRed
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800/60 text-red-950 dark:text-red-200'
                      : 'bg-amber-50 dark:bg-[#231B10] border-amber-300 dark:border-[#D4AF37]/45 text-amber-950 dark:text-[#F6E4AC]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs">
                      <AlertTriangle
                        size={14}
                        className={isRed ? 'text-red-700 dark:text-red-400 shrink-0' : 'text-amber-700 dark:text-amber-300 shrink-0'}
                      />
                      <span className={`font-bold ${isRed ? 'text-red-800 dark:text-red-300' : 'text-amber-900 dark:text-[#F2DC9B]'}`}>
                        {isRed
                          ? kmRemaining <= 0
                            ? 'ROJO · LÍMITE SUPERADO'
                            : 'ROJO · SERVICE URGENTE'
                          : 'AMARILLO · PRÓXIMO A LÍMITE'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold">{vehicle.nombre}</span>
                      <span className="font-mono text-[11px] opacity-75">({vehicle.placa})</span>
                    </div>
                    <p className="text-xs font-mono tabular-nums pl-5">
                      Odómetro: <strong>{latestOdometer.toLocaleString('es-PY')} km</strong> · Límite:{' '}
                      <strong>{serviceLimitKm.toLocaleString('es-PY')} km</strong> ·{' '}
                      {kmRemaining <= 0
                        ? `Excedido por ${Math.abs(kmRemaining).toLocaleString('es-PY')} km`
                        : `Faltan ${kmRemaining.toLocaleString('es-PY')} km`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('MAINTENANCE');
                      setMaintForm((prev) => ({
                        ...prev,
                        vehicleId: vehicle.id,
                        kilometraje: latestOdometer,
                        proximoServiceKm: latestOdometer + 5000,
                      }));
                      setTimeout(() => {
                        document.getElementById('preventive-task-form')?.scrollIntoView({ behavior: 'smooth' });
                      }, 80);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 text-white ${
                      isRed ? 'bg-red-700 hover:bg-red-800' : 'bg-amber-700 hover:bg-amber-800'
                    }`}
                  >
                    Atender
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Inline Feedback Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} aria-label="Cerrar aviso">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ==================== SECTION: OVERVIEW & FINANCE ==================== */}
      {section === 'OVERVIEW' && (
        <div className="space-y-6 animate-fadeIn">
          {/* 4-Column Financial KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A] flex items-center justify-between">
                Ingresos Facturados
                <TrendingUp size={15} className="text-[#600010] dark:text-[#D4AF37]" />
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-2">
                R$ {totalBilledBrl.toLocaleString('es-PY', { maximumFractionDigits: 0 })}
              </p>
              <p className="text-xs text-neutral-500 dark:text-[#A3979A] mt-2 font-mono tabular-nums">
                Cobrado: R$ {totalCollectedBrl.toFixed(0)} · Por cobrar: R$ {pendingReceivablesBrl.toFixed(0)}
              </p>
            </div>

            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A] flex items-center justify-between">
                Gastos Operativos (BRL Eq.)
                <Coins size={15} className="text-red-700 dark:text-red-400" />
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400 mt-2">
                R$ {totalExpensesBrl.toLocaleString('es-PY', { maximumFractionDigits: 0 })}
              </p>
              <p className="text-xs text-neutral-500 dark:text-[#A3979A] mt-2 tabular-nums">
                {data.expenses.length} movimientos registrados
              </p>
            </div>

            <div className="bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] rounded-2xl p-6">
              <p className="text-xs font-medium text-white/80 dark:text-[#140F10]/80 flex items-center justify-between">
                Utilidad Neta ({marginPercent}%)
                <Landmark size={15} className="text-[#D4AF37] dark:text-[#140F10]" />
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[#F3D87B] dark:text-[#140F10] mt-2">
                R$ {netProfitBrl.toLocaleString('es-PY', { maximumFractionDigits: 0 })}
              </p>
              <p className="text-xs text-white/75 dark:text-[#140F10]/75 mt-2 font-mono tabular-nums">
                Gs. {Math.round(netProfitBrl * rates.PYG).toLocaleString('es-PY')}
              </p>
            </div>

            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A] flex items-center justify-between">
                Clientes Fijos & Cauciones
                <UserCheck size={15} className="text-[#A8861E] dark:text-[#E2C258]" />
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-2">
                {data.fixedClients.length} Clientes
              </p>
              <p className="text-xs text-neutral-500 dark:text-[#A3979A] mt-2 font-mono tabular-nums">
                Caución retenida: R$ {heldDepositsBrl.toFixed(0)}
              </p>
            </div>
          </div>

          {/* Interactive Executive Recharts Analytics: Monthly Rentals, Deposits, Occupancy & Expenses */}
          <ExecutiveFinanceCharts
            monthlyMetrics={monthlyMetricsData}
            expenseCategoryData={expenseCategoryData}
            rates={rates}
            isDark={isDark}
            chartWindowMonths={chartWindowMonths}
            onChangeWindowMonths={setChartWindowMonths}
            onExportExcel={handleExportExcel}
            onNavigateReservations={() => setSection('RESERVATIONS')}
          />

          {/* Per-Vehicle Financial & Mechanical Profitability Table */}
          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBE4E0] dark:border-[#2B2124] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                  Rentabilidad y Estado por Unidad
                </h3>
                <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
                  Control financiero individual (ingresos vs gastos mecánicos/seguro/cuotas)
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-500 dark:text-[#A3979A] tabular-nums">
                {data.fleet.filter((v) => v.estado === 'Disponible').length} disp. ·{' '}
                {data.fleet.filter((v) => v.estado === 'Alquilado').length} alq. ·{' '}
                {data.fleet.filter((v) => v.estado === 'En Taller').length} taller
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF8F6] dark:bg-[#120D0F] text-[11px] font-semibold text-neutral-500 dark:text-[#A3979A] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                    <th className="px-5 py-3">Vehículo</th>
                    <th className="px-5 py-3">Estado</th>
                    <th className="px-5 py-3 text-right">Días Alq.</th>
                    <th className="px-5 py-3 text-right">Ingresos</th>
                    <th className="px-5 py-3 text-right">Gastos</th>
                    <th className="px-5 py-3 text-right">Neto Unidad</th>
                    <th className="px-5 py-3 text-right">Odómetro / Próx. Service</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE9] dark:divide-[#261D20] text-sm">
                  {vehicleFinancials.map((row) => (
                    <tr
                      key={row.vehicle.id}
                      className={
                        row.severity === 'CRITICAL'
                          ? 'bg-red-50/55 dark:bg-red-950/35 hover:bg-red-50 dark:hover:bg-red-950/50'
                          : row.severity === 'WARNING'
                          ? 'bg-amber-50/55 dark:bg-[#231B10]/80 hover:bg-amber-50 dark:hover:bg-[#2B2113]'
                          : 'hover:bg-[#FAF8F6]/60 dark:hover:bg-[#1E171A]/70'
                      }
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-neutral-900 dark:text-[#F7F2EB]">{row.vehicle.nombre}</p>
                        <p className="text-xs font-mono text-neutral-500 dark:text-[#A3979A]">{row.vehicle.placa}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <span
                          className={
                            row.vehicle.estado === 'Disponible'
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : row.vehicle.estado === 'Alquilado'
                              ? 'text-amber-700 dark:text-amber-300 font-semibold'
                              : 'text-red-700 dark:text-red-400 font-semibold'
                          }
                        >
                          {row.vehicle.estado}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-neutral-700 dark:text-[#D9CFD2]">
                        {row.rentedDays}d ({row.rentalsCount})
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-neutral-900 dark:text-[#F7F2EB]">
                        R$ {row.revenue.toFixed(0)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                        R$ {row.expenses.toFixed(0)}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-mono font-bold tabular-nums ${
                          row.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        R$ {row.net.toFixed(0)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums">
                        <p className="text-neutral-800 dark:text-[#EBE2DE]">
                          {row.latestOdometer.toLocaleString('es-PY')} km
                        </p>
                        <p
                          className={
                            row.severity === 'CRITICAL'
                              ? 'text-red-700 dark:text-red-400 font-bold'
                              : row.severity === 'WARNING'
                              ? 'text-amber-700 dark:text-amber-300 font-bold'
                              : 'text-neutral-500 dark:text-[#A3979A]'
                          }
                        >
                          {row.severity === 'CRITICAL'
                            ? `URGENTE (${row.kmToService <= 0 ? 'Excedido' : `Faltan ${row.kmToService}`} km)`
                            : row.severity === 'WARNING'
                            ? `PRÓXIMO (Faltan ${row.kmToService.toLocaleString('es-PY')} km)`
                            : `Faltan ${row.kmToService.toLocaleString('es-PY')} km`}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Resumen Ejecutivo Local (datos reales de Supabase) */}
          <div className="bg-[#181214] dark:bg-[#1A1215] dark:border dark:border-[#D4AF37]/30 text-white rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrainCircuit size={22} className="text-[#D4AF37]" />
                <div>
                  <h4 className="text-base font-bold luxury-title">JM Business Intelligence</h4>
                  <p className="text-xs text-white/65">
                    Auditoría financiera, mecánica y de fidelización en base a tus datos reales
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingAi}
                onClick={handleRunAiAnalysis}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#140F10] text-xs font-bold hover:bg-[#e0bd4c] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {loadingAi ? 'Analizando flota...' : 'Generar Análisis Ejecutivo'}
              </button>
            </div>
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-sm text-white/90 whitespace-pre-line leading-relaxed min-h-[72px]">
              {aiAnalysis ||
                'Presiona "Generar Análisis Ejecutivo" para evaluar rentabilidad por vehículo, alertas de mantenimiento y oportunidades con clientes fijos.'}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION: RESERVATIONS & CONFLICT-FREE TIMELINE ==================== */}
      {section === 'RESERVATIONS' && (
        <div className="space-y-6 animate-fadeIn">
          {/* 14-Day Fleet Availability Timeline */}
          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBE4E0] dark:border-[#2B2124] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold luxury-title text-[#181214] dark:text-[#F7F2EB] flex items-center gap-2">
                  <Calendar size={16} className="text-[#600010] dark:text-[#D4AF37]" /> Matriz de Ocupación (Próximos 14 días)
                </h3>
                <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
                  Verificación visual anti-cruce de reservas por unidad
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-neutral-500 dark:text-[#A3979A]">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 inline-block" /> Libre
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-[#600010] inline-block" /> Ocupado
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF8F6] dark:bg-[#120D0F] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                    <th className="px-4 py-2.5 text-left font-semibold text-neutral-600 dark:text-[#C4B9B5] min-w-[170px]">
                      Unidad
                    </th>
                    {next14Days.map((ymd) => (
                      <th key={ymd} className="px-1.5 py-2.5 text-center font-mono text-neutral-500 dark:text-[#A3979A] min-w-[44px]">
                        {formatShortDate(ymd)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE9] dark:divide-[#261D20]">
                  {data.fleet.map((v) => {
                    const carRes = activeReservations.filter((r) =>
                      r.vehicleId ? r.vehicleId === v.id : r.auto === v.nombre
                    );
                    return (
                      <tr key={v.id}>
                        <td className="px-4 py-2.5 font-semibold text-neutral-900 dark:text-[#F7F2EB]">
                          {v.nombre}{' '}
                          <span className="font-mono text-[11px] text-neutral-400 dark:text-[#82767A]">({v.placa})</span>
                        </td>
                        {next14Days.map((ymd) => {
                          const occupied = isDateOccupied(ymd, carRes);
                          return (
                            <td key={ymd} className="p-1 text-center">
                              <div
                                title={`${v.nombre} · ${formatDisplayDate(ymd)}: ${
                                  occupied ? 'Reservado' : 'Libre'
                                }`}
                                className={`h-6 rounded ${
                                  v.estado === 'En Taller'
                                    ? 'bg-amber-200/70 dark:bg-[#D4AF37]/25'
                                    : occupied
                                    ? 'bg-[#600010]'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/50'
                                }`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Manual / Walk-in / Fixed-Client Reservation Creator */}
          <form
            onSubmit={handleCreateManualReservation}
            className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold luxury-title text-[#181214] dark:text-[#F7F2EB] flex items-center gap-2">
                <CalendarPlus size={17} className="text-[#600010] dark:text-[#D4AF37]" /> Nueva Reserva Manual (Control Anti-Cruce)
              </h3>
              {data.fixedClients.length > 0 && (
                <select
                  value={manualRes.fixedClientId}
                  onChange={(e) => handleSelectFixedClientForRes(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#D4AF37] bg-amber-50/60 dark:bg-[#231B10]/80 text-xs font-semibold text-[#600010] dark:text-[#D4AF37]"
                >
                  <option value="">Autocompletar desde Cliente Fijo...</option>
                  {data.fixedClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.tier} · -{c.discountPercent}%)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {manualResConflict && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
                <ShieldAlert size={16} />
                <span>
                  Cruce de fechas detectado: esta unidad ya tiene reserva del{' '}
                  <strong>{formatDisplayDate(manualResConflict.inicio)}</strong> al{' '}
                  <strong>{formatDisplayDate(manualResConflict.fin)}</strong>.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Vehículo</label>
                <select
                  value={manualRes.vehicleId}
                  onChange={(e) => setManualRes({ ...manualRes, vehicleId: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                >
                  {data.fleet.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre} ({v.placa})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Cliente</label>
                <input
                  type="text"
                  required
                  value={manualRes.cliente}
                  onChange={(e) => setManualRes({ ...manualRes, cliente: e.target.value })}
                  placeholder="Nombre completo"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">CI / RUC</label>
                <input
                  type="text"
                  value={manualRes.ci}
                  onChange={(e) => setManualRes({ ...manualRes, ci: e.target.value })}
                  placeholder="Documento"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">WhatsApp</label>
                <input
                  type="text"
                  value={manualRes.celular}
                  onChange={(e) => setManualRes({ ...manualRes, celular: e.target.value })}
                  placeholder="+595..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Retiro</label>
                <input
                  type="date"
                  required
                  value={manualRes.inicio}
                  onChange={(e) => setManualRes({ ...manualRes, inicio: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Devolución</label>
                <input
                  type="date"
                  required
                  value={manualRes.fin}
                  onChange={(e) => setManualRes({ ...manualRes, fin: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Monto Pagado (R$)</label>
                <input
                  type="number"
                  min={0}
                  value={manualRes.pagado}
                  onChange={(e) => setManualRes({ ...manualRes, pagado: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">
                  Tarifa Pactada Opcional (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Automático según días"
                  value={manualRes.overrideTotalBrl}
                  onChange={(e) => setManualRes({ ...manualRes, overrideTotalBrl: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
            </div>

            {/* Live Pricing Preview when selecting Vehicle, Dates & Fixed Client Profile */}
            {(() => {
              const selectedVeh = data.fleet.find((v) => v.id === manualRes.vehicleId);
              const selectedClient = data.fixedClients.find((c) => c.id === manualRes.fixedClientId);
              if (!selectedVeh || !manualRes.inicio || !manualRes.fin || manualRes.inicio > manualRes.fin) {
                return null;
              }
              const days = calculateRentalDays(manualRes.inicio, manualRes.fin);
              const baseBrl = selectedVeh.precio * days;
              const discountPct = selectedClient ? selectedClient.discountPercent : 0;
              const estimatedTotal = Number((baseBrl * (1 - discountPct / 100)).toFixed(2));
              return (
                <div className="p-3.5 rounded-xl bg-[#FAF8F6] dark:bg-[#120D0F] border border-[#E8E1DC] dark:border-[#2C2225] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-[#181214] dark:text-[#F7F2EB]">
                      Cálculo contrato ({days} día{days > 1 ? 's' : ''} · R$ {selectedVeh.precio}/día):
                    </span>
                    <span className="ml-2 font-mono text-neutral-600 dark:text-[#C4B9B5] tabular-nums">
                      Base R$ {baseBrl.toFixed(0)}
                      {selectedClient && ` · Perfil ${selectedClient.tier} (-${discountPct}%)`}
                      {selectedClient?.depositExempt && ' · Exonerado de caución'}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-sm text-[#600010] dark:text-[#D4AF37] tabular-nums">
                    Total estimado:{' '}
                    {manualRes.overrideTotalBrl
                      ? `R$ ${Number(manualRes.overrideTotalBrl).toFixed(0)} (tarifa manual)`
                      : `R$ ${estimatedTotal.toFixed(0)}`}
                  </span>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-3 text-xs text-neutral-600 dark:text-[#C4B9B5]">
                <select
                  value={manualRes.status}
                  onChange={(e) => setManualRes({ ...manualRes, status: e.target.value as ReservationStatus })}
                  className="px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="Confirmada">Estado: Confirmada</option>
                  <option value="En Curso">Estado: En Curso</option>
                  <option value="Pendiente">Estado: Pendiente</option>
                  <option value="Completada">Estado: Completada</option>
                </select>
                <select
                  value={manualRes.metodoPago}
                  onChange={(e) =>
                    setManualRes({ ...manualRes, metodoPago: e.target.value as Reservation['metodoPago'] })
                  }
                  className="px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="Efectivo">Efectivo</option>
                  <option value="PIX">PIX</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Tarjeta">Tarjeta</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={Boolean(manualResConflict)}
                className="px-5 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#E2C258] disabled:opacity-50 flex items-center gap-1.5"
              >
                <Save size={14} /> Guardar Reserva
              </button>
            </div>
          </form>

          {/* Reservations Ledger & Check-in/Check-out */}
          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#EBE4E0] dark:border-[#2B2124] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {(['TODAS', 'Pendiente', 'Confirmada', 'En Curso', 'Completada', 'Cancelada'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setResStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        resStatusFilter === st
                          ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                          : 'bg-[#F6F3EE] dark:bg-[#110C0E] text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="relative flex-1 md:w-64">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-[#82767A]" />
                  <input
                    type="text"
                    value={resSearch}
                    onChange={(e) => setResSearch(e.target.value)}
                    placeholder="Buscar cliente, CI o vehículo..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#110C0E] text-neutral-900 dark:text-[#F7F2EB] text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportContractsExcel}
                  title="Exportar los contratos visibles y su control de depósitos a Excel (.xlsx)"
                  className="px-3.5 py-2 rounded-xl border border-emerald-700/25 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-700 hover:text-white dark:hover:bg-emerald-600 dark:hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <FileSpreadsheet size={14} /> Contratos .xlsx ({filteredReservations.length})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF8F6] dark:bg-[#120D0F] text-[11px] font-semibold text-neutral-500 dark:text-[#A3979A] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                    <th className="px-4 py-3">Cliente / Doc</th>
                    <th className="px-4 py-3">Vehículo</th>
                    <th className="px-4 py-3">Fechas</th>
                    <th className="px-4 py-3 text-right">Total / Pagado</th>
                    <th className="px-4 py-3">Caución</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE9] dark:divide-[#261D20] text-xs">
                  {filteredReservations.map((r) => {
                    const saldo = Math.max(0, r.total - r.pagado);
                    return (
                      <tr key={r.id} className="hover:bg-[#FAF8F6]/60 dark:hover:bg-[#1E171A]/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-neutral-900 dark:text-[#F7F2EB]">{r.cliente}</p>
                          <p className="font-mono text-neutral-500 dark:text-[#A3979A]">
                            {r.ci} · {r.celular}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-neutral-800 dark:text-[#EBE2DE]">{r.auto}</p>
                          <p className="font-mono text-neutral-500 dark:text-[#A3979A]">
                            {r.kmSalida ? `${r.kmSalida.toLocaleString('es-PY')} km` : 'Sin km salida'}
                            {r.kmRetorno ? ` → ${r.kmRetorno.toLocaleString('es-PY')} km` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-neutral-700 dark:text-[#D9CFD2]">
                          <p>
                            {formatDisplayDate(r.inicio)} → {formatDisplayDate(r.fin)}
                          </p>
                          <p className="text-neutral-400 dark:text-[#82767A]">
                            {r.dias} día(s) · {r.metodoPago}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          <p className="font-bold text-[#600010] dark:text-[#D4AF37]">R$ {r.total.toFixed(0)}</p>
                          <p className={saldo > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'}>
                            Pagado R$ {r.pagado.toFixed(0)} {saldo > 0 ? `(Debe ${saldo.toFixed(0)})` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-medium text-neutral-700 dark:text-[#D9CFD2]">
                          {r.depositoEstado}
                          {r.depositoBrl > 0 ? ` (R$ ${r.depositoBrl})` : ''}
                        </td>
                        <td className="px-4 py-3 font-semibold text-neutral-800 dark:text-[#EBE2DE]">{r.status}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const matchedVeh =
                                  data.fleet.find((v) =>
                                    r.vehicleId ? v.id === r.vehicleId : v.nombre === r.auto
                                  ) || null;
                                const matchedClient =
                                  data.fixedClients.find(
                                    (c) =>
                                      c.id === r.clientId ||
                                      c.documentId.trim().toLowerCase() === r.ci.trim().toLowerCase()
                                  ) || null;
                                downloadRentalContractPdf({
                                  reservation: r,
                                  vehicle: matchedVeh,
                                  fixedClient: matchedClient,
                                  rates,
                                });
                                notify('success', `Contrato PDF de ${r.cliente} generado.`);
                              }}
                              title="Descargar Contrato PDF"
                              className="px-2.5 py-1.5 rounded-lg bg-[#600010]/10 dark:bg-[#D4AF37]/15 text-[#600010] dark:text-[#F3D87B] border border-[#600010]/20 dark:border-[#D4AF37]/30 font-semibold hover:bg-[#600010] hover:text-white dark:hover:bg-[#D4AF37] dark:hover:text-[#140F10] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <FileDown size={13} /> PDF
                            </button>
                            <a
                              href={buildClientConfirmationWhatsAppUrl({
                                reservation: r,
                                vehicle:
                                  data.fleet.find((v) =>
                                    r.vehicleId ? v.id === r.vehicleId : v.nombre === r.auto
                                  ) || null,
                                rates,
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Confirmar reserva al cliente por WhatsApp"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-semibold hover:bg-emerald-700 hover:text-white transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <MessageCircle size={13} /> WhatsApp
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingRes({
                                  ...r,
                                  checklistEntrega: r.checklistEntrega || DEFAULT_CHECKLIST,
                                  checklistRetorno: r.checklistRetorno || DEFAULT_CHECKLIST,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#F6F3EE] dark:bg-[#110C0E] text-[#600010] dark:text-[#D4AF37] font-semibold hover:bg-[#600010] dark:bg-[#D4AF37] hover:text-white dark:text-[#140F10] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Edit3 size={13} /> Editar / Acta
                            </button>
                            {confirmDeleteResId === r.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiService.deleteReservation(r.id);
                                  setConfirmDeleteResId(null);
                                  await onRefresh();
                                  notify('success', 'Reserva eliminada.');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-red-700 text-white font-semibold"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteResId(r.id)}
                                aria-label="Eliminar reserva"
                                className="p-1.5 rounded-lg text-neutral-400 dark:text-[#82767A] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredReservations.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-sm text-neutral-400 dark:text-[#82767A]">
                        No hay reservas que coincidan con el filtro seleccionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION: GESTIÓN DE CLIENTES (clientes_fijos) ==================== */}
      {section === 'CLIENTS' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Module Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A]">
                Clientes Fijos ({data.storageBackend === 'supabase' ? 'Tabla clientes_fijos' : 'Registro local'})
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-1.5">
                {data.fixedClients.length}{' '}
                <span className="text-sm font-normal text-neutral-500 dark:text-[#A3979A]">perfiles activos</span>
              </p>
            </div>
            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A]">Alquileres Asociados</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#600010] dark:text-[#D4AF37] mt-1.5">
                {data.fixedClients.reduce((acc, c) => acc + c.totalRentals, 0)}{' '}
                <span className="text-sm font-normal text-neutral-500 dark:text-[#A3979A]">contratos recurrentes</span>
              </p>
            </div>
            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A]">Facturación Acumulada Clientes Fijos</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-1.5">
                R${' '}
                {data.fixedClients
                  .reduce((acc, c) => acc + c.totalSpentBrl, 0)
                  .toLocaleString('es-PY', { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSaveFixedClient}
            className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold luxury-title text-[#181214] dark:text-[#F7F2EB] flex items-center gap-2">
                  <Award size={17} className="text-[#D4AF37]" />
                  Gestión de Clientes · {clientForm.id ? 'Editar Perfil Recurrente' : 'Registrar Cliente Fijo'}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-[#A3979A] mt-0.5">
                  Al reservar con su CI/RUC, el sistema aplica automáticamente el descuento del perfil y exoneración de caución.
                </p>
              </div>
              {clientForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setClientForm({
                      fullName: '',
                      documentId: '',
                      phone: '',
                      email: '',
                      address: 'Ciudad del Este',
                      cityCountry: 'Paraguay',
                      driverLicenseNumber: '',
                      driverLicenseExpiry: '',
                      tier: 'Frecuente',
                      discountPercent: 5,
                      depositExempt: false,
                      notes: '',
                    })
                  }
                  className="text-xs font-semibold text-neutral-500 dark:text-[#A3979A] hover:text-neutral-900 dark:hover:text-[#F7F2EB]"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Nombre completo</label>
                <input
                  type="text"
                  required
                  value={clientForm.fullName}
                  onChange={(e) => setClientForm({ ...clientForm, fullName: e.target.value })}
                  placeholder="Ej. Roberto Benítez"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">CI / RUC / DNI</label>
                <input
                  type="text"
                  required
                  value={clientForm.documentId}
                  onChange={(e) => setClientForm({ ...clientForm, documentId: e.target.value })}
                  placeholder="Ej. 3890124"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">WhatsApp</label>
                <input
                  type="text"
                  required
                  value={clientForm.phone}
                  onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                  placeholder="+595 981..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Email (opcional)</label>
                <input
                  type="email"
                  value={clientForm.email}
                  onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                  placeholder="cliente@empresa.com"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Dirección</label>
                <input
                  type="text"
                  value={clientForm.address}
                  onChange={(e) => setClientForm({ ...clientForm, address: e.target.value })}
                  placeholder="Ciudad del Este"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Nro. Licencia Conducir</label>
                <input
                  type="text"
                  value={clientForm.driverLicenseNumber}
                  onChange={(e) => setClientForm({ ...clientForm, driverLicenseNumber: e.target.value })}
                  placeholder="Licencia / Registro"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Vencimiento Licencia</label>
                <input
                  type="date"
                  value={clientForm.driverLicenseExpiry}
                  onChange={(e) => setClientForm({ ...clientForm, driverLicenseExpiry: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Perfil</label>
                  <select
                    value={clientForm.tier}
                    onChange={(e) => {
                      const nextTier = e.target.value as ClientTier;
                      const presetDiscount = nextTier === 'VIP' ? 15 : nextTier === 'Corporativo' ? 10 : 5;
                      setClientForm({
                        ...clientForm,
                        tier: nextTier,
                        discountPercent: presetDiscount,
                        depositExempt: nextTier === 'VIP' ? true : clientForm.depositExempt,
                      });
                    }}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                  >
                    <option value="Frecuente">Frecuente (5%)</option>
                    <option value="Corporativo">Corporativo (10%)</option>
                    <option value="VIP">VIP (15%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Descuento (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={clientForm.discountPercent}
                    onChange={(e) =>
                      setClientForm({ ...clientForm, discountPercent: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Ciudad / País</label>
                <input
                  type="text"
                  value={clientForm.cityCountry}
                  onChange={(e) => setClientForm({ ...clientForm, cityCountry: e.target.value })}
                  placeholder="Paraguay / Brasil"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
              <div className="sm:col-span-1 lg:col-span-3">
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">
                  Notas / Preferencias del Cliente
                </label>
                <input
                  type="text"
                  value={clientForm.notes}
                  onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })}
                  placeholder="Observaciones de entrega, facturación o preferencias..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-800 dark:text-[#EBE2DE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={clientForm.depositExempt}
                  onChange={(e) => setClientForm({ ...clientForm, depositExempt: e.target.checked })}
                  className="w-4 h-4 accent-[#600010]"
                />
                Exonerar depósito de caución (Gs. 5.000.000) por historial verificado
              </label>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#E2C258] flex items-center gap-1.5"
              >
                <Save size={14} /> {clientForm.id ? 'Actualizar Cliente' : 'Guardar en clientes_fijos'}
              </button>
            </div>
          </form>

          {/* Fixed Clients Table */}
          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#EBE4E0] dark:border-[#2B2124] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {(['TODOS', 'VIP', 'Corporativo', 'Frecuente'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setClientTierFilter(tier)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      clientTierFilter === tier
                        ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                        : 'bg-[#F6F3EE] dark:bg-[#110C0E] text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
              <div className="relative w-full md:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-[#82767A]" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Buscar por nombre, CI o teléfono..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF8F6] dark:bg-[#120D0F] text-[11px] font-semibold text-neutral-500 dark:text-[#A3979A] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Documento / Licencia</th>
                    <th className="px-4 py-3">Perfil & Descuento Auto</th>
                    <th className="px-4 py-3 text-right">Alquileres</th>
                    <th className="px-4 py-3 text-right">Facturación Acum.</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE9] dark:divide-[#261D20] text-xs">
                  {filteredClients.map((c) => {
                    const licBadge = getExpiryBadge(c.driverLicenseExpiry);
                    const associatedHistory = data.reservations.filter(
                      (r) =>
                        r.clientId === c.id ||
                        r.ci.trim().toLowerCase() === c.documentId.trim().toLowerCase()
                    );
                    const isExpanded = selectedClientHistoryId === c.id;

                    return (
                      <React.Fragment key={c.id}>
                        <tr className={isExpanded ? 'bg-[#FAF8F6] dark:bg-[#120D0F]' : 'hover:bg-[#FAF8F6]/60 dark:hover:bg-[#1E171A]/70'}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-neutral-900 dark:text-[#F7F2EB]">{c.fullName}</p>
                            <p className="text-neutral-500 dark:text-[#A3979A] font-mono">
                              {c.phone}
                              {c.email ? ` · ${c.email}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <p className="text-neutral-800 dark:text-[#EBE2DE]">Doc: {c.documentId}</p>
                            <p className="text-neutral-500 dark:text-[#A3979A]">
                              Lic: {c.driverLicenseNumber || 'N/D'}{' '}
                              {c.driverLicenseExpiry && (
                                <span className={licBadge.tone}>({licBadge.label})</span>
                              )}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#600010] dark:text-[#D4AF37]">
                              {c.tier} · -{c.discountPercent}% automático
                            </p>
                            <p className="text-neutral-500 dark:text-[#A3979A]">
                              {c.depositExempt ? 'Exonerado de caución' : 'Caución estándar'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                            {associatedHistory.length}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#600010] dark:text-[#D4AF37]">
                            R$ {c.totalSpentBrl.toFixed(0)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedClientHistoryId(isExpanded ? null : c.id)
                                }
                                className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 transition-colors ${
                                  isExpanded
                                    ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                                    : 'bg-[#F6F3EE] dark:bg-[#110C0E] text-[#600010] dark:text-[#D4AF37] hover:bg-[#600010] dark:bg-[#D4AF37] hover:text-white dark:text-[#140F10]'
                                }`}
                              >
                                <History size={13} /> Historial ({associatedHistory.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectFixedClientForRes(c.id);
                                  setSection('RESERVATIONS');
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] text-neutral-700 dark:text-[#D9CFD2] font-semibold hover:bg-[#F6F3EE] dark:hover:bg-[#22191C]"
                              >
                                Reservar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setClientForm({
                                    id: c.id,
                                    fullName: c.fullName,
                                    documentId: c.documentId,
                                    phone: c.phone,
                                    email: c.email || '',
                                    address: c.address,
                                    cityCountry: c.cityCountry,
                                    driverLicenseNumber: c.driverLicenseNumber || '',
                                    driverLicenseExpiry: c.driverLicenseExpiry || '',
                                    tier: c.tier,
                                    discountPercent: c.discountPercent,
                                    depositExempt: c.depositExempt,
                                    notes: c.notes || '',
                                  })
                                }
                                className="p-1.5 rounded-lg text-neutral-600 dark:text-[#C4B9B5] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C] hover:text-[#600010] dark:hover:text-[#D4AF37]"
                                aria-label="Editar cliente"
                              >
                                <Edit3 size={14} />
                              </button>
                              {confirmDeleteClientId === c.id ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiService.deleteFixedClient(c.id);
                                    setConfirmDeleteClientId(null);
                                    await onRefresh();
                                    notify('success', 'Cliente eliminado.');
                                  }}
                                  className="px-2 py-1 rounded bg-red-700 text-white font-semibold"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteClientId(c.id)}
                                  className="p-1.5 rounded-lg text-neutral-400 dark:text-[#82767A] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                                  aria-label="Eliminar cliente"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-[#FAF8F6] dark:bg-[#120D0F]">
                            <td colSpan={6} className="px-6 py-4 border-t border-[#EBE4E0] dark:border-[#2B2124]">
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <p className="text-xs font-bold text-[#181214] dark:text-[#F7F2EB]">
                                    Historial de Alquileres Asociados — {c.fullName} ({c.tier})
                                  </p>
                                  <span className="text-[11px] font-mono text-neutral-500 dark:text-[#A3979A]">
                                    Beneficio aplicado en contratos: -{c.discountPercent}%
                                  </span>
                                </div>
                                {associatedHistory.length > 0 ? (
                                  <div className="overflow-x-auto bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-xl">
                                    <table className="w-full text-left border-collapse text-xs">
                                      <thead>
                                        <tr className="bg-[#F6F3EE] dark:bg-[#110C0E] text-neutral-500 dark:text-[#A3979A] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                                          <th className="px-3 py-2">Contrato</th>
                                          <th className="px-3 py-2">Vehículo</th>
                                          <th className="px-3 py-2">Periodo</th>
                                          <th className="px-3 py-2 text-right">Días</th>
                                          <th className="px-3 py-2 text-right">Desc.</th>
                                          <th className="px-3 py-2 text-right">Total</th>
                                          <th className="px-3 py-2">Estado</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[#F1ECE9] dark:divide-[#261D20]">
                                        {associatedHistory.map((r) => (
                                          <tr key={r.id}>
                                            <td className="px-3 py-2 font-mono text-neutral-500 dark:text-[#A3979A]">
                                              #{r.id.slice(0, 8).toUpperCase()}
                                            </td>
                                            <td className="px-3 py-2 font-semibold text-neutral-900 dark:text-[#F7F2EB]">
                                              {r.auto}
                                            </td>
                                            <td className="px-3 py-2 font-mono tabular-nums">
                                              {formatDisplayDate(r.inicio)} → {formatDisplayDate(r.fin)}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                                              {r.dias}d
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                              {r.descuentoPorcentaje > 0 ? `-${r.descuentoPorcentaje}%` : '0%'}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#600010] dark:text-[#D4AF37]">
                                              R$ {r.total.toFixed(0)}
                                            </td>
                                            <td className="px-3 py-2 font-semibold">{r.status}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                ) : (
                                  <p className="text-xs text-neutral-500 dark:text-[#A3979A] py-2">
                                    Este cliente aún no registra alquileres asociados. Usa el botón &quot;Reservar&quot; para crear su primer contrato con -{c.discountPercent}% automático.
                                  </p>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {filteredClients.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-sm text-neutral-400 dark:text-[#82767A]">
                        Aún no hay clientes registrados en clientes_fijos. Agrega tus clientes habituales arriba.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION: FLEET & MECHANICAL LOG ==================== */}
      {section === 'FLEET' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Fleet Top Action Bar */}
          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                Administración Integral de Flota ({data.fleet.length} unidades)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
                Agrega vehículos de cualquier tipo con su ficha técnica completa, fotos, precios, odómetro y vencimientos legales.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingVehicleTarget(null);
                setVehicleModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#E2C258] inline-flex items-center gap-2 whitespace-nowrap shadow-sm"
            >
              <Plus size={15} /> Agregar Nuevo Vehículo
            </button>
          </div>

          {/* Vehicle Compliance & Odometer Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {data.fleet.map((originalVehicle) => {
              const v = vehicleEdits[originalVehicle.id] || originalVehicle;
              const dirty = Boolean(vehicleEdits[originalVehicle.id]);
              const maintBadge = getExpiryBadge(v.proximoMantenimiento);
              const segBadge = getExpiryBadge(v.vencimientoSeguro);
              const habBadge = getExpiryBadge(v.vencimientoHabilitacion);
              const cuotaBadge = getExpiryBadge(v.vencimientoCuota);
              const kmRemaining = (v.proximoServiceKm || 0) - (v.kilometrajeActual || 0);

              const cabinThumbs = getVehicleCabinGallery(v);
              const photoAudit = getVehiclePhotoAudit(v);
              const isManualMode = v.statusMode === 'manual';
              const isStatusBusy = statusUpdatingId === v.id;

              const updateField = (patch: Partial<Vehicle>) => {
                setVehicleEdits((prev) => ({ ...prev, [v.id]: { ...v, ...patch } }));
              };

              return (
                <div
                  key={v.id}
                  className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EBE4E0] dark:border-[#2B2124]">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <SmartVehicleImage
                        src={getVehicleExteriorPhoto(v)}
                        alt={v.nombre}
                        vehicleId={v.id}
                        vehicleName={v.nombre}
                        vehicleColor={v.color}
                        className="w-20 h-12 object-cover bg-[#E8E5E0] dark:bg-[#191315] rounded-lg shrink-0 border border-[#E5DDD8] dark:border-[#2D2326]"
                      />
                      <div className="min-w-0">
                        <h4 className="font-bold text-base text-[#181214] dark:text-[#F7F2EB] truncate">{v.nombre}</h4>
                        <p className="text-xs font-mono text-neutral-500 dark:text-[#A3979A] truncate">
                          {v.placa} · {v.color} · {v.pasajeros} plazas ·{' '}
                          <span
                            className={
                              photoAudit.allVerified
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : 'text-amber-700 dark:text-[#E7C96B]'
                            }
                          >
                            {photoAudit.verifiedCount}/4 fotos reales
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          v.estado === 'Disponible'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : v.estado === 'Alquilado'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {v.estado === 'Disponible' ? (
                          <CheckCircle2 size={14} />
                        ) : v.estado === 'Alquilado' ? (
                          <KeyRound size={14} />
                        ) : (
                          <Wrench size={14} />
                        )}
                        {v.estado}
                      </span>
                      <span className="text-[11px] font-mono text-neutral-500 dark:text-[#A3979A]">
                        ({isManualMode ? 'Manual' : 'Auto'})
                      </span>
                    </div>
                  </div>

                  {/* One-Click Operational Status Switcher */}
                  <div className="bg-[#FAF8F6] dark:bg-[#120D0F] border border-[#E8E1DC] dark:border-[#2C2225] rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="grid grid-cols-4 gap-1.5 w-full">
                      <button
                        type="button"
                        disabled={isStatusBusy}
                        onClick={() => handleQuickStatusChange(originalVehicle, 'Disponible', 'manual')}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                          v.estado === 'Disponible' && isManualMode
                            ? 'bg-emerald-700 text-white shadow-sm'
                            : 'bg-white dark:bg-[#151012] border border-[#DFD6D0] dark:border-[#362B2E] text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                        }`}
                      >
                        <CheckCircle2 size={12} /> Disponible
                      </button>
                      <button
                        type="button"
                        disabled={isStatusBusy}
                        onClick={() => handleQuickStatusChange(originalVehicle, 'Alquilado', 'manual')}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                          v.estado === 'Alquilado' && isManualMode
                            ? 'bg-amber-600 text-white shadow-sm'
                            : 'bg-white dark:bg-[#151012] border border-[#DFD6D0] dark:border-[#362B2E] text-amber-800 dark:text-[#ECD183] hover:bg-amber-50 dark:hover:bg-[#2B2113]'
                        }`}
                      >
                        <KeyRound size={12} /> Alquilado
                      </button>
                      <button
                        type="button"
                        disabled={isStatusBusy}
                        onClick={() => handleQuickStatusChange(originalVehicle, 'En Taller', 'manual')}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                          v.estado === 'En Taller'
                            ? 'bg-red-700 text-white shadow-sm'
                            : 'bg-white dark:bg-[#151012] border border-[#DFD6D0] dark:border-[#362B2E] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50'
                        }`}
                      >
                        <Wrench size={12} /> Taller
                      </button>
                      <button
                        type="button"
                        disabled={isStatusBusy}
                        onClick={() => handleQuickStatusChange(originalVehicle, 'Disponible', 'auto')}
                        title="Cambiar automáticamente a Disponible o Alquilado según reservas del día"
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                          !isManualMode
                            ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] shadow-sm'
                            : 'bg-white dark:bg-[#151012] border border-[#DFD6D0] dark:border-[#362B2E] text-neutral-700 dark:text-[#D9CFD2] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C]'
                        }`}
                      >
                        <RefreshCw size={11} /> Auto
                      </button>
                    </div>
                  </div>

                  {/* 4-Angle Photo Audit Strip (Click any view to upload real photo) */}
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Exterior', src: cabinThumbs.exterior, real: photoAudit.exterior, isExt: true },
                      { label: 'Frontal Izq.', src: cabinThumbs.front, real: photoAudit.front, isExt: false },
                      { label: 'Parte Atrás', src: cabinThumbs.rear, real: photoAudit.rear, isExt: false },
                      { label: 'Maletero', src: cabinThumbs.trunk, real: photoAudit.trunk, isExt: false },
                    ].map((thumb) => (
                      <button
                        key={thumb.label}
                        type="button"
                        title={`${thumb.label}: ${thumb.real ? 'Foto real cargada' : 'Imagen referencial — clic para subir foto real'}`}
                        onClick={() => {
                          setEditingVehicleTarget(v);
                          setVehicleModalOpen(true);
                        }}
                        className="group relative h-14 rounded-lg overflow-hidden border border-[#E5DDD8] dark:border-[#2D2326] bg-[#181214] text-left"
                      >
                        <img
                          src={thumb.src}
                          alt={`${v.nombre} ${thumb.label}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover opacity-95 group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[10px] font-medium px-1.5 py-0.5 flex items-center justify-between gap-1 truncate">
                          <span className="truncate">{thumb.label}</span>
                          <span className={thumb.real ? 'text-emerald-400' : 'text-[#E7C96B]'}>
                            {thumb.real ? 'Real' : 'Ref.'}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-neutral-500 dark:text-[#A3979A] mb-1">Tarifa/Día (R$)</label>
                      <input
                        type="number"
                        value={v.precio}
                        onChange={(e) => updateField({ precio: Number(e.target.value) })}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-neutral-500 dark:text-[#A3979A] mb-1">Odómetro (km)</label>
                      <input
                        type="number"
                        value={v.kilometrajeActual}
                        onChange={(e) => updateField({ kilometrajeActual: Number(e.target.value) })}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-neutral-500 dark:text-[#A3979A] mb-1">Próx. Service (km)</label>
                      <input
                        type="number"
                        value={v.proximoServiceKm}
                        onChange={(e) => updateField({ proximoServiceKm: Number(e.target.value) })}
                        className={`w-full px-2.5 py-2 rounded-lg border font-mono font-semibold ${
                          kmRemaining <= 1000 ? 'border-red-400 dark:border-red-700/70 text-red-700 dark:text-red-400' : 'border-[#DFD6D0] dark:border-[#362B2E]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-neutral-500 dark:text-[#A3979A]">Próx. Mantenimiento</span>
                        <span className={maintBadge.tone}>{maintBadge.label}</span>
                      </div>
                      <input
                        type="date"
                        value={v.proximoMantenimiento || ''}
                        onChange={(e) => updateField({ proximoMantenimiento: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-neutral-500 dark:text-[#A3979A]">Seguro / Carta Verde</span>
                        <span className={segBadge.tone}>{segBadge.label}</span>
                      </div>
                      <input
                        type="date"
                        value={v.vencimientoSeguro || ''}
                        onChange={(e) => updateField({ vencimientoSeguro: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-neutral-500 dark:text-[#A3979A]">Habilitación Municipal</span>
                        <span className={habBadge.tone}>{habBadge.label}</span>
                      </div>
                      <input
                        type="date"
                        value={v.vencimientoHabilitacion || ''}
                        onChange={(e) => updateField({ vencimientoHabilitacion: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-neutral-500 dark:text-[#A3979A]">Venc. Cuota / Leasing</span>
                        <span className={cuotaBadge.tone}>{cuotaBadge.label}</span>
                      </div>
                      <input
                        type="date"
                        value={v.vencimientoCuota || ''}
                        onChange={(e) => updateField({ vencimientoCuota: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!dirty}
                      onClick={() => handleSaveVehicle(v)}
                      className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        dirty
                          ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] hover:bg-[#42000B] dark:hover:bg-[#E2C258]'
                          : 'bg-[#F6F3EE] dark:bg-[#110C0E] text-neutral-400 dark:text-[#82767A] cursor-not-allowed'
                      }`}
                    >
                      <Save size={14} /> {dirty ? 'Guardar Rápido' : 'Al Día'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingVehicleTarget(v);
                        setVehicleModalOpen(true);
                      }}
                      className="py-2.5 px-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs font-semibold text-[#181214] dark:text-[#F7F2EB] hover:border-[#600010] dark:hover:border-[#D4AF37] hover:text-[#600010] dark:hover:text-[#D4AF37] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Edit3 size={14} /> Ficha Completa
                    </button>

                    {confirmDeleteVehicleId === v.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteVehicle(v)}
                          className="py-2 px-2.5 rounded-xl bg-red-700 text-white text-[11px] font-bold hover:bg-red-800"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteVehicleId(null)}
                          className="py-2 px-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-[11px]"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteVehicleId(v.id)}
                        title="Eliminar unidad"
                        className="py-2.5 px-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-neutral-500 dark:text-[#A3979A] hover:text-red-700 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-700/70 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                Bitácora de Tareas Preventivas y Próximo Service por Kilometraje
              </h4>
              <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
                Registra cambios de aceite, cubiertas o frenos y visualiza el contador regresivo de km por unidad en la pestaña Mantenimiento.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSection('MAINTENANCE')}
              className="px-4 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#E2C258] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Wrench size={14} /> Abrir Mantenimiento Preventivo
            </button>
          </div>
        </div>
      )}

      {/* ==================== SECTION: PREVENTIVE MAINTENANCE ==================== */}
      {section === 'MAINTENANCE' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A]">Alertas de Service por Kilometraje</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-1.5">
                {maintenanceNotifications.length}{' '}
                <span className="text-sm font-normal text-neutral-500 dark:text-[#A3979A]">
                  de {data.fleet.length} unidades ({redAlertsCount} rojo · {yellowAlertsCount} amarillo)
                </span>
              </p>
            </div>
            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A]">Tareas Registradas</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#600010] dark:text-[#D4AF37] mt-1.5">
                {data.maintenanceLogs.length}{' '}
                <span className="text-sm font-normal text-neutral-500 dark:text-[#A3979A]">intervenciones</span>
              </p>
            </div>
            <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
              <p className="text-xs font-medium text-neutral-500 dark:text-[#A3979A]">Inversión en Mantenimiento</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-1.5">
                R${' '}
                {data.maintenanceLogs
                  .reduce((acc, m) => acc + Number(m.costoBrl || 0), 0)
                  .toLocaleString('es-PY', { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>

          {/* Per-Vehicle Scheduled Service Countdown */}
          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE4E0] dark:border-[#2B2124] pb-4">
              <div>
                <h3 className="text-base font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                  Próximo Service Programado por Kilometraje
                </h3>
                <p className="text-xs text-neutral-500 dark:text-[#A3979A]">
                  Seguimiento en tiempo real del odómetro actual respecto al próximo service preventivo de cada vehículo
                </p>
              </div>
              <span className="text-xs text-neutral-500 dark:text-[#A3979A]">Intervalo estándar recomendado: 5.000 km</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.fleet.map((v) => {
                const odoInfo = vehicleOdometerMap[v.id];
                const currentKm = odoInfo?.latestOdometer ?? Number(v.kilometrajeActual || 0);
                const nextKm = odoInfo?.serviceLimitKm ?? Number(v.proximoServiceKm || 0);
                const kmRemaining = nextKm - currentKm;
                const intervalWindow = 5000;
                const consumedRatio =
                  nextKm > 0 ? Math.min(100, Math.max(0, ((intervalWindow - kmRemaining) / intervalWindow) * 100)) : 0;

                const isRed = odoInfo?.severity === 'CRITICAL';
                const isYellow = odoInfo?.severity === 'WARNING';
                const statusLabel = isRed
                  ? kmRemaining <= 0
                    ? `ROJO · Service vencido por ${Math.abs(kmRemaining).toLocaleString('es-PY')} km`
                    : `ROJO · Service urgente, faltan ${kmRemaining.toLocaleString('es-PY')} km`
                  : isYellow
                  ? `AMARILLO · Próximo a límite, faltan ${kmRemaining.toLocaleString('es-PY')} km`
                  : `Al día · faltan ${kmRemaining.toLocaleString('es-PY')} km`;

                const statusTextColor = isRed
                  ? 'text-red-700 dark:text-red-400 font-bold'
                  : isYellow
                  ? 'text-amber-700 dark:text-amber-300 font-bold'
                  : 'text-emerald-700 dark:text-emerald-400 font-semibold';

                const cardTone = isRed
                  ? 'border-red-300 dark:border-red-800/60 bg-red-50/50 dark:bg-red-950/35'
                  : isYellow
                  ? 'border-amber-300 dark:border-[#D4AF37]/45 bg-amber-50/50 dark:bg-[#231B10]/80'
                  : 'border-[#EBE4E0] dark:border-[#2B2124] bg-[#FAF8F6]/60 dark:bg-[#1C1518]/60';

                const barColor = isRed ? 'bg-red-600' : isYellow ? 'bg-amber-500' : 'bg-[#600010]';

                const lastLog = data.maintenanceLogs.find((m) => m.vehicleId === v.id);
                const dateBadge = getExpiryBadge(v.proximoMantenimiento);

                return (
                  <div
                    key={v.id}
                    className={`border rounded-xl p-4 space-y-3 ${cardTone}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <SmartVehicleImage
                          src={getVehicleExteriorPhoto(v)}
                          alt={v.nombre}
                          vehicleId={v.id}
                          vehicleName={v.nombre}
                          vehicleColor={v.color}
                          className="w-16 h-10 object-cover bg-[#E8E5E0] dark:bg-[#191315] rounded-lg border border-[#EFEAE6] dark:border-[#2C2225]"
                        />
                        <div>
                          <h4 className="font-bold text-sm text-[#181214] dark:text-[#F7F2EB]">{v.nombre}</h4>
                          <p className="text-xs font-mono text-neutral-500 dark:text-[#A3979A]">
                            {v.placa} · {v.estado}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMaintForm((prev) => ({
                            ...prev,
                            vehicleId: v.id,
                            kilometraje: currentKm,
                            proximoServiceKm: currentKm + 5000,
                          }));
                          document.getElementById('preventive-task-form')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className={`px-3 py-1.5 rounded-lg text-white text-xs font-semibold whitespace-nowrap ${
                          isRed ? 'bg-red-700 hover:bg-red-800' : isYellow ? 'bg-amber-700 hover:bg-amber-800' : 'bg-[#600010] hover:bg-[#42000B] dark:hover:bg-[#E2C258]'
                        }`}
                      >
                        Registrar tarea
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                      <div>
                        <p className="text-neutral-500 dark:text-[#A3979A]">Última Lectura Odómetro</p>
                        <p className="font-mono font-bold tabular-nums text-neutral-900 dark:text-[#F7F2EB]">
                          {currentKm.toLocaleString('es-PY')} km
                        </p>
                      </div>
                      <div>
                        <p className="text-neutral-500 dark:text-[#A3979A]">Límite Service KM</p>
                        <p className="font-mono font-bold tabular-nums text-[#600010] dark:text-[#D4AF37]">
                          {nextKm.toLocaleString('es-PY')} km
                        </p>
                      </div>
                      <div>
                        <p className="text-neutral-500 dark:text-[#A3979A]">Fecha Programada</p>
                        <p className={`font-mono tabular-nums ${dateBadge.tone}`}>
                          {v.proximoMantenimiento ? formatDisplayDate(v.proximoMantenimiento) : 'Sin definir'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={statusTextColor}>{statusLabel}</span>
                        <span className="font-mono text-[11px] text-neutral-500 dark:text-[#A3979A] tabular-nums">
                          {Math.round(consumedRatio)}% recorrido del ciclo
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#E8E0DB] dark:bg-[#2A2024] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${consumedRatio}%` }}
                        />
                      </div>
                    </div>

                    <div className="text-xs text-neutral-600 dark:text-[#C4B9B5] pt-1 border-t border-[#EBE4E0] dark:border-[#2B2124]">
                      {lastLog ? (
                        <span>
                          Último registro: <strong>{formatDisplayDate(lastLog.fecha)}</strong> · {lastLog.tipo} —{' '}
                          {lastLog.descripcion}
                        </span>
                      ) : (
                        <span className="text-neutral-400 dark:text-[#82767A]">
                          Sin intervenciones preventivas cargadas para esta unidad.
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Preventive Task Registration Form */}
          <form
            id="preventive-task-form"
            onSubmit={handleAddMaintenance}
            className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold luxury-title text-[#181214] dark:text-[#F7F2EB] flex items-center gap-2">
                  <Wrench size={17} className="text-[#600010] dark:text-[#D4AF37]" />{' '}
                  {editingMaintId
                    ? 'Editar Tarea de Mantenimiento'
                    : 'Registrar Tarea de Mantenimiento Preventivo'}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-[#A3979A] mt-0.5">
                  Actualiza automáticamente el odómetro del vehículo, programa el próximo service por km y opcionalmente registra el gasto.
                </p>
              </div>
              {editingMaintId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMaintId(null);
                    setMaintForm((prev) => ({
                      ...prev,
                      descripcion: '',
                      costoBrl: 0,
                      taller: '',
                      proximaFecha: '',
                    }));
                  }}
                  className="text-xs font-semibold text-neutral-500 dark:text-[#A3979A] hover:text-neutral-900 dark:hover:text-[#F7F2EB]"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            {/* Quick Task Presets */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium text-neutral-500 dark:text-[#A3979A]">Plantillas rápidas:</span>
              {(
                [
                  {
                    label: 'Cambio de Aceite y Filtros',
                    tipo: 'Preventivo' as MaintenanceType,
                    intervalKm: 5000,
                    desc: 'Cambio de aceite sintético de motor + filtro de aceite y filtro de aire',
                  },
                  {
                    label: 'Cambio / Rotación de Cubiertas',
                    tipo: 'Neumáticos' as MaintenanceType,
                    intervalKm: 20000,
                    desc: 'Cambio / rotación de cubiertas, calibración de válvulas, alineación y balanceo',
                  },
                  {
                    label: 'Frenos y Pastillas',
                    tipo: 'Frenos' as MaintenanceType,
                    intervalKm: 15000,
                    desc: 'Revisión y cambio de pastillas de freno, rectificación de discos y purgado de líquido',
                  },
                  {
                    label: 'Batería y Eléctrico',
                    tipo: 'Batería' as MaintenanceType,
                    intervalKm: 30000,
                    desc: 'Control de carga de alternador, bornes y reemplazo preventivo de batería',
                  },
                  {
                    label: 'Inspección y Correas',
                    tipo: 'Inspección' as MaintenanceType,
                    intervalKm: 10000,
                    desc: 'Inspección preventiva de correas, bujías, fluidos de transmisión y refrigerante',
                  },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const currentVehicle = data.fleet.find((v) => v.id === maintForm.vehicleId);
                    const baseKm = Number(maintForm.kilometraje || currentVehicle?.kilometrajeActual || 0);
                    setMaintForm((prev) => ({
                      ...prev,
                      tipo: preset.tipo,
                      descripcion: preset.desc,
                      proximoServiceKm: baseKm + preset.intervalKm,
                    }));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#F6F3EE] dark:bg-[#110C0E] border border-[#E5DDD8] dark:border-[#2D2326] text-xs font-semibold text-[#181214] dark:text-[#F7F2EB] hover:border-[#600010] dark:hover:border-[#D4AF37] hover:text-[#600010] dark:hover:text-[#D4AF37] transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Vehículo</label>
                <select
                  value={maintForm.vehicleId}
                  onChange={(e) => {
                    const veh = data.fleet.find((x) => x.id === e.target.value);
                    setMaintForm({
                      ...maintForm,
                      vehicleId: e.target.value,
                      kilometraje: veh?.kilometrajeActual || 0,
                      proximoServiceKm: (veh?.kilometrajeActual || 0) + 5000,
                    });
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  {data.fleet.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre} ({v.placa})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Categoría</label>
                <select
                  value={maintForm.tipo}
                  onChange={(e) => setMaintForm({ ...maintForm, tipo: e.target.value as MaintenanceType })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="Preventivo">Preventivo (Aceite / Filtros)</option>
                  <option value="Neumáticos">Cubiertas / Alineación</option>
                  <option value="Frenos">Frenos y Suspensión</option>
                  <option value="Batería">Batería / Eléctrico</option>
                  <option value="Inspección">Inspección Técnica / Correas</option>
                  <option value="Correctivo">Correctivo</option>
                  <option value="Chapa y Pintura">Chapa y Pintura</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Fecha Realizada</label>
                <input
                  type="date"
                  required
                  value={maintForm.fecha}
                  onChange={(e) => setMaintForm({ ...maintForm, fecha: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Costo (R$ BRL)</label>
                <input
                  type="number"
                  min={0}
                  value={maintForm.costoBrl}
                  onChange={(e) => setMaintForm({ ...maintForm, costoBrl: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">KM al Servicio</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={maintForm.kilometraje}
                  onChange={(e) => setMaintForm({ ...maintForm, kilometraje: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-neutral-600 dark:text-[#C4B9B5]">Próx. Service (km)</label>
                  <div className="flex items-center gap-1">
                    {[5000, 10000, 20000].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() =>
                          setMaintForm((prev) => ({
                            ...prev,
                            proximoServiceKm: Number(prev.kilometraje || 0) + inc,
                          }))
                        }
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F6F3EE] dark:bg-[#110C0E] text-[#600010] dark:text-[#D4AF37] hover:bg-[#600010] dark:bg-[#D4AF37] hover:text-white dark:text-[#140F10]"
                      >
                        +{(inc / 1000).toFixed(0)}k
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  min={0}
                  value={maintForm.proximoServiceKm}
                  onChange={(e) =>
                    setMaintForm({ ...maintForm, proximoServiceKm: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Próx. Fecha Estimada</label>
                <input
                  type="date"
                  value={maintForm.proximaFecha}
                  onChange={(e) => setMaintForm({ ...maintForm, proximaFecha: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Taller / Mecánico</label>
                <input
                  type="text"
                  value={maintForm.taller}
                  onChange={(e) => setMaintForm({ ...maintForm, taller: e.target.value })}
                  placeholder="Ej. Taller Central CDE"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">
                  Detalle de la tarea preventiva / Repuestos utilizados
                </label>
                <input
                  type="text"
                  required
                  value={maintForm.descripcion}
                  onChange={(e) => setMaintForm({ ...maintForm, descripcion: e.target.value })}
                  placeholder="Ej. Cambio de aceite sintético 5W30, filtro de aceite/aire y rotación de 4 cubiertas"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {!editingMaintId ? (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-[#D9CFD2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintForm.syncExpense}
                    onChange={(e) => setMaintForm({ ...maintForm, syncExpense: e.target.checked })}
                    className="w-4 h-4 accent-[#600010]"
                  />
                  Imputar costo automáticamente al Libro de Gastos
                </label>
              ) : (
                <span className="text-xs text-amber-800 dark:text-[#ECD183] font-medium">
                  Editando registro existente del historial preventivo
                </span>
              )}
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#E2C258] flex items-center gap-1.5"
              >
                {editingMaintId ? (
                  <>
                    <Save size={14} /> Guardar Cambios Mecánicos
                  </>
                ) : (
                  <>
                    <Plus size={14} /> Registrar Tarea Preventiva
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Preventive Maintenance History Table */}
          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBE4E0] dark:border-[#2B2124] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h4 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                Historial de Mantenimiento Preventivo ({filteredMaintenanceLogs.length})
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={maintFilterVeh}
                  onChange={(e) => setMaintFilterVeh(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs"
                >
                  <option value="TODOS">Todos los vehículos</option>
                  {data.fleet.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre}
                    </option>
                  ))}
                </select>
                <select
                  value={maintFilterType}
                  onChange={(e) => setMaintFilterType(e.target.value as 'TODOS' | MaintenanceType)}
                  className="px-3 py-1.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs"
                >
                  <option value="TODOS">Todos los tipos</option>
                  <option value="Preventivo">Preventivo (Aceite/Filtros)</option>
                  <option value="Neumáticos">Cubiertas</option>
                  <option value="Frenos">Frenos</option>
                  <option value="Batería">Batería</option>
                  <option value="Inspección">Inspección</option>
                  <option value="Correctivo">Correctivo</option>
                  <option value="Chapa y Pintura">Chapa y Pintura</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF8F6] dark:bg-[#120D0F] text-neutral-500 dark:text-[#A3979A] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Vehículo</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Descripción / Taller</th>
                    <th className="px-4 py-3 text-right">KM Servicio</th>
                    <th className="px-4 py-3 text-right">Próx. Service</th>
                    <th className="px-4 py-3 text-right">Costo (R$)</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE9] dark:divide-[#261D20]">
                  {filteredMaintenanceLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF8F6]/60 dark:hover:bg-[#1E171A]/70">
                      <td className="px-4 py-3 font-mono whitespace-nowrap">{formatDisplayDate(log.fecha)}</td>
                      <td className="px-4 py-3 font-semibold text-neutral-900 dark:text-[#F7F2EB]">{log.vehicleName}</td>
                      <td className="px-4 py-3 font-medium text-[#600010] dark:text-[#D4AF37]">{log.tipo}</td>
                      <td className="px-4 py-3">
                        <p className="text-neutral-800 dark:text-[#EBE2DE]">{log.descripcion}</p>
                        {log.taller && <p className="text-neutral-400 dark:text-[#82767A]">{log.taller}</p>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {log.kilometraje.toLocaleString('es-PY')} km
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-neutral-700 dark:text-[#D9CFD2]">
                        {log.proximoServiceKm ? `${log.proximoServiceKm.toLocaleString('es-PY')} km` : '—'}
                        {log.proximaFecha ? (
                          <span className="block text-[11px] text-neutral-400 dark:text-[#82767A]">
                            {formatDisplayDate(log.proximaFecha)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#600010] dark:text-[#D4AF37] whitespace-nowrap">
                        R$ {log.costoBrl.toFixed(0)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMaintId(log.id);
                              setMaintForm({
                                vehicleId: log.vehicleId,
                                tipo: log.tipo,
                                fecha: log.fecha,
                                kilometraje: log.kilometraje,
                                proximoServiceKm: log.proximoServiceKm || log.kilometraje + 5000,
                                proximaFecha: log.proximaFecha || '',
                                taller: log.taller || '',
                                descripcion: log.descripcion,
                                costoBrl: log.costoBrl,
                                syncExpense: false,
                              });
                              document
                                .getElementById('preventive-task-form')
                                ?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            title="Editar mantenimiento"
                            className="p-1.5 rounded-lg text-neutral-500 dark:text-[#A3979A] hover:text-[#600010] dark:hover:text-[#D4AF37] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C]"
                            aria-label="Editar registro preventivo"
                          >
                            <Edit3 size={14} />
                          </button>
                          {confirmDeleteMaintId === log.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiService.deleteMaintenanceLog(log.id);
                                setConfirmDeleteMaintId(null);
                                await onRefresh();
                                notify('success', 'Registro preventivo eliminado.');
                              }}
                              className="px-2 py-1 rounded bg-red-700 text-white font-semibold"
                            >
                              Confirmar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMaintId(log.id)}
                              className="p-1.5 rounded-lg text-neutral-400 dark:text-[#82767A] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                              aria-label="Eliminar registro preventivo"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredMaintenanceLogs.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-6 py-10 text-center text-neutral-400 dark:text-[#82767A]">
                        Sin tareas de mantenimiento registradas para este filtro. Completa el formulario superior para programar la primera tarea.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION: EXPENSES LEDGER ==================== */}
      {section === 'EXPENSES' && (
        <div className="space-y-6 animate-fadeIn">
          <form
            id="expense-entry-form"
            onSubmit={handleAddExpense}
            className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                {editingExpenseId ? 'Editar Gasto Operativo' : 'Registrar Gasto Operativo'}
              </h3>
              {editingExpenseId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpenseId(null);
                    setNewExpense({
                      vehicleId: '',
                      descripcion: '',
                      monto: 0,
                      moneda: 'BRL',
                      categoria: 'Mantenimiento',
                      fecha: getTodayYmd(),
                    });
                  }}
                  className="text-xs font-semibold text-neutral-500 dark:text-[#A3979A] hover:text-neutral-900 dark:hover:text-[#F7F2EB]"
                >
                  Cancelar edición
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Fecha</label>
                <input
                  type="date"
                  required
                  value={newExpense.fecha}
                  onChange={(e) => setNewExpense({ ...newExpense, fecha: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Unidad (opcional)</label>
                <select
                  value={newExpense.vehicleId}
                  onChange={(e) => setNewExpense({ ...newExpense, vehicleId: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="">General Flota</option>
                  {data.fleet.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Concepto</label>
                <input
                  type="text"
                  required
                  value={newExpense.descripcion}
                  onChange={(e) => setNewExpense({ ...newExpense, descripcion: e.target.value })}
                  placeholder="Ej. Póliza anual / Lavado completo"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Categoría</label>
                <select
                  value={newExpense.categoria}
                  onChange={(e) =>
                    setNewExpense({ ...newExpense, categoria: e.target.value as ExpenseCategory })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="Mantenimiento">Mantenimiento</option>
                  <option value="Seguro">Seguro</option>
                  <option value="Cuota">Cuota Vehículo</option>
                  <option value="Lavado">Lavado</option>
                  <option value="Neumáticos">Neumáticos</option>
                  <option value="Combustible">Combustible</option>
                  <option value="Habilitación">Habilitación</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Monto y Moneda</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    required
                    value={newExpense.monto || ''}
                    onChange={(e) => setNewExpense({ ...newExpense, monto: Number(e.target.value) })}
                    placeholder="0"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                  />
                  <select
                    value={newExpense.moneda}
                    onChange={(e) =>
                      setNewExpense({ ...newExpense, moneda: e.target.value as 'BRL' | 'PYG' })
                    }
                    className="px-2.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs font-semibold"
                  >
                    <option value="BRL">R$</option>
                    <option value="PYG">Gs</option>
                  </select>
                </div>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#E2C258] flex items-center justify-center gap-1.5"
                >
                  {editingExpenseId ? (
                    <>
                      <Save size={14} /> Guardar
                    </>
                  ) : (
                    <>
                      <Plus size={14} /> Registrar
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#EBE4E0] dark:border-[#2B2124] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(['TODAS', 'Mantenimiento', 'Seguro', 'Cuota', 'Lavado', 'Neumáticos', 'Otro'] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setExpFilterCat(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        expFilterCat === cat
                          ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                          : 'bg-[#F6F3EE] dark:bg-[#110C0E] text-neutral-600 dark:text-[#C4B9B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                      }`}
                    >
                      {cat}
                    </button>
                  )
                )}
              </div>
              <select
                value={expFilterVeh}
                onChange={(e) => setExpFilterVeh(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs"
              >
                <option value="TODOS">Todas las unidades</option>
                {data.fleet.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF8F6] dark:bg-[#120D0F] text-neutral-500 dark:text-[#A3979A] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Unidad</th>
                    <th className="px-4 py-3">Concepto</th>
                    <th className="px-4 py-3">Categoría</th>
                    <th className="px-4 py-3 text-right">Original</th>
                    <th className="px-4 py-3 text-right">Equiv. BRL</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE9] dark:divide-[#261D20]">
                  {filteredExpenses.map((exp) => {
                    const brlEq = exp.moneda === 'PYG' ? exp.monto / rates.PYG : exp.monto;
                    return (
                      <tr key={exp.id} className="hover:bg-[#FAF8F6]/60 dark:hover:bg-[#1E171A]/70">
                        <td className="px-4 py-3 font-mono">{formatDisplayDate(exp.fecha)}</td>
                        <td className="px-4 py-3 font-medium text-neutral-700 dark:text-[#D9CFD2]">
                          {exp.vehicleName || 'General Flota'}
                        </td>
                        <td className="px-4 py-3 font-semibold text-neutral-900 dark:text-[#F7F2EB]">{exp.descripcion}</td>
                        <td className="px-4 py-3 text-neutral-600 dark:text-[#C4B9B5]">{exp.categoria}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {exp.moneda === 'BRL' ? 'R$' : 'Gs.'} {exp.monto.toLocaleString('es-PY')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400">
                          - R$ {brlEq.toFixed(0)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingExpenseId(exp.id);
                                setNewExpense({
                                  vehicleId: exp.vehicleId || '',
                                  descripcion: exp.descripcion,
                                  monto: exp.monto,
                                  moneda: exp.moneda,
                                  categoria: exp.categoria,
                                  fecha: exp.fecha,
                                });
                                document
                                  .getElementById('expense-entry-form')
                                  ?.scrollIntoView({ behavior: 'smooth' });
                              }}
                              title="Editar gasto"
                              className="p-1.5 rounded-lg text-neutral-500 dark:text-[#A3979A] hover:text-[#600010] dark:hover:text-[#D4AF37] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C]"
                              aria-label="Editar gasto"
                            >
                              <Edit3 size={14} />
                            </button>
                            {confirmDeleteExpId === exp.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiService.deleteExpense(exp.id);
                                  setConfirmDeleteExpId(null);
                                  await onRefresh();
                                  notify('success', 'Gasto eliminado.');
                                }}
                                className="px-2 py-1 rounded bg-red-700 text-white font-semibold"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteExpId(exp.id)}
                                className="p-1.5 rounded-lg text-neutral-400 dark:text-[#82767A] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                                aria-label="Eliminar gasto"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredExpenses.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-neutral-400 dark:text-[#82767A]">
                        Sin gastos registrados para este filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION: AUTOMATED SMS REMINDERS ==================== */}
      {section === 'SMS' && (
        <SmsRemindersPanel
          onNotify={(msg, tone) => notify(tone === 'err' ? 'error' : 'success', msg)}
        />
      )}

      {/* ==================== MODAL: CHECK-IN / CHECK-OUT & LIQUIDATION ==================== */}
      {editingRes && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#181214]/60 dark:bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveReservationCheckInOut}
            className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EBE4E0] dark:border-[#2B2124] pb-4">
              <div>
                <p className="text-xs font-mono text-neutral-500 dark:text-[#A3979A]">
                  Operación #{editingRes.id.slice(0, 8).toUpperCase()} · {editingRes.auto}
                </p>
                <h4 className="text-xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                  Editar Reserva, Liquidación e Inspección — {editingRes.cliente}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingRes(null)}
                className="p-2 rounded-lg text-neutral-500 dark:text-[#A3979A] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C]"
              >
                <X size={18} />
              </button>
            </div>

            {/* Editable Client, Vehicle & Dates */}
            <div className="p-4 rounded-xl bg-[#FAF8F6] dark:bg-[#120D0F] border border-[#E8E1DC] dark:border-[#2C2225] space-y-3 text-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-[#600010] dark:text-[#D4AF37]">
                Datos del Cliente, Unidad y Fechas
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Nombre del Cliente</label>
                  <input
                    type="text"
                    required
                    value={editingRes.cliente}
                    onChange={(e) => setEditingRes({ ...editingRes, cliente: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">CI / RUC / DNI</label>
                  <input
                    type="text"
                    required
                    value={editingRes.ci}
                    onChange={(e) => setEditingRes({ ...editingRes, ci: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">WhatsApp</label>
                  <input
                    type="text"
                    required
                    value={editingRes.celular}
                    onChange={(e) => setEditingRes({ ...editingRes, celular: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] font-mono"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Dirección</label>
                  <input
                    type="text"
                    value={editingRes.direccion}
                    onChange={(e) => setEditingRes({ ...editingRes, direccion: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012]"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Vehículo Asignado</label>
                  <select
                    value={editingRes.vehicleId}
                    onChange={(e) => {
                      const nextVeh = data.fleet.find((v) => v.id === e.target.value);
                      if (nextVeh) {
                        setEditingRes({
                          ...editingRes,
                          vehicleId: nextVeh.id,
                          auto: nextVeh.nombre,
                          tarifaDiariaBrl: nextVeh.precio,
                        });
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012]"
                  >
                    {data.fleet.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nombre} ({v.placa}) — R$ {v.precio}/día
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Fecha Retiro</label>
                  <input
                    type="date"
                    required
                    value={editingRes.inicio}
                    onChange={(e) => setEditingRes({ ...editingRes, inicio: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Hora Retiro</label>
                  <input
                    type="time"
                    value={editingRes.horaInicio}
                    onChange={(e) => setEditingRes({ ...editingRes, horaInicio: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Fecha Devolución</label>
                  <input
                    type="date"
                    required
                    min={editingRes.inicio}
                    value={editingRes.fin}
                    onChange={(e) => setEditingRes({ ...editingRes, fin: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Hora Devolución</label>
                  <input
                    type="time"
                    value={editingRes.horaFin}
                    onChange={(e) => setEditingRes({ ...editingRes, horaFin: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Editable Pricing & Payment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Tarifa Diaria (R$)</label>
                <input
                  type="number"
                  min={0}
                  value={editingRes.tarifaDiariaBrl}
                  onChange={(e) =>
                    setEditingRes({ ...editingRes, tarifaDiariaBrl: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Descuento (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editingRes.descuentoPorcentaje}
                  onChange={(e) =>
                    setEditingRes({ ...editingRes, descuentoPorcentaje: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-neutral-600 dark:text-[#C4B9B5]">Total Contrato (R$)</label>
                  <button
                    type="button"
                    onClick={() => {
                      const days = calculateRentalDays(editingRes.inicio, editingRes.fin);
                      const base =
                        Number(editingRes.tarifaDiariaBrl || 0) *
                        days *
                        (1 - Number(editingRes.descuentoPorcentaje || 0) / 100);
                      const nextTotal = Math.max(
                        0,
                        Number((base + Number(editingRes.cargosExtraBrl || 0)).toFixed(2))
                      );
                      setEditingRes({ ...editingRes, total: nextTotal, dias: days });
                    }}
                    className="text-[10px] font-semibold text-[#600010] dark:text-[#D4AF37] hover:underline"
                  >
                    Recalcular ({calculateRentalDays(editingRes.inicio, editingRes.fin)}d)
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingRes.total}
                  onChange={(e) => setEditingRes({ ...editingRes, total: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono font-bold text-[#600010] dark:text-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Método de Pago</label>
                <select
                  value={editingRes.metodoPago}
                  onChange={(e) =>
                    setEditingRes({ ...editingRes, metodoPago: e.target.value as PaymentMethod })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="PIX">PIX (Brasil)</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia SIPAP</option>
                  <option value="Tarjeta">Tarjeta</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Estado Operativo</label>
                <select
                  value={editingRes.status}
                  onChange={(e) =>
                    setEditingRes({ ...editingRes, status: e.target.value as ReservationStatus })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="Pendiente">Pendiente</option>
                  <option value="Confirmada">Confirmada</option>
                  <option value="En Curso">En Curso (En calle)</option>
                  <option value="Completada">Completada (Devuelta)</option>
                  <option value="Cancelada">Cancelada (Libera fechas)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Monto Pagado (R$)</label>
                <input
                  type="number"
                  min={0}
                  value={editingRes.pagado}
                  onChange={(e) => setEditingRes({ ...editingRes, pagado: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">
                  Cargos Extra (Lavado/KM/Mora R$)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={editingRes.cargosExtraBrl}
                    onChange={(e) =>
                      setEditingRes({ ...editingRes, cargosExtraBrl: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                  />
                  <button
                    type="button"
                    title={`Sumar tasa lavado R$ ${FEE_WASHING_BRL}`}
                    onClick={() =>
                      setEditingRes({
                        ...editingRes,
                        cargosExtraBrl: Number(editingRes.cargosExtraBrl || 0) + FEE_WASHING_BRL,
                      })
                    }
                    className="px-2.5 py-2 rounded-xl bg-[#F6F3EE] dark:bg-[#110C0E] text-xs font-semibold text-[#600010] dark:text-[#D4AF37] whitespace-nowrap"
                  >
                    +Lavado
                  </button>
                </div>
              </div>
            </div>

            {/* Deposit / Caución */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm p-4 rounded-xl bg-[#FAF8F6] dark:bg-[#120D0F] border border-[#E8E1DC] dark:border-[#2C2225]">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">
                  Caución / Garantía Recibida (R$ Eq.)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editingRes.depositoBrl}
                  onChange={(e) => setEditingRes({ ...editingRes, depositoBrl: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Estado de la Caución</label>
                <select
                  value={editingRes.depositoEstado}
                  onChange={(e) =>
                    setEditingRes({ ...editingRes, depositoEstado: e.target.value as DepositStatus })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012]"
                >
                  <option value="Pendiente">Pendiente</option>
                  <option value="Retenido">Retenido en Garantía</option>
                  <option value="Devuelto">Devuelto al Cliente</option>
                  <option value="Aplicado a Daños">Aplicado a Daños</option>
                  <option value="Exonerado">Exonerado (Cliente Fijo)</option>
                </select>
              </div>
            </div>

            {/* Mechanical Check-Out / Check-In Odometer & Excess KM Calculator */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">KM Salida</label>
                <input
                  type="number"
                  value={editingRes.kmSalida ?? ''}
                  onChange={(e) =>
                    setEditingRes({
                      ...editingRes,
                      kmSalida: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">KM Retorno</label>
                <input
                  type="number"
                  value={editingRes.kmRetorno ?? ''}
                  onChange={(e) =>
                    setEditingRes({
                      ...editingRes,
                      kmRetorno: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Comb. Salida</label>
                <select
                  value={editingRes.combustibleSalida || 'Lleno'}
                  onChange={(e) =>
                    setEditingRes({ ...editingRes, combustibleSalida: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="Lleno">Lleno (4/4)</option>
                  <option value="3/4">3/4</option>
                  <option value="1/2">1/2</option>
                  <option value="1/4">1/4</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">Comb. Retorno</label>
                <select
                  value={editingRes.combustibleRetorno || 'Lleno'}
                  onChange={(e) =>
                    setEditingRes({ ...editingRes, combustibleRetorno: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E]"
                >
                  <option value="Lleno">Lleno (4/4)</option>
                  <option value="3/4">3/4</option>
                  <option value="1/2">1/2</option>
                  <option value="1/4">1/4</option>
                </select>
              </div>
            </div>

            {editingRes.kmSalida && editingRes.kmRetorno && editingRes.kmRetorno > editingRes.kmSalida && (
              (() => {
                const driven = editingRes.kmRetorno - editingRes.kmSalida;
                const included = calculateRentalDays(editingRes.inicio, editingRes.fin) * EXCESS_KM_LIMIT_PER_DAY;
                const excess = Math.max(0, driven - included);
                const fee = Number((excess * EXCESS_KM_FEE_BRL).toFixed(2));
                return (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-[#231B10] border border-amber-200 dark:border-[#D4AF37]/35 text-xs flex items-center justify-between gap-2">
                    <span>
                      Recorrido: <strong>{driven.toLocaleString('es-PY')} km</strong> · Límite incluido:{' '}
                      {included.toLocaleString('es-PY')} km · Excedente:{' '}
                      <strong>{excess.toLocaleString('es-PY')} km</strong>
                    </span>
                    {excess > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingRes({
                            ...editingRes,
                            cargosExtraBrl: Number(editingRes.cargosExtraBrl || 0) + fee,
                          })
                        }
                        className="px-3 py-1 rounded-lg bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] font-semibold whitespace-nowrap"
                      >
                        Aplicar +R$ {fee.toFixed(0)}
                      </button>
                    )}
                  </div>
                );
              })()
            )}

            {/* Physical Inspection Checklist */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2]">
                Checklist físico de recepción (Carrocería, Neumáticos, Auxilio y Documentos)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {(
                  [
                    ['carroceriaOk', 'Carrocería OK'],
                    ['neumaticosOk', 'Neumáticos OK'],
                    ['lucesOk', 'Luces OK'],
                    ['vidriosOk', 'Vidrios OK'],
                    ['auxilioGatoOk', 'Auxilio y Gato'],
                    ['documentosOk', 'Habilitación / Seguro'],
                    ['limpiezaOk', 'Limpieza OK'],
                  ] as const
                ).map(([key, label]) => {
                  const list = editingRes.checklistRetorno || DEFAULT_CHECKLIST;
                  return (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-2 rounded-lg border border-[#E8E1DC] dark:border-[#2C2225] bg-[#FAF8F6] dark:bg-[#120D0F] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(list[key])}
                        onChange={(e) =>
                          setEditingRes({
                            ...editingRes,
                            checklistRetorno: { ...list, [key]: e.target.checked },
                          })
                        }
                        className="accent-[#600010]"
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-[#C4B9B5] mb-1">
                Notas Operativas / Observaciones del Contrato
              </label>
              <textarea
                rows={2}
                value={editingRes.notas || ''}
                onChange={(e) => setEditingRes({ ...editingRes, notas: e.target.value })}
                placeholder="Observaciones adicionales sobre la entrega, cliente o vehículo..."
                className="w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EBE4E0] dark:border-[#2B2124]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const matchedVeh =
                      data.fleet.find(
                        (v) => v.id === editingRes.vehicleId || v.nombre === editingRes.auto
                      ) || null;
                    const matchedClient =
                      data.fixedClients.find(
                        (c) =>
                          c.id === editingRes.clientId ||
                          c.documentId.trim().toLowerCase() === editingRes.ci.trim().toLowerCase()
                      ) || null;
                    downloadRentalContractPdf({
                      reservation: editingRes,
                      vehicle: matchedVeh,
                      fixedClient: matchedClient,
                      rates,
                    });
                    notify('success', `Contrato PDF de ${editingRes.cliente} generado.`);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#F6F3EE] dark:bg-[#110C0E] border border-[#DFD6D0] dark:border-[#362B2E] text-[#600010] dark:text-[#D4AF37] text-xs font-semibold hover:bg-[#EDE5DD] dark:hover:bg-[#2B2024] inline-flex items-center gap-1.5"
                >
                  <FileDown size={14} /> Descargar Contrato PDF
                </button>
                <a
                  href={buildClientConfirmationWhatsAppUrl({
                    reservation: editingRes,
                    vehicle:
                      data.fleet.find(
                        (v) => v.id === editingRes.vehicleId || v.nombre === editingRes.auto
                      ) || null,
                    rates,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 inline-flex items-center gap-1.5"
                >
                  <MessageCircle size={14} /> Confirmar WhatsApp
                </a>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRes(null)}
                  className="px-4 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#E2C258] flex items-center gap-1.5"
                >
                  <CheckCircle2 size={14} /> Guardar Inspección y Liquidación
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {vehicleModalOpen && (
        <VehicleEditorModal
          initialVehicle={editingVehicleTarget}
          onSave={handleSaveVehicle}
          onClose={() => {
            setVehicleModalOpen(false);
            setEditingVehicleTarget(null);
          }}
        />
      )}
    </div>
  );
};