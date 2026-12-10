import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Box,
  Car,
  ChevronRight,
  Clock,
  FileText,
  Fingerprint,
  Fuel,
  Gauge,
  KeyRound,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  PhoneCall,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { BookingModal } from './components/BookingModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Showroom3DModal, ShowroomViewMode } from './components/Showroom3DModal';
import { SmartVehicleImage } from './components/SmartVehicleImage';
import { VehicleCard } from './components/VehicleCard';
import {
  CORPORATE_WA,
  DEFAULT_DEPOSIT_GS,
  EXCESS_KM_FEE_BRL,
  EXCESS_KM_LIMIT_PER_DAY,
  FEE_WASHING_BRL,
} from './constants';
import { apiService } from './services/apiService';
import { currencyService } from './services/currencyService';
import { AppData, ExchangeRates, PublicCatalogData, Tab, Vehicle } from './types';
import { findRangeConflict, getTodayYmd } from './utils/dateUtils';
import { getLocalLogoFallback } from './utils/vehicleImages';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>(Tab.RESERVATIONS);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [catalog, setCatalog] = useState<PublicCatalogData | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [rates, setRates] = useState<ExchangeRates>({ PYG: 1450, USD: 0.18 });

  // Date, passenger & category filters on public storefront
  const [filterStart, setFilterStart] = useState('');
  const [filterEnd, setFilterEnd] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'TODOS' | 'SUV_VAN' | 'COMPACT'>('TODOS');
  const [passengerFilter, setPassengerFilter] = useState<'TODOS' | '5' | '7'>('TODOS');
  const [catalogView, setCatalogView] = useState<'LIST' | '3D'>('LIST');
  const [showroomModal, setShowroomModal] = useState<{
    vehicleId: string;
    mode: ShowroomViewMode;
  } | null>(null);

  // Booking modal state
  const [bookingContext, setBookingContext] = useState<{
    vehicle: Vehicle;
    start?: string;
    end?: string;
  } | null>(null);

  // Admin authentication & data state (token kept strictly in memory inside apiService)
  const [authMode, setAuthMode] = useState<'env' | 'claimed' | 'unclaimed' | null>(null);
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminPassConfirm, setAdminPassConfirm] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [adminData, setAdminData] = useState<AppData | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      setCatalogError('');
      const data = await apiService.getPublicCatalog();
      setCatalog(data);
    } catch (err: any) {
      setCatalogError(err.message || 'No se pudo cargar el catálogo de vehículos.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const loadAdminOverview = useCallback(async () => {
    if (!apiService.hasToken()) return;
    try {
      const overview = await apiService.getAdminOverview();
      setAdminData(overview);
      await loadCatalog();
    } catch (err: any) {
      setAuthError(err.message || 'Sesión expirada. Ingresa nuevamente.');
      apiService.logoutAdmin();
      setAdminData(null);
    }
  }, [loadCatalog]);

  useEffect(() => {
    loadCatalog();
    currencyService.getRatesFromBRL().then(setRates);

    const handleSync = () => {
      if (document.visibilityState === 'visible') {
        loadCatalog();
      }
    };
    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleSync);
    return () => {
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleSync);
    };
  }, [loadCatalog]);

  useEffect(() => {
    if (activeTab === Tab.ADMIN && authMode === null) {
      apiService
        .getAuthStatus()
        .then((res) => setAuthMode(res.mode))
        .catch(() => setAuthMode('env'));
    }
  }, [activeTab, authMode]);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authMode === 'unclaimed') {
        if (adminPassInput.trim().length < 4) {
          throw new Error('La clave inicial debe tener al menos 4 caracteres.');
        }
        if (adminPassInput !== adminPassConfirm) {
          throw new Error('Las claves ingresadas no coinciden.');
        }
        await apiService.claimAdminPasscode(adminPassInput);
        setAuthMode('claimed');
      } else {
        await apiService.loginAdmin(adminPassInput);
      }
      setAdminPassInput('');
      setAdminPassConfirm('');
      await loadAdminOverview();
    } catch (err: any) {
      setAuthError(err.message || 'No se pudo iniciar sesión.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    apiService.logoutAdmin();
    setAdminData(null);
    setActiveTab(Tab.RESERVATIONS);
  };

  const filteredFleet = useMemo(() => {
    if (!catalog) return [];
    return catalog.fleet.filter((v) => {
      if (categoryFilter === 'SUV_VAN') {
        const isLarge =
          v.pasajeros >= 7 ||
          /tucson|suv|sportage|fortuner|hilux|rav4|voxy|van|pickup/i.test(v.nombre);
        if (!isLarge) return false;
      } else if (categoryFilter === 'COMPACT') {
        const isCompact =
          v.pasajeros <= 5 &&
          !/tucson|suv|sportage|fortuner|hilux|rav4|voxy|van|pickup/i.test(v.nombre);
        if (!isCompact) return false;
      }
      if (passengerFilter === '5' && Number(v.pasajeros) !== 5) return false;
      if (passengerFilter === '7' && Number(v.pasajeros) < 7) return false;
      return true;
    });
  }, [catalog, categoryFilter, passengerFilter]);

  const operationalCount = useMemo(
    () => (catalog ? catalog.fleet.filter((v) => v.estado === 'Disponible').length : 0),
    [catalog]
  );
  const rentedCount = useMemo(
    () => (catalog ? catalog.fleet.filter((v) => v.estado === 'Alquilado').length : 0),
    [catalog]
  );

  const todayYmd = getTodayYmd();

  const navigateTo = (tab: Tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FDFCFB] text-[#181214]">
      {/* TOP BAR CONTRACT: 3 Zones (Wordmark — 4 Links — 1 Primary CTA) */}
      <header className="sticky top-0 z-50 glass-header text-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo(Tab.RESERVATIONS)}
            className="text-xl font-bold luxury-title tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <span>
              JM <span className="text-[#D4AF37]">Alquiler</span>
            </span>
          </button>

          {/* Zone 2: Clean Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {[
              { id: Tab.RESERVATIONS, label: 'Flota' },
              { id: Tab.POLICIES, label: 'Tarifas y Reglas' },
              { id: Tab.LOCATION, label: 'Sede Central' },
              { id: Tab.ADMIN, label: 'Administración' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === item.id
                    ? 'text-[#D4AF37] border-[#D4AF37]'
                    : 'text-white/80 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Install App + Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="header" />

            {activeTab === Tab.ADMIN ? (
              <button
                type="button"
                onClick={() => navigateTo(Tab.RESERVATIONS)}
                className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[#D4AF37] text-[#181214] text-xs font-bold hover:bg-[#c5a12d] transition-colors whitespace-nowrap shrink-0"
              >
                Ver Catálogo
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (activeTab !== Tab.RESERVATIONS) {
                    navigateTo(Tab.RESERVATIONS);
                  }
                  setTimeout(() => {
                    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                  }, 80);
                }}
                className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[#D4AF37] text-[#181214] text-xs font-bold hover:bg-[#c5a12d] transition-colors whitespace-nowrap shrink-0"
              >
                Reservar Unidad
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menú"
              className="md:hidden p-2 rounded-lg text-white hover:bg-white/10"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/15 bg-[#42000B] px-6 py-4 flex flex-col gap-3 text-sm">
            {[
              { id: Tab.RESERVATIONS, label: 'Flota Disponible' },
              { id: Tab.POLICIES, label: 'Tarifas y Reglas' },
              { id: Tab.LOCATION, label: 'Sede Central' },
              { id: Tab.ADMIN, label: 'Administración' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`text-left py-1.5 font-medium ${
                  activeTab === item.id ? 'text-[#D4AF37]' : 'text-white/85'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-white/10">
              <PWAInstallButton variant="drawer" onAction={() => setMobileMenuOpen(false)} />
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1">
        {/* ==================== PUBLIC STOREFRONT ==================== */}
        {activeTab === Tab.RESERVATIONS && (
          <div className="animate-fadeIn">
            {/* Hero Section */}
            <section className="bg-gradient-to-br from-[#600010] to-[#42000B] text-white">
              <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <p className="text-xs font-semibold tracking-wider uppercase text-[#D4AF37]">
                    Ciudad del Este · Triple Frontera MERCOSUR
                  </p>
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold luxury-title leading-[1.08] text-white">
                    Movilidad ejecutiva sin contratiempos.
                  </h1>
                  <p className="text-base sm:text-lg text-white/80 max-w-xl leading-relaxed">
                    Flota propia con inspección mecánica al día, bloqueo instantáneo de fechas sin
                    cruces y tarifas preferenciales para clientes fijos.
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="px-6 py-3.5 rounded-xl bg-[#D4AF37] text-[#181214] font-bold text-sm hover:bg-[#c5a12d] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      Explorar flota disponible <ChevronRight size={16} />
                    </button>
                    <a
                      href={`https://wa.me/${CORPORATE_WA}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-3.5 rounded-xl border border-white/25 text-white text-sm font-semibold hover:bg-white/10 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <MessageCircle size={16} /> Atención directa
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-6 flex items-center justify-center">
                  <SmartVehicleImage
                    src="https://i.ibb.co/rGJHxvbm/Tucson-sin-fondo.png"
                    alt="Hyundai Tucson JM Alquiler"
                    vehicleId="1"
                    vehicleName="Hyundai Tucson 2012"
                    className="w-full max-w-xl object-contain drop-shadow-[0_28px_36px_rgba(0,0,0,0.45)]"
                  />
                </div>
              </div>
            </section>

            {/* 4-Column Operational Summary Strip */}
            <section className="bg-[#F6F3EE] border-y border-[#E5DDD8]">
              <div className="max-w-7xl mx-auto px-6 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
                <div>
                  <p className="text-neutral-500 mb-0.5">Tipo de cambio referencial</p>
                  <p className="font-mono font-bold text-sm text-[#181214] tabular-nums">
                    1 BRL = Gs. {rates.PYG.toLocaleString('es-PY')} · USD {rates.USD.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500 mb-0.5">Disponibilidad de flota</p>
                  <p className="font-semibold text-sm text-[#181214] tabular-nums">
                    {operationalCount} de {catalog?.fleet.length || 4} disponibles hoy
                    {rentedCount > 0 ? ` · ${rentedCount} alquilada(s)` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500 mb-0.5">Cobertura y respaldo</p>
                  <p className="font-semibold text-sm text-[#181214]">
                    Paraguay y MERCOSUR · Seguro + GPS
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500 mb-0.5">Horario de entregas</p>
                  <p className="font-semibold text-sm text-[#181214]">
                    Lun–Vie 08:00–17:00 · Sáb–Dom 08:00–12:00
                  </p>
                </div>
              </div>
            </section>

            {/* Catalog & Conflict-Free Date Search */}
            <section id="catalog" className="max-w-7xl mx-auto px-6 py-16 space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E5DDD8] pb-6">
                <div>
                  <h2 className="text-3xl font-bold luxury-title text-[#181214]">
                    Catálogo de Unidades
                  </h2>
                  <p className="text-sm text-neutral-500 mt-1">
                    Verifica disponibilidad real día por día o filtra por tu rango de viaje.
                  </p>
                </div>

                {/* Date, Passenger & Category Filter Bar */}
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                      Retiro
                    </label>
                    <input
                      type="date"
                      min={todayYmd}
                      value={filterStart}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFilterStart(val);
                        if (filterEnd && val > filterEnd) setFilterEnd(val);
                      }}
                      className="px-3 py-2 rounded-xl border border-[#DFD6D0] bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                      Devolución
                    </label>
                    <input
                      type="date"
                      min={filterStart || todayYmd}
                      value={filterEnd}
                      onChange={(e) => setFilterEnd(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#DFD6D0] bg-white text-xs font-mono"
                    />
                  </div>
                  {(filterStart || filterEnd) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterStart('');
                        setFilterEnd('');
                      }}
                      className="px-3 py-2 rounded-xl border border-[#DFD6D0] text-xs font-semibold text-neutral-600 hover:bg-[#F6F3EE]"
                    >
                      Limpiar fechas
                    </button>
                  )}

                  {/* Quick Passenger Filter (5 plazas / 7 plazas) */}
                  <div
                    className="flex items-center gap-1 p-1 bg-[#F6F3EE] rounded-xl border border-[#E5DDD8]"
                    role="group"
                    aria-label="Filtrar por pasajeros"
                  >
                    <span className="pl-2 pr-1 text-[11px] text-neutral-500 flex items-center gap-1">
                      <Users size={13} className="text-[#600010]" />
                    </span>
                    {[
                      { id: 'TODOS', label: 'Todas' },
                      { id: '5', label: '5 plazas' },
                      { id: '7', label: '7 plazas' },
                    ].map((pax) => (
                      <button
                        key={pax.id}
                        type="button"
                        onClick={() => setPassengerFilter(pax.id as 'TODOS' | '5' | '7')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
                          passengerFilter === pax.id
                            ? 'bg-[#D4AF37] text-[#181214] shadow-sm'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        {pax.label}
                      </button>
                    ))}
                  </div>

                  {/* Category Filter */}
                  <div className="flex items-center gap-1 p-1 bg-[#F6F3EE] rounded-xl border border-[#E5DDD8]">
                    {[
                      { id: 'TODOS', label: 'Todas' },
                      { id: 'SUV_VAN', label: 'SUV y Van' },
                      { id: 'COMPACT', label: 'Compactos' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id as 'TODOS' | 'SUV_VAN' | 'COMPACT')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          categoryFilter === cat.id
                            ? 'bg-[#600010] text-white'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Dealership 3D / List Switcher */}
                  <div className="flex items-center gap-1 p-1 bg-[#181214] rounded-xl border border-[#2d2124]">
                    <button
                      type="button"
                      onClick={() => setCatalogView('LIST')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        catalogView === 'LIST'
                          ? 'bg-white text-[#181214]'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <LayoutGrid size={13} /> Catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatalogView('3D')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        catalogView === '3D'
                          ? 'bg-[#D4AF37] text-[#181214]'
                          : 'text-[#D4AF37] hover:bg-white/10'
                      }`}
                    >
                      <Box size={13} /> Showroom 3D 360°
                    </button>
                  </div>
                </div>
              </div>

              {loadingCatalog ? (
                <div className="py-16 text-center text-sm text-neutral-500">
                  Cargando disponibilidad actualizada de la flota...
                </div>
              ) : catalogError ? (
                <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center justify-between">
                  <span>{catalogError}</span>
                  <button
                    type="button"
                    onClick={loadCatalog}
                    className="px-4 py-2 rounded-lg bg-[#600010] text-white text-xs font-semibold"
                  >
                    Reintentar
                  </button>
                </div>
              ) : filteredFleet.length === 0 ? (
                <div className="p-10 rounded-2xl bg-[#FAF8F6] border border-[#E5DDD8] text-center space-y-3">
                  <p className="text-base font-semibold text-[#181214]">
                    No hay unidades que coincidan con el filtro actual.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('TODOS');
                      setPassengerFilter('TODOS');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#600010] text-white text-xs font-semibold hover:bg-[#42000B]"
                  >
                    Mostrar toda la flota
                  </button>
                </div>
              ) : catalogView === '3D' ? (
                <div className="space-y-4 animate-fadeIn">
                  <Showroom3DModal
                    embedded
                    vehicles={filteredFleet}
                    initialVehicleId={filteredFleet[0]?.id}
                    initialMode="exterior"
                    rates={rates}
                    onSelectVehicleForBooking={(selectedVehicle) =>
                      setBookingContext({
                        vehicle: selectedVehicle,
                        start: filterStart || undefined,
                        end: filterEnd || undefined,
                      })
                    }
                  />
                </div>
              ) : (
                <div className="space-y-10">
                  {filteredFleet.map((vehicle) => {
                    const vehicleRanges = (catalog?.occupiedRanges || []).filter(
                      (r) => r.vehicleId === vehicle.id || r.auto === vehicle.nombre
                    );
                    const hasFilterConflict =
                      filterStart && filterEnd
                        ? Boolean(findRangeConflict(filterStart, filterEnd, vehicleRanges))
                        : false;

                    return (
                      <VehicleCard
                        key={vehicle.id}
                        vehicle={vehicle}
                        rates={rates}
                        occupiedRanges={vehicleRanges}
                        filterStart={filterStart}
                        filterEnd={filterEnd}
                        onOpen3D={(selectedVehicle, mode) =>
                          setShowroomModal({ vehicleId: selectedVehicle.id, mode })
                        }
                        onSelect={(selectedVehicle, start, end) =>
                          setBookingContext({
                            vehicle: selectedVehicle,
                            start: hasFilterConflict ? '' : start,
                            end: hasFilterConflict ? '' : end,
                          })
                        }
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== POLICIES & RENTAL BREAKDOWN ==================== */}
        {activeTab === Tab.POLICIES && (
          <section className="max-w-6xl mx-auto px-6 py-14 space-y-10 animate-fadeIn">
            <div className="max-w-2xl">
              <h2 className="text-4xl font-bold luxury-title text-[#181214]">
                Condiciones Financieras y Técnicas del Alquiler
              </h2>
              <p className="text-base text-neutral-600 mt-3 leading-relaxed">
                Transparencia total antes de firmar. Conoce qué incluye cada tarifa diaria, cómo funciona
                la garantía y los cuidados mecánicos de la unidad.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: FileText,
                  title: 'Seña y Liquidación',
                  body: 'La reserva se bloquea con una seña equivalente a 1 día de alquiler. El saldo se abona al retiro vía PIX, Efectivo, Transferencia SIPAP o Tarjeta.',
                },
                {
                  icon: ShieldCheck,
                  title: `Garantía / Caución (Gs. ${DEFAULT_DEPOSIT_GS.toLocaleString('es-PY')})`,
                  body: 'Depósito reembolsable íntegramente al momento de la devolución tras validar el estado estético, mecánico y kilometraje. Clientes Fijos verificados pueden quedar exonerados.',
                },
                {
                  icon: Gauge,
                  title: `Kilometraje (${EXCESS_KM_LIMIT_PER_DAY} km/día)`,
                  body: `Cada jornada incluye ${EXCESS_KM_LIMIT_PER_DAY} km libres acumulables en el contrato. El excedente se liquida a R$ ${EXCESS_KM_FEE_BRL.toFixed(
                    2
                  )} por km adicional.`,
                },
                {
                  icon: Fuel,
                  title: `Combustible y Lavado (R$ ${FEE_WASHING_BRL})`,
                  body: 'La unidad se entrega limpia y con nivel verificado en acta. Debe retornar en condiciones equivalentes; de lo contrario se aplica R$ 100 de lavado y reposición.',
                },
                {
                  icon: Award,
                  title: 'Beneficios Clientes Fijos',
                  body: 'Clientes Frecuentes, Corporativos y VIP registrados acceden automáticamente a descuentos de hasta 15%, prioridad de agenda y exoneración de caución.',
                },
                {
                  icon: Car,
                  title: 'Respaldo Mecánico y MERCOSUR',
                  body: 'Cada vehículo cuenta con seguimiento de odómetro, service preventivo programado, rastreo satelital 24/7 y autorización de circulación en Paraguay y MERCOSUR.',
                },
              ].map((card, i) => (
                <div key={i} className="bg-white border border-[#E5DDD8] rounded-2xl p-6 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F6F3EE] text-[#600010] flex items-center justify-center">
                    <card.icon size={20} />
                  </div>
                  <h3 className="text-lg font-bold luxury-title text-[#181214]">{card.title}</h3>
                  <p className="text-sm text-neutral-600 leading-relaxed">{card.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==================== LOCATION ==================== */}
        {activeTab === Tab.LOCATION && (
          <section className="max-w-7xl mx-auto px-6 py-16 animate-fadeIn">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="space-y-8">
                <div>
                  <h2 className="text-4xl font-bold luxury-title text-[#181214]">
                    Sede Central Ciudad del Este
                  </h2>
                  <p className="text-base text-neutral-600 mt-3 leading-relaxed">
                    Ubicados estratégicamente en la Triple Frontera para entregas ágiles a viajeros
                    corporativos y particulares.
                  </p>
                </div>

                <div className="space-y-4">
                  {[
                    {
                      icon: MapPin,
                      label: 'Dirección Operativa',
                      val: 'Av. Aviadores del Chaco c/ Av. Monseñor Rodríguez, Ciudad del Este',
                    },
                    {
                      icon: PhoneCall,
                      label: 'Línea Directa & WhatsApp',
                      val: `+${CORPORATE_WA}`,
                    },
                    {
                      icon: Clock,
                      label: 'Horario de Atención y Entregas',
                      val: 'Lunes a Viernes 08:00–17:00 · Sábados y Domingos 08:00–12:00',
                    },
                  ].map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-4 p-5 bg-white rounded-2xl border border-[#E5DDD8]"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#F6F3EE] text-[#600010] flex items-center justify-center shrink-0">
                        <item.icon size={20} />
                      </div>
                      <div>
                        <p className="text-xs text-neutral-500">{item.label}</p>
                        <p className="text-sm font-semibold text-neutral-900 mt-0.5">{item.val}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <a
                  href={`https://wa.me/${CORPORATE_WA}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#600010] text-white text-sm font-semibold hover:bg-[#42000B] transition-colors"
                >
                  <MessageCircle size={16} /> Coordinar retiro por WhatsApp
                </a>
              </div>

              <div className="bg-[#F6F3EE] border border-[#E5DDD8] rounded-2xl p-10 flex flex-col items-center justify-center text-center space-y-6">
                <SmartVehicleImage
                  src="https://i.ibb.co/PzsvxYrM/JM-Asociados-Logotipo-02.png"
                  alt="JM Asociados"
                  fallbackSrc={getLocalLogoFallback()}
                  className="w-48 h-48 object-contain rounded-2xl"
                />
                <div className="space-y-1">
                  <p className="text-lg font-bold luxury-title text-[#181214]">
                    J&M Asociados · División Movilidad
                  </p>
                  <p className="text-xs text-neutral-500">
                    Alto Paraná · Paraguay · Autorización de circulación MERCOSUR
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ==================== ADMIN CONSOLE ==================== */}
        {activeTab === Tab.ADMIN && (
          <div>
            {adminData ? (
              <AdminDashboard
                data={adminData}
                rates={rates}
                onRefresh={loadAdminOverview}
                onLogout={handleLogout}
              />
            ) : (
              <div className="max-w-md mx-auto px-6 py-20 animate-fadeIn">
                <form
                  onSubmit={handleAdminSubmit}
                  className="bg-white border border-[#E5DDD8] rounded-2xl p-8 space-y-5 shadow-sm"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#F6F3EE] text-[#600010] flex items-center justify-center">
                    {authMode === 'unclaimed' ? <KeyRound size={22} /> : <Fingerprint size={22} />}
                  </div>

                  <div>
                    <h2 className="text-2xl font-bold luxury-title text-[#181214]">
                      {authMode === 'unclaimed'
                        ? 'Activar PIN de Administrador'
                        : 'Acceso al Panel Ejecutivo'}
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                      {authMode === 'unclaimed'
                        ? 'Primer acceso detectado: registra el PIN maestro (4 o más caracteres) para proteger finanzas, clientes fijos y mantenimiento.'
                        : 'Ingresa el PIN ejecutivo para acceder a contratos, mantenimiento preventivo, clientes fijos y finanzas.'}
                    </p>
                  </div>

                  {apiService.isStaticMode() && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                      Estás navegando una compilación estática sin servidor conectado. Para operar el
                      Panel Ejecutivo y reservas en Supabase, configura la variable{' '}
                      <code className="font-mono font-semibold">VITE_API_BASE_URL</code> en GitHub
                      Actions o abre el enlace publicado del servidor.
                    </div>
                  )}

                  {authError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                      {authError}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-1">
                        {authMode === 'unclaimed' ? 'Nuevo PIN de acceso' : 'PIN de administrador'}
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        autoComplete="current-password"
                        required
                        value={adminPassInput}
                        onChange={(e) => setAdminPassInput(e.target.value)}
                        placeholder="••••"
                        className="w-full px-4 py-3 rounded-xl border border-[#DFD6D0] text-sm font-mono tracking-[0.25em] focus:outline-none focus:border-[#600010]"
                      />
                    </div>

                    {authMode === 'unclaimed' && (
                      <div>
                        <label className="block text-xs font-medium text-neutral-700 mb-1">
                          Confirmar PIN
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          autoComplete="new-password"
                          required
                          value={adminPassConfirm}
                          onChange={(e) => setAdminPassConfirm(e.target.value)}
                          placeholder="••••"
                          className="w-full px-4 py-3 rounded-xl border border-[#DFD6D0] text-sm font-mono tracking-[0.25em] focus:outline-none focus:border-[#600010]"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-3 rounded-xl bg-[#600010] text-white text-sm font-semibold hover:bg-[#42000B] transition-colors disabled:opacity-60"
                  >
                    {authLoading
                      ? 'Verificando...'
                      : authMode === 'unclaimed'
                      ? 'Guardar PIN y Entrar'
                      : 'Ingresar al Panel'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </main>

      {/* QUIET FOOTER */}
      <footer className="border-t border-[#E5DDD8] bg-[#F6F3EE] mt-16">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-600">
          <div className="flex items-center gap-3">
            <span className="font-bold luxury-title text-sm text-[#600010]">JM Alquiler</span>
            <span aria-hidden="true">·</span>
            <span>Ciudad del Este, Alto Paraná</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigateTo(Tab.POLICIES)}
              className="hover:text-[#600010] transition-colors"
            >
              Condiciones y Tarifas
            </button>
            <a
              href={`https://wa.me/${CORPORATE_WA}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#600010] transition-colors"
            >
              WhatsApp +{CORPORATE_WA}
            </a>
          </div>
        </div>
      </footer>

      {/* 3D & 360° DEALERSHIP MODAL */}
      {showroomModal && catalog && (
        <Showroom3DModal
          vehicles={catalog.fleet}
          initialVehicleId={showroomModal.vehicleId}
          initialMode={showroomModal.mode}
          rates={rates}
          onClose={() => setShowroomModal(null)}
          onSelectVehicleForBooking={(selectedVehicle) => {
            setShowroomModal(null);
            setBookingContext({
              vehicle: selectedVehicle,
              start: filterStart || undefined,
              end: filterEnd || undefined,
            });
          }}
        />
      )}

      {/* BOOKING MODAL */}
      {bookingContext && catalog && (
        <BookingModal
          vehicle={bookingContext.vehicle}
          rates={rates}
          occupiedRanges={catalog.occupiedRanges.filter(
            (r) =>
              r.vehicleId === bookingContext.vehicle.id || r.auto === bookingContext.vehicle.nombre
          )}
          initialStart={bookingContext.start}
          initialEnd={bookingContext.end}
          onClose={() => setBookingContext(null)}
          onSuccess={() => {
            loadCatalog();
            if (adminData) loadAdminOverview();
          }}
        />
      )}

      {/* OFFLINE CONNECTIVITY INDICATOR */}
      <OfflineIndicator />
    </div>
  );
};

export default App;
