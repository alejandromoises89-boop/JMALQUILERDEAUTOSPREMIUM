import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Car,
  ChevronRight,
  Clock,
  FileText,
  Fingerprint,
  Fuel,
  Gauge,
  KeyRound,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  PhoneCall,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
import { BookingModal } from './components/BookingModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Showroom3DModal } from './components/Showroom3DModal';
import { SmartVehicleImage } from './components/SmartVehicleImage';
import { VehicleCard } from './components/VehicleCard';
import {
  CORPORATE_WA,
  DEFAULT_DEPOSIT_GS,
  EXCESS_KM_FEE_BRL,
  EXCESS_KM_LIMIT_PER_DAY,
  FEE_WASHING_BRL,
} from './constants';
import { useTheme } from './hooks/useTheme';
import { apiService } from './services/apiService';
import { currencyService } from './services/currencyService';
import { AppData, ExchangeRates, PublicCatalogData, Tab, Vehicle } from './types';
import { findRangeConflict, getTodayYmd } from './utils/dateUtils';
import {
  getLocalLogoFallback,
  getVehicleExteriorPhoto,
  isAngleVerifiedReal,
  VehiclePhotoAngle,
} from './utils/vehicleImages';

const App: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();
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
  const [cabinModalState, setCabinModalState] = useState<{
    vehicleId: string;
    angle: VehiclePhotoAngle;
  } | null>(null);

  // Booking modal state
  const [bookingContext, setBookingContext] = useState<{
    vehicle: Vehicle;
    start?: string;
    end?: string;
  } | null>(null);

  // Admin authentication & data state (managed directly via Supabase Auth)
  const [authMode, setAuthMode] = useState<'claimed' | 'unclaimed' | 'unconfigured' | null>(null);
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminPassConfirm, setAdminPassConfirm] = useState('');
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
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
    const active = await apiService.hasActiveSession();
    if (!active) return;
    try {
      const overview = await apiService.getAdminOverview();
      setAdminData(overview);
      await loadCatalog();
    } catch (err: any) {
      setAuthError(err.message || 'Sesión expirada. Ingresa nuevamente.');
      await apiService.logoutAdmin();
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
    if (activeTab !== Tab.ADMIN || authMode !== null) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiService.getAuthStatus();
        if (cancelled) return;
        setAuthMode(res.mode);
        setIsRegisterMode(res.mode === 'unclaimed');
        if (res.configured && (await apiService.hasActiveSession()) && !cancelled) {
          await loadAdminOverview();
        }
      } catch {
        if (!cancelled) {
          setAuthMode('unconfigured');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, authMode, loadAdminOverview]);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthInfo('');
    const email = adminEmailInput.trim();
    if (!email || !email.includes('@')) {
      setAuthError('Ingresa un correo electrónico válido.');
      return;
    }
    setAuthLoading(true);
    try {
      const creatingAdmin = authMode === 'unclaimed' && isRegisterMode;
      if (creatingAdmin) {
        if (adminPassInput.length < 6) {
          throw new Error('La contraseña inicial debe tener al menos 6 caracteres.');
        }
        if (adminPassInput !== adminPassConfirm) {
          throw new Error('Las contraseñas ingresadas no coinciden.');
        }
        const result = await apiService.claimAdminAccount(email, adminPassInput);
        setAdminPassInput('');
        setAdminPassConfirm('');
        if (result.needsEmailConfirmation) {
          setAuthInfo(
            'Cuenta creada en Supabase. Confirma tu correo desde tu bandeja de entrada y luego inicia sesión aquí para activar tu acceso administrador.'
          );
          setIsRegisterMode(false);
          return;
        }
        setAuthMode('claimed');
        setIsRegisterMode(false);
      } else {
        await apiService.loginAdmin(email, adminPassInput);
        setAdminPassInput('');
        setAdminPassConfirm('');
        setAuthMode('claimed');
      }
      await loadAdminOverview();
    } catch (err: any) {
      setAuthError(err.message || 'No se pudo iniciar sesión.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await apiService.logoutAdmin();
    setAdminData(null);
    setAuthError('');
    setAuthInfo('');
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
    <div className="min-h-screen flex flex-col bg-[#FDFCFB] dark:bg-[#0C090A] text-[#181214] dark:text-[#F7F2EB] transition-colors duration-300">
      {/* TOP BAR CONTRACT: 3 Zones (Wordmark — 4 Links — Actions) */}
      <header className="sticky top-0 z-50 glass-header text-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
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

          {/* Zone 3: Theme Switch + Install App + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Cambiar a tema claro clásico' : 'Cambiar a tema oscuro dorado'}
              title={isDark ? 'Cambiar a Claro Clásico' : 'Cambiar a Oscuro Dorado'}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-white/20 dark:border-[#D4AF37]/45 text-white/90 dark:text-[#F3D87B] hover:bg-white/10 dark:hover:bg-[#D4AF37]/15 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {isDark ? <Sun size={14} className="text-[#D4AF37]" /> : <Moon size={14} />}
              <span className="hidden lg:inline">{isDark ? 'Claro' : 'Oscuro'}</span>
            </button>

            <PWAInstallButton variant="header" />

            {activeTab === Tab.ADMIN ? (
              <button
                type="button"
                onClick={() => navigateTo(Tab.RESERVATIONS)}
                className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[#D4AF37] text-[#140F10] text-xs font-bold hover:bg-[#e2c258] transition-colors whitespace-nowrap shrink-0"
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
                className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[#D4AF37] text-[#140F10] text-xs font-bold hover:bg-[#e2c258] transition-colors whitespace-nowrap shrink-0"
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
          <div className="md:hidden border-t border-white/15 dark:border-[#D4AF37]/20 bg-[#42000B] dark:bg-[#140E10] px-6 py-4 flex flex-col gap-3 text-sm">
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
            <div className="pt-2 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border border-white/20 dark:border-[#D4AF37]/40 text-white dark:text-[#F3D87B] text-xs font-semibold hover:bg-white/10"
              >
                <span>Tema: {isDark ? 'Oscuro Dorado' : 'Claro Clásico'}</span>
                {isDark ? <Sun size={14} className="text-[#D4AF37]" /> : <Moon size={14} />}
              </button>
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
            <section className="bg-gradient-to-br from-[#600010] to-[#42000B] dark:from-[#1B1014] dark:via-[#120C0E] dark:to-[#0C090A] text-white dark:border-b dark:border-[#D4AF37]/20 relative overflow-hidden">
              <div
                aria-hidden="true"
                className="hidden dark:block absolute inset-0 bg-[radial-gradient(ellipse_at_72%_48%,rgba(212,175,55,0.14),transparent_60%)] pointer-events-none"
              />
              <div className="relative max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <p className="text-xs font-semibold tracking-wider uppercase text-[#D4AF37]">
                    Ciudad del Este · Triple Frontera MERCOSUR
                  </p>
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold luxury-title leading-[1.08] text-white dark:text-[#FAF5ED]">
                    Movilidad ejecutiva sin contratiempos.
                  </h1>
                  <p className="text-base sm:text-lg text-white/80 dark:text-[#CEC3BF] max-w-xl leading-relaxed">
                    Flota propia con inspección mecánica al día, bloqueo instantáneo de fechas sin
                    cruces y tarifas preferenciales para clientes fijos.
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="px-6 py-3.5 rounded-xl bg-[#D4AF37] text-[#140F10] font-bold text-sm hover:bg-[#e2c258] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      Explorar flota disponible <ChevronRight size={16} />
                    </button>
                    <a
                      href={`https://wa.me/${CORPORATE_WA}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-3.5 rounded-xl border border-white/25 dark:border-[#D4AF37]/40 text-white dark:text-[#F5EFE6] text-sm font-semibold hover:bg-white/10 dark:hover:bg-[#D4AF37]/10 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <MessageCircle size={16} /> Atención directa
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-6 flex items-center justify-center">
                  {(() => {
                    const heroVehicle = catalog?.fleet[0];
                    const heroSrc = heroVehicle
                      ? getVehicleExteriorPhoto(heroVehicle)
                      : `${import.meta.env.BASE_URL || './'}vehicles/tucson-ext.jpg`;
                    const heroVerified = heroVehicle
                      ? isAngleVerifiedReal(heroVehicle, 'exterior')
                      : false;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (heroVehicle) {
                            setCabinModalState({ vehicleId: heroVehicle.id, angle: 'exterior' });
                          }
                        }}
                        aria-label={`Ver galería de ${heroVehicle?.nombre || 'Hyundai Tucson 2012'}`}
                        className="group relative w-full max-w-2xl aspect-[16/10] rounded-2xl overflow-hidden border border-white/20 dark:border-[#D4AF37]/35 bg-[#1B1316] shadow-[0_28px_60px_rgba(0,0,0,0.48)] text-left cursor-zoom-in"
                      >
                        <SmartVehicleImage
                          src={heroSrc}
                          alt={
                            heroVehicle
                              ? `${heroVehicle.nombre} ${heroVehicle.color}`
                              : 'Hyundai Tucson 2012 Blanco Marfil'
                          }
                          vehicleId={heroVehicle?.id || '1'}
                          vehicleName={heroVehicle?.nombre || 'Hyundai Tucson 2012'}
                          vehicleColor={heroVehicle?.color || 'Blanco Marfil'}
                          className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-5 pt-10 pb-3.5 flex flex-wrap items-end justify-between gap-2 text-xs">
                          <span className="font-semibold text-white">
                            {heroVehicle?.nombre || 'Hyundai Tucson 2012'} ·{' '}
                            <span className="text-white/80 font-normal">
                              {heroVehicle?.color || 'Blanco Marfil'}
                            </span>
                          </span>
                          <span className="text-[11px] text-[#F0D372]/95">
                            {heroVerified ? 'Foto real verificada' : 'Imagen referencial del modelo'}
                          </span>
                        </div>
                      </button>
                    );
                  })()}
                </div>
              </div>
            </section>

            {/* 4-Column Operational Summary Strip */}
            <section className="bg-[#F6F3EE] dark:bg-[#140F11] border-y border-[#E5DDD8] dark:border-[#2A2024]">
              <div className="max-w-7xl mx-auto px-6 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
                <div>
                  <p className="text-neutral-500 dark:text-[#9A8E91] mb-0.5">
                    Tipo de cambio referencial
                  </p>
                  <p className="font-mono font-bold text-sm text-[#181214] dark:text-[#F3D87B] tabular-nums">
                    1 BRL = Gs. {rates.PYG.toLocaleString('es-PY')} · USD {rates.USD.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500 dark:text-[#9A8E91] mb-0.5">
                    Disponibilidad de flota
                  </p>
                  <p className="font-semibold text-sm text-[#181214] dark:text-[#F5EFE6] tabular-nums">
                    {operationalCount} de {catalog?.fleet.length || 4} disponibles hoy
                    {rentedCount > 0 ? ` · ${rentedCount} alquilada(s)` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500 dark:text-[#9A8E91] mb-0.5">
                    Cobertura y respaldo
                  </p>
                  <p className="font-semibold text-sm text-[#181214] dark:text-[#F5EFE6]">
                    Paraguay y MERCOSUR · Seguro + GPS
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500 dark:text-[#9A8E91] mb-0.5">Horario de entregas</p>
                  <p className="font-semibold text-sm text-[#181214] dark:text-[#F5EFE6]">
                    Lun–Vie 08:00–17:00 · Sáb–Dom 08:00–12:00
                  </p>
                </div>
              </div>
            </section>

            {/* Catalog & Conflict-Free Date Search */}
            <section id="catalog" className="max-w-7xl mx-auto px-6 py-16 space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E5DDD8] dark:border-[#2A2024] pb-6">
                <div>
                  <h2 className="text-3xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                    Catálogo de Unidades
                  </h2>
                  <p className="text-sm text-neutral-500 dark:text-[#A99EA1] mt-1">
                    Verifica disponibilidad real día por día, inspecciona exterior, cabina y maletero
                    o filtra por tus fechas de viaje.
                  </p>
                </div>

                {/* Date, Passenger & Category Filter Bar */}
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-500 dark:text-[#9A8E91] mb-1">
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
                      className="px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] text-[#181214] dark:text-[#F5EFE6] text-xs font-mono dark:[color-scheme:dark] focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-500 dark:text-[#9A8E91] mb-1">
                      Devolución
                    </label>
                    <input
                      type="date"
                      min={filterStart || todayYmd}
                      value={filterEnd}
                      onChange={(e) => setFilterEnd(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] text-[#181214] dark:text-[#F5EFE6] text-xs font-mono dark:[color-scheme:dark] focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                    />
                  </div>
                  {(filterStart || filterEnd) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterStart('');
                        setFilterEnd('');
                      }}
                      className="px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs font-semibold text-neutral-600 dark:text-[#D4C9C5] hover:bg-[#F6F3EE] dark:hover:bg-[#1F171A] whitespace-nowrap"
                    >
                      Limpiar fechas
                    </button>
                  )}

                  {/* Quick Passenger Filter (5 plazas / 7 plazas) */}
                  <div
                    className="flex items-center gap-1 p-1 bg-[#F6F3EE] dark:bg-[#151012] rounded-xl border border-[#E5DDD8] dark:border-[#2D2326]"
                    role="group"
                    aria-label="Filtrar por pasajeros"
                  >
                    <span className="pl-2 pr-1 text-[11px] text-neutral-500 dark:text-[#9A8E91] flex items-center gap-1">
                      <Users size={13} className="text-[#600010] dark:text-[#D4AF37]" />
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
                            ? 'bg-[#D4AF37] text-[#140F10] shadow-sm'
                            : 'text-neutral-600 dark:text-[#BDB2B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                        }`}
                      >
                        {pax.label}
                      </button>
                    ))}
                  </div>

                  {/* Category Filter */}
                  <div className="flex items-center gap-1 p-1 bg-[#F6F3EE] dark:bg-[#151012] rounded-xl border border-[#E5DDD8] dark:border-[#2D2326]">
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
                            ? 'bg-[#600010] text-white dark:bg-[#D4AF37] dark:text-[#140F10]'
                            : 'text-neutral-600 dark:text-[#BDB2B5] hover:text-neutral-900 dark:hover:text-[#F7F2EB]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {loadingCatalog ? (
                <div className="py-16 text-center text-sm text-neutral-500 dark:text-[#A99EA1]">
                  Cargando disponibilidad actualizada de la flota...
                </div>
              ) : catalogError ? (
                <div className="p-6 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-800 dark:text-red-300 flex items-center justify-between gap-4">
                  <span>{catalogError}</span>
                  <button
                    type="button"
                    onClick={loadCatalog}
                    className="px-4 py-2 rounded-lg bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold whitespace-nowrap"
                  >
                    Reintentar
                  </button>
                </div>
              ) : filteredFleet.length === 0 ? (
                <div className="p-10 rounded-2xl bg-[#FAF8F6] dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] text-center space-y-3">
                  <p className="text-base font-semibold text-[#181214] dark:text-[#F7F2EB]">
                    No hay unidades que coincidan con el filtro actual.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('TODOS');
                      setPassengerFilter('TODOS');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#e2c258]"
                  >
                    Mostrar toda la flota
                  </button>
                </div>
              ) : (
                <div className="space-y-10">
                  {filteredFleet.map((vehicle) => {
                    const vehicleRanges = (catalog?.occupiedRanges || []).filter((r) =>
                      r.vehicleId ? r.vehicleId === vehicle.id : r.auto === vehicle.nombre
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
                        onOpenCabin={(selectedVehicle, angle = 'front') =>
                          setCabinModalState({ vehicleId: selectedVehicle.id, angle })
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
              <h2 className="text-4xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                Condiciones Financieras y Técnicas del Alquiler
              </h2>
              <p className="text-base text-neutral-600 dark:text-[#C7BCB8] mt-3 leading-relaxed">
                Transparencia total antes de firmar. Conoce qué incluye cada tarifa diaria, cómo
                funciona la garantía y los cuidados mecánicos de la unidad.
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
                <div
                  key={i}
                  className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#F6F3EE] dark:bg-[#22191C] text-[#600010] dark:text-[#D4AF37] flex items-center justify-center">
                    <card.icon size={20} />
                  </div>
                  <h3 className="text-lg font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                    {card.title}
                  </h3>
                  <p className="text-sm text-neutral-600 dark:text-[#BFB4B0] leading-relaxed">
                    {card.body}
                  </p>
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
                  <h2 className="text-4xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                    Sede Central Ciudad del Este
                  </h2>
                  <p className="text-base text-neutral-600 dark:text-[#C7BCB8] mt-3 leading-relaxed">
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
                      className="flex items-start gap-4 p-5 bg-white dark:bg-[#151012] rounded-2xl border border-[#E5DDD8] dark:border-[#2D2326]"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#F6F3EE] dark:bg-[#22191C] text-[#600010] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
                        <item.icon size={20} />
                      </div>
                      <div>
                        <p className="text-xs text-neutral-500 dark:text-[#9A8E91]">{item.label}</p>
                        <p className="text-sm font-semibold text-neutral-900 dark:text-[#F5EFE6] mt-0.5">
                          {item.val}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <a
                  href={`https://wa.me/${CORPORATE_WA}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-sm font-semibold hover:bg-[#42000B] dark:hover:bg-[#e2c258] transition-colors"
                >
                  <MessageCircle size={16} /> Coordinar retiro por WhatsApp
                </a>
              </div>

              <div className="bg-[#F6F3EE] dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-10 flex flex-col items-center justify-center text-center space-y-6">
                <SmartVehicleImage
                  src="https://i.ibb.co/PzsvxYrM/JM-Asociados-Logotipo-02.png"
                  alt="JM Asociados"
                  fallbackSrc={getLocalLogoFallback()}
                  className="w-48 h-48 object-contain rounded-2xl"
                />
                <div className="space-y-1">
                  <p className="text-lg font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                    J&M Asociados · División Movilidad
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-[#9A8E91]">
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
              <Suspense
                fallback={
                  <div className="max-w-7xl mx-auto px-6 py-24 flex flex-col items-center justify-center gap-3 text-xs text-neutral-500 dark:text-[#A99EA1]">
                    <div className="w-8 h-8 rounded-full border-2 border-[#E5DDD8] dark:border-[#2D2326] border-t-[#600010] dark:border-t-[#D4AF37] animate-spin" />
                    <span>Cargando Panel Ejecutivo...</span>
                  </div>
                }
              >
                <AdminDashboard
                  data={adminData}
                  rates={rates}
                  isDark={isDark}
                  onRefresh={loadAdminOverview}
                  onLogout={handleLogout}
                />
              </Suspense>
            ) : (
              (() => {
                const creatingAdmin = authMode === 'unclaimed' && isRegisterMode;
                const configProblem = apiService.getConfigProblem();
                const isUnconfigured =
                  authMode === 'unconfigured' ||
                  Boolean(configProblem) ||
                  (authMode !== null && !apiService.isConfigured());
                return (
                  <div className="max-w-md mx-auto px-6 py-20 animate-fadeIn">
                    <form
                      onSubmit={handleAdminSubmit}
                      className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-8 space-y-5 shadow-sm"
                    >
                      <div className="w-12 h-12 rounded-xl bg-[#F6F3EE] dark:bg-[#22191C] text-[#600010] dark:text-[#D4AF37] flex items-center justify-center">
                        {creatingAdmin ? <KeyRound size={22} /> : <Fingerprint size={22} />}
                      </div>

                      <div>
                        <h2 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
                          {creatingAdmin
                            ? 'Crear Cuenta de Administrador'
                            : 'Acceso al Panel Ejecutivo'}
                        </h2>
                        <p className="text-xs text-neutral-500 dark:text-[#A99EA1] mt-1 leading-relaxed">
                          {creatingAdmin
                            ? 'Primer acceso en Supabase: registra tu correo y contraseña (mínimo 6 caracteres). Esta cuenta quedará bloqueada como administradora exclusiva.'
                            : 'Inicia sesión con tu correo y contraseña de Supabase para gestionar flota, reservas, clientes fijos, mantenimiento y finanzas.'}
                        </p>
                      </div>

                      {isUnconfigured && (
                        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-[#231B10] border border-amber-200 dark:border-[#D4AF37]/40 text-xs text-amber-900 dark:text-[#F3DF9E] leading-relaxed">
                          {configProblem ? (
                            configProblem
                          ) : (
                            <>
                              Falta conectar tu base de datos de Supabase. En tu repositorio de
                              GitHub ve a{' '}
                              <span className="font-semibold">
                                Configuración → Secretos y variables → Acciones → Variables
                              </span>{' '}
                              y agrega{' '}
                              <code className="font-mono font-semibold">VITE_SUPABASE_URL</code> y{' '}
                              <code className="font-mono font-semibold">
                                VITE_SUPABASE_ANON_KEY
                              </code>{' '}
                              (clave pública anon), luego ejecuta{' '}
                              <code className="font-mono font-semibold">supabase/schema.sql</code>{' '}
                              en el SQL Editor de Supabase.
                            </>
                          )}
                        </div>
                      )}

                      {authInfo && (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                          {authInfo}
                        </div>
                      )}

                      {authError && (
                        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-800 dark:text-red-300 leading-relaxed">
                          {authError}
                        </div>
                      )}

                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-[#D9CFD2] mb-1">
                            Correo de administrador
                          </label>
                          <input
                            type="email"
                            autoComplete="email"
                            required
                            value={adminEmailInput}
                            onChange={(e) => setAdminEmailInput(e.target.value)}
                            placeholder="admin@jmalquiler.com"
                            className="w-full px-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-[#D9CFD2] mb-1">
                            {creatingAdmin ? 'Nueva contraseña' : 'Contraseña'}
                          </label>
                          <input
                            type="password"
                            autoComplete={creatingAdmin ? 'new-password' : 'current-password'}
                            minLength={creatingAdmin ? 6 : undefined}
                            required
                            value={adminPassInput}
                            onChange={(e) => setAdminPassInput(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                          />
                        </div>

                        {creatingAdmin && (
                          <div>
                            <label className="block text-xs font-medium text-neutral-700 dark:text-[#D9CFD2] mb-1">
                              Confirmar contraseña
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              minLength={6}
                              required
                              value={adminPassConfirm}
                              onChange={(e) => setAdminPassConfirm(e.target.value)}
                              placeholder="••••••••"
                              className="w-full px-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                            />
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={authLoading || isUnconfigured || authMode === null}
                        className="w-full py-3 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-sm font-semibold hover:bg-[#42000B] dark:hover:bg-[#e2c258] transition-colors disabled:opacity-60"
                      >
                        {authLoading
                          ? 'Verificando...'
                          : authMode === null
                          ? 'Conectando con Supabase...'
                          : creatingAdmin
                          ? 'Crear Cuenta y Entrar'
                          : 'Ingresar al Panel'}
                      </button>

                      {authMode === 'unclaimed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsRegisterMode((prev) => !prev);
                            setAuthError('');
                            setAuthInfo('');
                          }}
                          className="w-full text-center text-xs text-neutral-500 dark:text-[#A99EA1] hover:text-[#600010] dark:hover:text-[#D4AF37] transition-colors pt-1"
                        >
                          {isRegisterMode
                            ? '¿Ya creaste tu usuario en Supabase? Iniciar sesión'
                            : '¿Primer acceso? Registrar cuenta administradora'}
                        </button>
                      )}
                    </form>
                  </div>
                );
              })()
            )}
          </div>
        )}
      </main>

      {/* QUIET FOOTER */}
      <footer className="border-t border-[#E5DDD8] dark:border-[#2A2024] bg-[#F6F3EE] dark:bg-[#110C0E] mt-16">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-600 dark:text-[#A99EA1]">
          <div className="flex items-center gap-3">
            <span className="font-bold luxury-title text-sm text-[#600010] dark:text-[#D4AF37]">
              JM Alquiler
            </span>
            <span aria-hidden="true">·</span>
            <span>Ciudad del Este, Alto Paraná</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigateTo(Tab.POLICIES)}
              className="hover:text-[#600010] dark:hover:text-[#D4AF37] transition-colors"
            >
              Condiciones y Tarifas
            </button>
            <a
              href={`https://wa.me/${CORPORATE_WA}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#600010] dark:hover:text-[#D4AF37] transition-colors"
            >
              WhatsApp +{CORPORATE_WA}
            </a>
          </div>
        </div>
      </footer>

      {/* MULTI-ANGLE GALLERY MODAL (EXTERIOR + CABINA PARAGUAY LHD) */}
      {cabinModalState && catalog && (
        <Showroom3DModal
          vehicles={catalog.fleet}
          initialVehicleId={cabinModalState.vehicleId}
          initialAngle={cabinModalState.angle}
          rates={rates}
          onClose={() => setCabinModalState(null)}
          onSelectVehicleForBooking={(selectedVehicle) => {
            setCabinModalState(null);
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
          occupiedRanges={catalog.occupiedRanges.filter((r) =>
            r.vehicleId
              ? r.vehicleId === bookingContext.vehicle.id
              : r.auto === bookingContext.vehicle.nombre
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
