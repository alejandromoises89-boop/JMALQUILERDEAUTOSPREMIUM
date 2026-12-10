import React, { useState } from 'react';
import {
  Box,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Fuel,
  Gauge,
  Info,
  KeyRound,
  Move,
  Scale,
  Shield,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { ExchangeRates, PublicBlockedRange, Vehicle } from '../types';
import { findRangeConflict, formatDisplayDate, formatYmd, getTodayYmd, isDateOccupied } from '../utils/dateUtils';
import { ShowroomViewMode } from './Showroom3DModal';
import { SmartVehicleImage } from './SmartVehicleImage';

interface VehicleCardProps {
  vehicle: Vehicle;
  rates: ExchangeRates;
  occupiedRanges: PublicBlockedRange[];
  filterStart?: string;
  filterEnd?: string;
  onSelect: (vehicle: Vehicle, prefillStart?: string, prefillEnd?: string) => void;
  onOpen3D?: (vehicle: Vehicle, mode: ShowroomViewMode) => void;
}

const DAYS_ES = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];
const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const AvailabilityCalendar: React.FC<{ occupiedRanges: PublicBlockedRange[] }> = ({ occupiedRanges }) => {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const todayYmd = getTodayYmd();

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();

  const handlePrev = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNext = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells: React.ReactNode[] = [];
  for (let i = 0; i < firstDay; i++) {
    cells.push(<div key={`empty-${i}`} className="h-8" />);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const cellYmd = formatYmd(new Date(viewYear, viewMonth, d));
    const booked = isDateOccupied(cellYmd, occupiedRanges);
    const isPast = cellYmd < todayYmd;
    const isToday = cellYmd === todayYmd;

    cells.push(
      <div
        key={cellYmd}
        title={booked ? 'Fecha reservada' : isPast ? 'Fecha pasada' : 'Fecha disponible'}
        className={`relative h-8 flex items-center justify-center text-xs font-medium tabular-nums rounded-md ${
          booked
            ? 'bg-red-50 text-red-700/60 line-through decoration-red-600 decoration-2'
            : isPast
            ? 'text-neutral-300'
            : isToday
            ? 'bg-[#600010]/10 text-[#600010] font-bold'
            : 'text-neutral-700'
        }`}
      >
        {d}
      </div>
    );
  }

  return (
    <div className="bg-[#FAF8F6] p-4 rounded-xl border border-[#E8E1DC]">
      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Mes anterior"
          className="p-1.5 rounded-lg hover:bg-white text-neutral-600 transition-colors"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="text-xs font-semibold tracking-wide text-neutral-800">
          {MONTHS_ES[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={handleNext}
          aria-label="Mes siguiente"
          className="p-1.5 rounded-lg hover:bg-white text-neutral-600 transition-colors"
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 mb-1 text-center">
        {DAYS_ES.map((day) => (
          <span key={day} className="text-[11px] font-medium text-neutral-400">
            {day}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">{cells}</div>
      <div className="mt-3 pt-2.5 border-t border-[#E8E1DC] flex items-center justify-between text-[11px] text-neutral-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-white border border-neutral-300" />
          Disponible
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3.5 h-0.5 bg-red-600" />
          Reservado
        </span>
      </div>
    </div>
  );
};

export const VehicleCard: React.FC<VehicleCardProps> = ({
  vehicle,
  rates,
  occupiedRanges,
  filterStart,
  filterEnd,
  onSelect,
  onOpen3D,
}) => {
  const [showSpecs, setShowSpecs] = useState(false);

  const isWorkshop = vehicle.estado === 'En Taller';
  const isRented = vehicle.estado === 'Alquilado';
  const isBookable = !isWorkshop;
  const rangeConflict =
    filterStart && filterEnd ? findRangeConflict(filterStart, filterEnd, occupiedRanges) : undefined;
  const canBookForFilter = isBookable && !rangeConflict;

  return (
    <article className="group vehicle-card-luxury bg-white rounded-2xl border border-[#E5DDD8] overflow-hidden flex flex-col lg:flex-row">
      {/* Left Showroom Panel */}
      <div className="lg:w-7/12 bg-gradient-to-br from-[#F7F4EF] via-[#F4EFE9] to-[#EDE5DD] p-6 lg:p-10 flex flex-col justify-between relative min-h-[300px] overflow-hidden">
        {/* Subtle Gold Spotlight & Luxury Sheen Sweep */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_50%_52%,rgba(212,175,55,0.16),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        />
        <div aria-hidden="true" className="absolute inset-0 vehicle-card-sheen" />

        <div className="relative z-10 flex items-center justify-between gap-4 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              isWorkshop
                ? 'text-red-700'
                : isRented
                ? 'text-amber-700'
                : 'text-emerald-800'
            }`}
          >
            {isWorkshop ? (
              <Wrench size={14} />
            ) : isRented ? (
              <KeyRound size={14} />
            ) : (
              <CheckCircle2 size={14} />
            )}
            {isRented ? 'Alquilado hoy' : vehicle.estado}
          </span>
          <span className="font-mono text-xs text-neutral-600 tracking-wider">
            Placa {vehicle.placa} · {vehicle.color}
          </span>
        </div>

        <div className="relative z-10 flex-1 flex items-center justify-center py-6">
          <SmartVehicleImage
            src={vehicle.img}
            alt={vehicle.nombre}
            vehicleId={vehicle.id}
            vehicleName={vehicle.nombre}
            className="w-full max-h-[260px] lg:max-h-[320px] object-contain drop-shadow-[0_18px_28px_rgba(24,18,20,0.18)] transition-transform duration-500 ease-out group-hover:scale-[1.045] group-hover:-translate-y-1.5"
          />
        </div>

        {/* 3D & 360° Interactive Dealership Launch Bar */}
        {onOpen3D && (
          <div className="relative z-10 flex flex-wrap items-center justify-center sm:justify-start gap-2 pb-4">
            <button
              type="button"
              onClick={() => onOpen3D(vehicle, 'exterior')}
              className="px-3.5 py-2 rounded-xl bg-[#181214] text-[#D4AF37] hover:bg-[#600010] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-200 shadow-sm active:scale-95 whitespace-nowrap"
            >
              <Box size={14} /> Vista 3D · 360°
            </button>
            <button
              type="button"
              onClick={() => onOpen3D(vehicle, 'cabina_real')}
              className="px-3.5 py-2 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/60 text-[#181214] hover:bg-[#D4AF37] text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-200 shadow-sm active:scale-95 whitespace-nowrap"
            >
              <Camera size={14} className="text-[#600010]" /> Cabina Real · Maletero
            </button>
          </div>
        )}

        {/* Clean Key Technical Row */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[#E4DCD6] text-xs">
          <div>
            <p className="text-neutral-500 flex items-center gap-1.5 mb-0.5">
              <Users size={13} className="text-[#600010]" /> Capacidad
            </p>
            <p className="font-semibold text-neutral-900 tabular-nums">{vehicle.pasajeros} Pasajeros</p>
          </div>
          <div>
            <p className="text-neutral-500 flex items-center gap-1.5 mb-0.5">
              <Gauge size={13} className="text-[#600010]" /> Transmisión
            </p>
            <p className="font-semibold text-neutral-900 truncate" title={vehicle.transmision}>
              {vehicle.transmision.split(' ')[0]}
            </p>
          </div>
          <div>
            <p className="text-neutral-500 flex items-center gap-1.5 mb-0.5">
              <Fuel size={13} className="text-[#600010]" /> Combustible
            </p>
            <p className="font-semibold text-neutral-900">{vehicle.combustible}</p>
          </div>
          <div>
            <p className="text-neutral-500 flex items-center gap-1.5 mb-0.5">
              <Zap size={13} className="text-[#600010]" /> Motor
            </p>
            <p className="font-semibold text-neutral-900 truncate" title={vehicle.motor}>
              {vehicle.motor.split('(')[0].trim()}
            </p>
          </div>
        </div>
      </div>

      {/* Right Information & Booking Panel */}
      <div className="lg:w-5/12 p-6 lg:p-8 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-500 mb-1.5">
              <span>Inspección técnica al día</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-mono">
                {vehicle.kilometrajeActual.toLocaleString('es-PY')} km
              </span>
            </div>
            <h3 className="text-2xl lg:text-3xl font-bold luxury-title text-[#181214]">
              {vehicle.nombre}
            </h3>
          </div>

          {/* Expandable Full Specs */}
          <div>
            <button
              type="button"
              onClick={() => setShowSpecs((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#600010] hover:text-[#42000B] transition-colors"
            >
              <Info size={14} />
              {showSpecs ? 'Ocultar ficha técnica completa' : 'Ver ficha técnica y seguridad'}
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${showSpecs ? 'rotate-180' : ''}`}
              />
            </button>

            {showSpecs && (
              <div className="mt-3 p-4 rounded-xl bg-[#FAF8F6] border border-[#E8E1DC] space-y-3 text-xs animate-fadeIn">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-neutral-500 flex items-center gap-1">
                      <Droplets size={12} /> Consumo
                    </span>
                    <p className="font-medium text-neutral-800">{vehicle.consumo}</p>
                  </div>
                  <div>
                    <span className="text-neutral-500 flex items-center gap-1">
                      <Move size={12} /> Tracción
                    </span>
                    <p className="font-medium text-neutral-800">{vehicle.traccion}</p>
                  </div>
                  {vehicle.potencia && (
                    <div>
                      <span className="text-neutral-500 flex items-center gap-1">
                        <Zap size={12} /> Potencia
                      </span>
                      <p className="font-medium text-neutral-800">{vehicle.potencia}</p>
                    </div>
                  )}
                  {vehicle.tanque && (
                    <div>
                      <span className="text-neutral-500 flex items-center gap-1">
                        <Fuel size={12} /> Tanque
                      </span>
                      <p className="font-medium text-neutral-800">{vehicle.tanque}</p>
                    </div>
                  )}
                  {vehicle.maletero && (
                    <div>
                      <span className="text-neutral-500">Maletero</span>
                      <p className="font-medium text-neutral-800">{vehicle.maletero}</p>
                    </div>
                  )}
                  {vehicle.dimensiones && (
                    <div>
                      <span className="text-neutral-500 flex items-center gap-1">
                        <Scale size={12} /> Dimensiones
                      </span>
                      <p className="font-medium text-neutral-800">{vehicle.dimensiones}</p>
                    </div>
                  )}
                </div>

                {vehicle.seguridad && vehicle.seguridad.length > 0 && (
                  <div className="pt-2.5 border-t border-[#E8E1DC]">
                    <p className="text-neutral-500 flex items-center gap-1 mb-1.5">
                      <Shield size={12} className="text-[#600010]" /> Equipamiento de seguridad
                    </p>
                    <p className="text-neutral-700 leading-relaxed">
                      {vehicle.seguridad.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Inline Availability Calendar */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
              <Calendar size={14} className="text-[#600010]" />
              Calendario de disponibilidad
            </p>
            <AvailabilityCalendar occupiedRanges={occupiedRanges} />
          </div>

          {rangeConflict ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Ocupado del <strong>{formatDisplayDate(rangeConflict.inicio)}</strong> al{' '}
              <strong>{formatDisplayDate(rangeConflict.fin)}</strong>. Elige otras fechas en la reserva.
            </div>
          ) : isRented ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Unidad en alquiler actualmente. Consulta el calendario arriba para elegir las próximas fechas libres.
            </div>
          ) : null}
        </div>

        {/* Price & Action Footer */}
        <div className="pt-4 border-t border-[#EBE4E0] space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-neutral-500 mb-0.5">Tarifa diaria</p>
              <p className="text-3xl font-bold text-[#600010] font-mono tabular-nums leading-none">
                R$ {vehicle.precio.toFixed(0)}
              </p>
            </div>
            <div className="text-right text-xs text-neutral-600 tabular-nums font-mono">
              <p>Gs. {(vehicle.precio * rates.PYG).toLocaleString('es-PY')}</p>
              <p className="text-neutral-400">USD {(vehicle.precio * rates.USD).toFixed(2)}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={!isBookable}
            onClick={() => onSelect(vehicle, canBookForFilter ? filterStart : undefined, canBookForFilter ? filterEnd : undefined)}
            className={`w-full py-3.5 px-5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              isBookable
                ? 'bg-[#600010] text-white hover:bg-[#42000B]'
                : 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
            }`}
          >
            {isBookable ? (
              <>
                {canBookForFilter && filterStart && filterEnd
                  ? 'Reservar fechas elegidas'
                  : isRented
                  ? 'Reservar próximas fechas'
                  : 'Reservar unidad'}
                <ChevronRight size={16} />
              </>
            ) : (
              <>
                <Clock size={16} /> En taller mecánico
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};