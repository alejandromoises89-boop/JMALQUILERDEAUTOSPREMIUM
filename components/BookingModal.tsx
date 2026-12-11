import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  FileDown,
  Landmark,
  Lock,
  MapPin,
  MessageCircle,
  PenTool,
  ShieldCheck,
  Smartphone,
  Upload,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {
  BUSINESS_HOURS,
  CORPORATE_WA,
  DEFAULT_DEPOSIT_GS,
  EXCESS_KM_LIMIT_PER_DAY,
  getContractText,
} from '../constants';
import { apiService } from '../services/apiService';
import { ExchangeRates, FixedClient, PublicBlockedRange, Reservation, Vehicle } from '../types';
import {
  calculateRentalDays,
  findRangeConflict,
  formatDisplayDate,
  formatYmd,
  getTodayYmd,
  isDateOccupied,
  parseLocalYmd,
} from '../utils/dateUtils';
import { downloadRentalContractPdf } from '../utils/contractPdf';
import {
  buildAgencyBookingWhatsAppUrl,
  buildClientConfirmationWhatsAppUrl,
} from '../utils/whatsappUtils';
import { getVehicleExteriorPhoto, getVehiclePhotoAudit } from '../utils/vehicleImages';
import { SmartVehicleImage } from './SmartVehicleImage';

interface BookingModalProps {
  vehicle: Vehicle;
  rates: ExchangeRates;
  occupiedRanges: PublicBlockedRange[];
  initialStart?: string;
  initialEnd?: string;
  onClose: () => void;
  onSuccess: () => void;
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

const RangeCalendar: React.FC<{
  startYmd: string;
  endYmd: string;
  occupiedRanges: PublicBlockedRange[];
  onSelectDate: (ymd: string) => void;
}> = ({ startYmd, endYmd, occupiedRanges, onSelectDate }) => {
  const initialDate = startYmd ? parseLocalYmd(startYmd) : new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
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
    cells.push(<div key={`empty-${i}`} className="h-10" />);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const ymd = formatYmd(new Date(viewYear, viewMonth, d));
    const occupied = isDateOccupied(ymd, occupiedRanges);
    const isPast = ymd < todayYmd;
    const isDisabled = occupied || isPast;
    const isStart = startYmd === ymd;
    const isEnd = endYmd === ymd;
    const inRange = Boolean(startYmd && endYmd && ymd > startYmd && ymd < endYmd);

    cells.push(
      <button
        key={ymd}
        type="button"
        disabled={isDisabled}
        onClick={() => onSelectDate(ymd)}
        className={`relative h-10 w-full flex items-center justify-center text-xs font-semibold tabular-nums transition-colors ${
          isDisabled
            ? occupied
              ? 'bg-red-50 dark:bg-red-950/50 text-red-700/50 dark:text-red-400/70 line-through decoration-red-600 dark:decoration-red-400 decoration-2 cursor-not-allowed rounded-md'
              : 'text-neutral-300 dark:text-[#4C4144] cursor-not-allowed'
            : isStart || isEnd
            ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] rounded-lg shadow-sm'
            : inRange
            ? 'bg-[#600010]/12 dark:bg-[#D4AF37]/20 text-[#600010] dark:text-[#F3D87B] rounded-none'
            : 'text-neutral-800 dark:text-[#E5DCD9] hover:bg-[#F6F3EE] dark:hover:bg-[#241B1E] rounded-lg'
        }`}
      >
        {d}
      </button>
    );
  }

  return (
    <div className="bg-white dark:bg-[#120D0F] p-4 sm:p-5 rounded-2xl border border-[#E5DDD8] dark:border-[#2D2326] select-none">
      <div className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Mes anterior"
          className="p-2 hover:bg-[#F6F3EE] dark:hover:bg-[#22191C] rounded-lg transition-colors text-neutral-700 dark:text-[#D4C9C5]"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-semibold text-neutral-900 dark:text-[#F7F2EB]">
          {MONTHS_ES[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={handleNext}
          aria-label="Mes siguiente"
          className="p-2 hover:bg-[#F6F3EE] dark:hover:bg-[#22191C] rounded-lg transition-colors text-neutral-700 dark:text-[#D4C9C5]"
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 mb-2 text-center">
        {DAYS_ES.map((day) => (
          <span key={day} className="text-[11px] font-medium text-neutral-400 dark:text-[#7E7276]">
            {day}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">{cells}</div>
      <div className="mt-4 pt-3 border-t border-[#EBE4E0] dark:border-[#2C2225] flex flex-wrap gap-4 justify-center text-xs text-neutral-500 dark:text-[#9A8E91]">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-[#600010] dark:bg-[#D4AF37] inline-block" /> Selección
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-white dark:bg-[#1E171A] border border-neutral-300 dark:border-[#493B3F] inline-block" /> Libre
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 bg-red-600 dark:bg-red-400 inline-block" /> Reservado
        </span>
      </div>
    </div>
  );
};

const SignaturePad: React.FC<{ value: string; onSave: (data: string) => void }> = ({ onSave }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    const syncSize = () => {
      if (containerRef.current && canvasRef.current) {
        const { width } = containerRef.current.getBoundingClientRect();
        if (width > 0) {
          canvasRef.current.width = width;
          canvasRef.current.height = 170;
        }
      }
    };
    syncSize();
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

  const getCoords = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const touch = 'touches' in e ? e.touches[0] : null;
    const clientX = touch ? touch.clientX : (e as React.MouseEvent).clientX;
    const clientY = touch ? touch.clientY : (e as React.MouseEvent).clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const start = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#181214';
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const end = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (canvasRef.current) {
      onSave(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    onSave('');
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="border-2 border-dashed border-[#D5CBC5] dark:border-[#D4AF37]/50 rounded-xl bg-white overflow-hidden hover:border-[#600010] dark:hover:border-[#D4AF37] transition-colors">
        <canvas
          ref={canvasRef}
          height={170}
          className="w-full h-[170px] cursor-crosshair touch-none block bg-white"
          onMouseDown={start}
          onMouseMove={draw}
          onMouseUp={end}
          onMouseLeave={end}
          onTouchStart={start}
          onTouchMove={draw}
          onTouchEnd={end}
        />
      </div>
      <button
        type="button"
        onClick={clear}
        className="absolute top-2.5 right-2.5 text-xs font-semibold bg-[#F6F3EE] text-neutral-700 px-2.5 py-1 rounded-md hover:bg-red-50 hover:text-red-700 transition-colors"
      >
        Limpiar firma
      </button>
      <p className="text-center mt-1.5 text-xs text-neutral-500 dark:text-[#A99EA1]">
        Dibuja tu firma manuscrita dentro del recuadro blanco (se incluirá en el contrato PDF)
      </p>
    </div>
  );
};

const CopyableField: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex items-center justify-between p-3 bg-[#FAF8F6] dark:bg-[#120D0F] rounded-xl border border-[#E8E1DC] dark:border-[#2D2326]">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-neutral-500 dark:text-[#9A8E91]">{label}</p>
        <p className="text-sm font-mono font-semibold text-neutral-900 dark:text-[#F7F2EB] truncate select-all">{value}</p>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className={`p-2 rounded-lg transition-colors ${
          copied
            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
            : 'bg-white dark:bg-[#1E171A] text-neutral-500 dark:text-[#C7BCB8] border border-[#E5DDD8] dark:border-[#362B2E] hover:text-[#600010] dark:hover:text-[#D4AF37]'
        }`}
        aria-label={`Copiar ${label}`}
      >
        {copied ? <CheckCircle2 size={15} /> : <Copy size={15} />}
      </button>
    </div>
  );
};

export const BookingModal: React.FC<BookingModalProps> = ({
  vehicle,
  rates,
  occupiedRanges,
  initialStart = '',
  initialEnd = '',
  onClose,
  onSuccess,
}) => {
  const [step, setStep] = useState(1);
  const [stepError, setStepError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdReservation, setCreatedReservation] = useState<Reservation | null>(null);
  const [cardFlip, setCardFlip] = useState(false);
  const [cardData, setCardData] = useState({ number: '', name: '', expiry: '', cvv: '' });
  const photoAudit = useMemo(() => getVehiclePhotoAudit(vehicle), [vehicle]);
  const exteriorPhotoSrc = useMemo(() => getVehicleExteriorPhoto(vehicle), [vehicle]);

  const [fixedBenefit, setFixedBenefit] = useState<{
    found: boolean;
    firstName?: string;
    tier?: FixedClient['tier'];
    discountPercent?: number;
    depositExempt?: boolean;
  }>({ found: false });

  const [formData, setFormData] = useState({
    nombre: '',
    ci: '',
    telefono: '',
    direccion: 'Ciudad del Este / Triple Frontera',
    inicio: initialStart,
    horaInicio: '09:00',
    fin: initialEnd,
    horaFin: '09:00',
    metodoPago: 'PIX' as Reservation['metodoPago'],
    signature: '',
    comprobante: '',
    notas: '',
    termsAccepted: false,
  });

  // Lookup Fixed Client benefit by CI/Document
  useEffect(() => {
    const clean = formData.ci.trim();
    if (clean.length < 4) {
      setFixedBenefit({ found: false });
      return;
    }
    const timer = setTimeout(() => {
      apiService
        .lookupClientBenefit(clean)
        .then((res) => setFixedBenefit(res))
        .catch(() => setFixedBenefit({ found: false }));
    }, 350);
    return () => clearTimeout(timer);
  }, [formData.ci]);

  const handleDateSelect = (ymd: string) => {
    setStepError('');
    if (!formData.inicio || (formData.inicio && formData.fin)) {
      setFormData((prev) => ({ ...prev, inicio: ymd, fin: '' }));
      return;
    }

    if (ymd < formData.inicio) {
      setFormData((prev) => ({ ...prev, inicio: ymd, fin: '' }));
      return;
    }

    const conflict = findRangeConflict(formData.inicio, ymd, occupiedRanges);
    if (conflict) {
      setStepError(
        `No es posible seleccionar del ${formatDisplayDate(formData.inicio)} al ${formatDisplayDate(
          ymd
        )} porque se cruza con una reserva del ${formatDisplayDate(conflict.inicio)} al ${formatDisplayDate(
          conflict.fin
        )}.`
      );
      return;
    }

    setFormData((prev) => ({ ...prev, fin: ymd }));
  };

  const validateBusinessHours = (ymd: string, timeStr: string): boolean => {
    if (!ymd || !timeStr) return true;
    const dt = parseLocalYmd(ymd);
    const day = dt.getDay();
    const [hours, mins] = timeStr.split(':').map(Number);
    const decimalTime = hours + mins / 60;
    const config = day === 0 || day === 6 ? BUSINESS_HOURS.WEEKEND : BUSINESS_HOURS.WEEKDAY;
    return decimalTime >= config.start && decimalTime <= config.end;
  };

  const days = useMemo(() => {
    if (!formData.inicio || !formData.fin) return 0;
    return calculateRentalDays(formData.inicio, formData.fin);
  }, [formData.inicio, formData.fin]);

  const totals = useMemo(() => {
    if (days <= 0) return { subtotalBrl: 0, discountPercent: 0, discountBrl: 0, totalBrl: 0, pyg: 0, usd: 0 };
    const subtotalBrl = vehicle.precio * days;
    const discountPercent = fixedBenefit.found ? fixedBenefit.discountPercent || 0 : 0;
    const discountBrl = Number(((subtotalBrl * discountPercent) / 100).toFixed(2));
    const totalBrl = Number((subtotalBrl - discountBrl).toFixed(2));
    return {
      subtotalBrl,
      discountPercent,
      discountBrl,
      totalBrl,
      pyg: Math.round(totalBrl * rates.PYG),
      usd: Number((totalBrl * rates.USD).toFixed(2)),
    };
  }, [days, vehicle.precio, rates.PYG, rates.USD, fixedBenefit]);

  const generatedContract = useMemo(() => {
    if (days <= 0) return '';
    return getContractText(
      {
        nombre: 'J&M ASOCIADOS',
        ci: '1.702.076-0',
        direccion: 'Av. Aviadores del Chaco c/ Av. Monseñor Rodríguez, CDE',
        tel: `+${CORPORATE_WA}`,
      },
      {
        nombre: formData.nombre || '_______________',
        ci: formData.ci || '_______________',
        direccion: formData.direccion || '_______________',
        tel: formData.telefono || '_______________',
      },
      vehicle,
      formData.inicio,
      formData.fin,
      totals.totalBrl,
      days,
      totals.discountPercent,
      Boolean(fixedBenefit.depositExempt)
    );
  }, [days, formData, vehicle, totals, fixedBenefit.depositExempt]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setStepError('El comprobante no puede superar 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData((prev) => ({ ...prev, comprobante: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handleNextStep = () => {
    setStepError('');
    if (step === 1) {
      if (!formData.inicio || !formData.fin) {
        setStepError('Selecciona fecha de retiro y devolución en el calendario.');
        return;
      }
      const conflict = findRangeConflict(formData.inicio, formData.fin, occupiedRanges);
      if (conflict) {
        setStepError(
          `El rango seleccionado tiene conflicto con una reserva del ${formatDisplayDate(
            conflict.inicio
          )} al ${formatDisplayDate(conflict.fin)}.`
        );
        return;
      }
      if (!validateBusinessHours(formData.inicio, formData.horaInicio)) {
        setStepError('Hora de retiro fuera de horario comercial (Lun–Vie 08:00–17:00 · Sáb–Dom 08:00–12:00).');
        return;
      }
      if (!validateBusinessHours(formData.fin, formData.horaFin)) {
        setStepError('Hora de devolución fuera de horario comercial (Lun–Vie 08:00–17:00 · Sáb–Dom 08:00–12:00).');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!formData.nombre.trim() || !formData.ci.trim() || !formData.telefono.trim()) {
        setStepError('Completa tu nombre, documento y WhatsApp de contacto.');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      setStep(4);
    }
  };

  const handleSubmit = async () => {
    setStepError('');
    if (!formData.termsAccepted) {
      setStepError('Debes aceptar las 12 cláusulas del contrato para continuar.');
      return;
    }
    if (!formData.signature) {
      setStepError('Por favor firma el contrato digitalmente en el recuadro.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await apiService.createPublicReservation({
        vehicleId: vehicle.id,
        cliente: formData.nombre,
        ci: formData.ci,
        celular: formData.telefono,
        direccion: formData.direccion,
        inicio: formData.inicio,
        fin: formData.fin,
        horaInicio: formData.horaInicio,
        horaFin: formData.horaFin,
        metodoPago: formData.metodoPago,
        signature: formData.signature,
        comprobante: formData.comprobante || undefined,
        notas: formData.notas || undefined,
      });
      setCreatedReservation(saved);
      setStep(5);
      onSuccess();
    } catch (err: any) {
      setStepError(err.message || 'No se pudo completar la reserva.');
    } finally {
      setSubmitting(false);
    }
  };

  const agencyWhatsappUrl = useMemo(() => {
    if (!createdReservation) return '#';
    return buildAgencyBookingWhatsAppUrl({
      reservation: createdReservation,
      vehicle,
      horaInicio: formData.horaInicio,
      horaFin: formData.horaFin,
    });
  }, [createdReservation, vehicle, formData.horaInicio, formData.horaFin]);

  const clientWhatsappUrl = useMemo(() => {
    if (!createdReservation) return '#';
    return buildClientConfirmationWhatsAppUrl({
      reservation: createdReservation,
      vehicle,
      rates,
    });
  }, [createdReservation, vehicle, rates]);

  const paymentMethods = [
    { id: 'PIX', label: 'PIX Brasil', icon: Smartphone },
    { id: 'Transferencia', label: 'Transferencia SIPAP', icon: Landmark },
    { id: 'Efectivo', label: 'Efectivo en Sede', icon: Wallet },
    { id: 'Tarjeta', label: 'Tarjeta', icon: CreditCard },
  ] as const;

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center sm:p-4 bg-[#181214]/65 dark:bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div
        className={`bg-white dark:bg-[#151012] text-[#181214] dark:text-[#F7F2EB] w-full h-[100dvh] md:h-auto md:max-h-[92vh] shadow-2xl overflow-hidden border border-[#E5DDD8] dark:border-[#2D2326] flex flex-col md:flex-row rounded-none md:rounded-2xl ${
          step === 5 ? 'max-w-lg' : 'max-w-6xl'
        }`}
      >
        {/* Left Summary Sidebar (Hidden on step 5) */}
        {step !== 5 && (
          <aside className="hidden md:flex bg-[#F6F3EE] dark:bg-[#110C0E] p-8 w-[34%] border-r border-[#E5DDD8] dark:border-[#2B2124] flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-mono text-neutral-500 dark:text-[#9A8E91] mb-1">Placa {vehicle.placa}</p>
              <h3 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">{vehicle.nombre}</h3>
              <p className="text-xs text-neutral-500 dark:text-[#A99EA1] mt-1">
                {vehicle.transmision} · {vehicle.combustible} · {vehicle.pasajeros} pax
              </p>
            </div>

            <div className="flex flex-col items-center justify-center py-2 gap-2">
              <div className="w-full aspect-[16/10] rounded-xl overflow-hidden border border-[#DFD6D0] dark:border-[#32272B] bg-[#E8E5E0] dark:bg-[#191315] shadow-sm">
                <SmartVehicleImage
                  src={exteriorPhotoSrc}
                  alt={`${vehicle.nombre} ${vehicle.color}`}
                  vehicleId={vehicle.id}
                  vehicleName={vehicle.nombre}
                  vehicleColor={vehicle.color}
                  className="w-full h-full object-cover object-center"
                />
              </div>
              <p className="text-[11px] text-center text-neutral-500 dark:text-[#9A8E91]">
                {photoAudit.exterior
                  ? `Foto real verificada · Color ${vehicle.color}`
                  : `Imagen referencial · Color ${vehicle.color}`}
              </p>
            </div>

            <div className="bg-white dark:bg-[#181215] p-5 rounded-xl border border-[#E5DDD8] dark:border-[#2D2326] space-y-3 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-neutral-500 dark:text-[#9A8E91]">Tarifa diaria</span>
                <span className="font-mono font-semibold text-neutral-900 dark:text-[#F5EFE6] tabular-nums">
                  R$ {vehicle.precio.toFixed(2)}
                </span>
              </div>

              {days > 0 ? (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-neutral-500 dark:text-[#9A8E91]">Duración</span>
                    <span className="font-mono font-semibold text-neutral-900 dark:text-[#F5EFE6] tabular-nums">
                      {days} {days === 1 ? 'día' : 'días'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-neutral-500 dark:text-[#9A8E91]">Límite incluido</span>
                    <span className="font-mono text-neutral-700 dark:text-[#D4C9C5] tabular-nums">
                      {(EXCESS_KM_LIMIT_PER_DAY * days).toLocaleString('es-PY')} km
                    </span>
                  </div>
                  {totals.discountPercent > 0 && (
                    <div className="flex justify-between items-center text-emerald-700 dark:text-emerald-400 font-semibold">
                      <span>Beneficio Cliente Fijo (-{totals.discountPercent}%)</span>
                      <span className="font-mono tabular-nums">- R$ {totals.discountBrl.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="pt-3 border-t border-[#EBE4E0] dark:border-[#2C2225] flex justify-between items-baseline">
                    <span className="font-semibold text-[#181214] dark:text-[#F7F2EB]">Total estimado</span>
                    <div className="text-right">
                      <p className="text-xl font-bold font-mono text-[#600010] dark:text-[#D4AF37] tabular-nums">
                        R$ {totals.totalBrl.toFixed(2)}
                      </p>
                      <p className="text-[11px] font-mono text-neutral-500 dark:text-[#9A8E91] tabular-nums">
                        Gs. {totals.pyg.toLocaleString('es-PY')}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#EBE4E0] dark:border-[#2C2225] text-[11px] text-neutral-500 dark:text-[#9A8E91] space-y-1">
                    <p>Seña de compromiso: R$ {vehicle.precio.toFixed(2)} (1 día)</p>
                    <p>
                      Garantía:{' '}
                      {fixedBenefit.depositExempt
                        ? 'Exonerado (Cliente Fijo)'
                        : `Gs. ${DEFAULT_DEPOSIT_GS.toLocaleString('es-PY')} al retiro`}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-neutral-500 dark:text-[#9A8E91] pt-2 border-t border-[#EBE4E0] dark:border-[#2C2225]">
                  Selecciona tus fechas de retiro y devolución para calcular la tarifa exacta.
                </p>
              )}
            </div>
          </aside>
        )}

        {/* Right Interactive Content */}
        <div className={`flex flex-col w-full ${step === 5 ? 'w-full' : 'md:w-[66%]'} h-full md:h-auto max-h-[92vh]`}>
          {step !== 5 && (
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#EBE4E0] dark:border-[#2B2124] shrink-0">
              <div>
                <p className="text-xs font-medium text-neutral-500 dark:text-[#9A8E91] mb-1.5">Paso {step} de 4</p>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4].map((s) => (
                    <div
                      key={s}
                      className={`h-1.5 w-8 rounded-full transition-colors ${
                        step >= s ? 'bg-[#600010] dark:bg-[#D4AF37]' : 'bg-neutral-200 dark:bg-[#2F2528]'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar reserva"
                className="p-2 rounded-lg text-neutral-500 dark:text-[#BDB2B5] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C] hover:text-neutral-900 dark:hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>
          )}

          {/* Mobile Compact Summary */}
          {step !== 5 && (
            <div className="md:hidden px-6 pt-4 shrink-0">
              <div className="flex items-center justify-between gap-3 p-3 bg-[#F6F3EE] dark:bg-[#1C1518] rounded-xl border border-[#E5DDD8] dark:border-[#2D2326]">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-neutral-900 dark:text-[#F7F2EB] truncate">{vehicle.nombre}</p>
                  <p className="text-xs text-neutral-500 dark:text-[#9A8E91] font-mono">
                    {vehicle.placa} · R$ {vehicle.precio}/día
                  </p>
                </div>
                {days > 0 && (
                  <p className="font-mono font-bold text-sm text-[#600010] dark:text-[#D4AF37] shrink-0 tabular-nums">
                    R$ {totals.totalBrl.toFixed(0)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
            {stepError && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-800 dark:text-red-300">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>{stepError}</span>
              </div>
            )}

            {/* STEP 1: DATES & HOURS */}
            {step === 1 && (
              <div className="space-y-5 animate-fadeIn">
                <div>
                  <h4 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">Fechas de alquiler</h4>
                  <p className="text-sm text-neutral-500 dark:text-[#A99EA1] mt-1">
                    Horario comercial: Lun–Vie 08:00 a 17:00 · Sáb–Dom 08:00 a 12:00.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-[#E5DDD8] dark:border-[#2D2326] bg-[#FAF8F6] dark:bg-[#120D0F]">
                    <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-[#9A8E91] mb-1">
                      <span>Retiro</span>
                      <Clock size={13} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-neutral-900 dark:text-[#F7F2EB]">
                        {formData.inicio ? formatDisplayDate(formData.inicio) : 'Elegir fecha'}
                      </span>
                      <input
                        type="time"
                        value={formData.horaInicio}
                        onChange={(e) => setFormData({ ...formData, horaInicio: e.target.value })}
                        className="bg-white dark:bg-[#1D1619] border border-[#E5DDD8] dark:border-[#362B2E] rounded-lg px-2 py-1 text-xs font-mono font-semibold text-neutral-800 dark:text-[#F5EFE6] dark:[color-scheme:dark]"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-[#E5DDD8] dark:border-[#2D2326] bg-[#FAF8F6] dark:bg-[#120D0F]">
                    <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-[#9A8E91] mb-1">
                      <span>Devolución</span>
                      <Clock size={13} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-neutral-900 dark:text-[#F7F2EB]">
                        {formData.fin ? formatDisplayDate(formData.fin) : 'Elegir fecha'}
                      </span>
                      <input
                        type="time"
                        value={formData.horaFin}
                        onChange={(e) => setFormData({ ...formData, horaFin: e.target.value })}
                        className="bg-white dark:bg-[#1D1619] border border-[#E5DDD8] dark:border-[#362B2E] rounded-lg px-2 py-1 text-xs font-mono font-semibold text-neutral-800 dark:text-[#F5EFE6] dark:[color-scheme:dark]"
                      />
                    </div>
                  </div>
                </div>

                <RangeCalendar
                  startYmd={formData.inicio}
                  endYmd={formData.fin}
                  occupiedRanges={occupiedRanges}
                  onSelectDate={handleDateSelect}
                />
              </div>
            )}

            {/* STEP 2: DRIVER DATA & FIXED CLIENT CHECK */}
            {step === 2 && (
              <div className="space-y-5 animate-fadeIn">
                <div>
                  <h4 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">Datos del conductor</h4>
                  <p className="text-sm text-neutral-500 dark:text-[#A99EA1] mt-1">
                    Si estás registrado en nuestra tabla de Clientes Fijos, ingresa tu documento para aplicar tus beneficios.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1.5">
                      Cédula de Identidad / DNI / Pasaporte
                    </label>
                    <div className="relative">
                      <CreditCard size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-[#8A7E82]" />
                      <input
                        type="text"
                        value={formData.ci}
                        onChange={(e) => setFormData({ ...formData, ci: e.target.value })}
                        placeholder="Ej. 4512890"
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm font-medium focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                      />
                    </div>
                    {fixedBenefit.found && (
                      <div className="mt-2 p-3 rounded-xl bg-amber-50 dark:bg-[#231B10] border border-[#D4AF37]/50 text-xs text-[#600010] dark:text-[#F3DF9E] flex items-center gap-2">
                        <Award size={16} className="text-[#A8861E] dark:text-[#D4AF37] shrink-0" />
                        <span>
                          Bienvenido <strong>{fixedBenefit.firstName}</strong> · Cliente Fijo{' '}
                          <strong>{fixedBenefit.tier}</strong> ({fixedBenefit.discountPercent}% de descuento
                          {fixedBenefit.depositExempt ? ' · Exonerado de caución' : ''})
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1.5">
                      Nombre y Apellido Completo
                    </label>
                    <div className="relative">
                      <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-[#8A7E82]" />
                      <input
                        type="text"
                        value={formData.nombre}
                        onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                        placeholder="Ej. Carlos González"
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm font-medium focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1.5">
                        WhatsApp / SMS de contacto
                      </label>
                      <div className="relative">
                        <MessageCircle size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-[#8A7E82]" />
                        <input
                          type="tel"
                          value={formData.telefono}
                          onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
                          placeholder="+595 9..."
                          className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm font-medium focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1.5">
                        Ciudad / Domicilio
                      </label>
                      <div className="relative">
                        <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-[#8A7E82]" />
                        <input
                          type="text"
                          value={formData.direccion}
                          onChange={(e) => setFormData({ ...formData, direccion: e.target.value })}
                          placeholder="Ciudad del Este / Foz"
                          className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm font-medium focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1.5">
                      Observaciones del viaje (opcional — cruce a Brasil/Argentina, silla infantil, etc.)
                    </label>
                    <input
                      type="text"
                      value={formData.notas}
                      onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                      placeholder="Ej. Requiere Carta Verde para Foz do Iguaçu"
                      className="w-full px-4 py-3 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: PAYMENT */}
            {step === 3 && (
              <div className="space-y-5 animate-fadeIn">
                <div>
                  <h4 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">Método de pago</h4>
                  <p className="text-sm text-neutral-500 dark:text-[#A99EA1] mt-1">
                    Total del período:{' '}
                    <strong className="text-[#600010] dark:text-[#D4AF37] font-mono tabular-nums">
                      R$ {totals.totalBrl.toFixed(2)}
                    </strong>{' '}
                    (Seña de confirmación: R$ {vehicle.precio.toFixed(2)})
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#F6F3EE] dark:bg-[#110C0E] p-1.5 rounded-xl border border-transparent dark:border-[#2B2124]">
                  {paymentMethods.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, metodoPago: m.id })}
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        formData.metodoPago === m.id
                          ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] shadow-sm'
                          : 'text-neutral-600 dark:text-[#BDB2B5] hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      <m.icon size={14} /> {m.label}
                    </button>
                  ))}
                </div>

                <div className="p-5 rounded-2xl border border-[#E5DDD8] dark:border-[#2D2326] bg-white dark:bg-[#181215] space-y-4">
                  {formData.metodoPago === 'PIX' && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-[#600010] dark:bg-[#231217] dark:border dark:border-[#D4AF37]/35 text-white flex items-center justify-between">
                        <div>
                          <p className="text-xs text-white/75">Santander Brasil · Pago Instantáneo</p>
                          <p className="text-lg font-bold font-mono tracking-wider mt-0.5">Chave PIX: 24510861818</p>
                        </div>
                        <ShieldCheck size={28} className="text-[#D4AF37]" />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <CopyableField label="Chave PIX (CPF/Cel)" value="24510861818" />
                        <CopyableField label="Titular" value="MARINA BAEZ" />
                        <CopyableField label="C.I." value="1008110" />
                      </div>
                    </div>
                  )}

                  {formData.metodoPago === 'Transferencia' && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#F6F3EE] dark:bg-[#22191C] flex items-center justify-center text-[#600010] dark:text-[#D4AF37]">
                          <Landmark size={20} />
                        </div>
                        <div>
                          <p className="font-semibold text-neutral-900 dark:text-[#F7F2EB]">Ueno Bank · Transferencia SIPAP</p>
                          <p className="text-xs text-neutral-500 dark:text-[#A99EA1]">Acreditación inmediata en Guaraníes</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <CopyableField label="Nro. de Cuenta" value="3802790" />
                        <CopyableField label="Alias" value="1008110" />
                        <CopyableField label="Titular" value="MARINA BAEZ" />
                        <CopyableField label="C.I." value="1008110-0" />
                      </div>
                    </div>
                  )}

                  {formData.metodoPago === 'Efectivo' && (
                    <div className="py-4 text-center space-y-2">
                      <MapPin size={28} className="mx-auto text-[#600010] dark:text-[#D4AF37]" />
                      <h5 className="font-semibold text-neutral-900 dark:text-[#F7F2EB]">Pago presencial en Sede Central</h5>
                      <p className="text-xs text-neutral-500 dark:text-[#A99EA1] max-w-md mx-auto">
                        Av. Aviadores del Chaco c/ Av. Monseñor Rodríguez, Ciudad del Este. Aceptamos Reales,
                        Guaraníes y Dólares al cambio del día.
                      </p>
                    </div>
                  )}

                  {formData.metodoPago === 'Tarjeta' && (
                    <div className="space-y-4">
                      <div
                        className="perspective-1000 w-full h-44 relative mx-auto max-w-sm cursor-pointer"
                        onClick={() => setCardFlip((f) => !f)}
                      >
                        <div
                          className={`w-full h-full transition-transform duration-500 preserve-3d relative ${
                            cardFlip ? 'rotate-y-180' : ''
                          }`}
                        >
                          <div className="absolute inset-0 backface-hidden bg-gradient-to-br from-[#23191D] to-[#600010] rounded-xl p-5 text-white flex flex-col justify-between border border-[#D4AF37]/30">
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-[#D4AF37] font-semibold">Terminal POS / Online</span>
                              <span className="font-mono font-bold text-sm">VISA / MC</span>
                            </div>
                            <div>
                              <p className="font-mono text-lg tracking-wider">
                                {cardData.number || '•••• •••• •••• ••••'}
                              </p>
                              <div className="flex justify-between mt-3 text-xs">
                                <span className="uppercase">{cardData.name || 'TITULAR'}</span>
                                <span className="font-mono">{cardData.expiry || 'MM/AA'}</span>
                              </div>
                            </div>
                          </div>
                          <div className="absolute inset-0 backface-hidden rotate-y-180 bg-[#181214] rounded-xl overflow-hidden text-white border border-[#D4AF37]/30">
                            <div className="w-full h-9 bg-black mt-5" />
                            <div className="p-5">
                              <div className="bg-white h-8 rounded flex items-center justify-end px-3">
                                <span className="font-mono text-sm font-bold text-neutral-900">
                                  {cardData.cvv || '•••'}
                                </span>
                              </div>
                              <p className="text-[11px] text-neutral-400 mt-3">
                                Validación en sede o enlace de pago seguro. No almacenamos datos de tarjeta.
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Últimos 4 dígitos o referencia"
                          maxLength={19}
                          value={cardData.number}
                          onChange={(e) => setCardData({ ...cardData, number: e.target.value })}
                          onFocus={() => setCardFlip(false)}
                          className="col-span-2 px-3.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Nombre del titular"
                          value={cardData.name}
                          onChange={(e) => setCardData({ ...cardData, name: e.target.value })}
                          onFocus={() => setCardFlip(false)}
                          className="col-span-2 px-3.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] text-sm uppercase"
                        />
                      </div>
                      <p className="text-xs text-neutral-500 dark:text-[#9A8E91] flex items-center justify-center gap-1.5">
                        <Lock size={12} /> Los cargos con tarjeta se procesan de forma segura al confirmar la reserva.
                      </p>
                    </div>
                  )}

                  {/* Receipt Upload */}
                  <div className="pt-4 border-t border-[#EBE4E0] dark:border-[#2C2225]">
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-2">
                      Adjuntar comprobante de seña (opcional — foto o PDF)
                    </label>
                    <label className="block cursor-pointer">
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <div
                        className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors ${
                          formData.comprobante
                            ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                            : 'border-[#D5CBC5] dark:border-[#3C3034] bg-[#FAF8F6] dark:bg-[#120D0F] text-neutral-600 dark:text-[#C7BCB8] hover:border-[#600010] dark:hover:border-[#D4AF37]'
                        }`}
                      >
                        {formData.comprobante ? (
                          <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                            <CheckCircle2 size={15} /> Comprobante adjuntado correctamente
                          </span>
                        ) : (
                          <span className="text-xs font-medium inline-flex items-center gap-1.5">
                            <Upload size={15} /> Seleccionar archivo desde tu dispositivo
                          </span>
                        )}
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: CONTRACT & DIGITAL SIGNATURE */}
            {step === 4 && (
              <div className="space-y-5 animate-fadeIn">
                <div>
                  <h4 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">Contrato MERCOSUR</h4>
                  <p className="text-sm text-neutral-500 dark:text-[#A99EA1] mt-1">
                    Revisa las 12 cláusulas de responsabilidad, cobertura, kilometraje y garantía.
                  </p>
                </div>

                <div className="bg-[#FAF8F6] dark:bg-[#120D0F] p-4 rounded-xl border border-[#E5DDD8] dark:border-[#2D2326] h-56 overflow-y-auto custom-scrollbar text-xs text-neutral-700 dark:text-[#D4C9C5] leading-relaxed whitespace-pre-wrap font-mono">
                  {generatedContract}
                </div>

                {!photoAudit.allVerified && (
                  <p className="text-[11px] text-neutral-600 dark:text-[#BFB4B0] leading-relaxed px-1">
                    Nota de transparencia: las fotografías etiquetadas como referenciales en el catálogo
                    corresponden al modelo, año aproximado y color ({vehicle.nombre} · {vehicle.color}).
                    El estado físico exacto de la placa <strong className="font-mono">{vehicle.placa}</strong> se
                    confirma conjuntamente en el acta de inspección al retirar.
                  </p>
                )}

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F6F3EE] dark:bg-[#1C1518] border border-[#E5DDD8] dark:border-[#2D2326] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.termsAccepted}
                    onChange={(e) => setFormData({ ...formData, termsAccepted: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-[#600010] dark:accent-[#D4AF37]"
                  />
                  <span className="text-xs font-medium text-neutral-800 dark:text-[#E5DCD9]">
                    He leído y acepto íntegramente las 12 cláusulas del contrato de alquiler y autorización de
                    conducción.
                  </span>
                </label>

                <div className={formData.termsAccepted ? '' : 'opacity-50 pointer-events-none'}>
                  <p className="text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2] flex items-center gap-1.5 mb-2">
                    <PenTool size={14} className="text-[#600010] dark:text-[#D4AF37]" /> Firma digital del arrendatario
                  </p>
                  <SignaturePad
                    value={formData.signature}
                    onSave={(sig) => setFormData((prev) => ({ ...prev, signature: sig }))}
                  />
                </div>
              </div>
            )}

            {/* STEP 5: CONFIRMATION */}
            {step === 5 && createdReservation && (
              <div className="py-4 text-center space-y-5 animate-fadeIn">
                <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-200 dark:border-emerald-800/60">
                  <CheckCircle2 size={34} />
                </div>
                <div>
                  <p className="text-xs font-mono text-neutral-500 dark:text-[#9A8E91]">
                    Reserva #{createdReservation.id.slice(0, 8).toUpperCase()}
                  </p>
                  <h4 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB] mt-1">
                    Reserva registrada sin conflictos
                  </h4>
                  <p className="text-sm text-neutral-500 dark:text-[#A99EA1] mt-1">
                    Las fechas del <strong>{formatDisplayDate(createdReservation.inicio)}</strong> al{' '}
                    <strong>{formatDisplayDate(createdReservation.fin)}</strong> quedaron bloqueadas para ti.
                  </p>
                </div>

                <div className="bg-[#FAF8F6] dark:bg-[#120D0F] p-4 rounded-xl border border-[#E5DDD8] dark:border-[#2D2326] text-left text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-neutral-500 dark:text-[#9A8E91]">Vehículo</span>
                    <span className="font-semibold text-neutral-900 dark:text-[#F7F2EB]">{createdReservation.auto}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500 dark:text-[#9A8E91]">Titular</span>
                    <span className="font-semibold text-neutral-900 dark:text-[#F7F2EB]">{createdReservation.cliente}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500 dark:text-[#9A8E91]">Total contrato</span>
                    <span className="font-mono font-bold text-[#600010] dark:text-[#D4AF37] tabular-nums">
                      R$ {createdReservation.total.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <a
                      href={clientWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-3 px-4 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-emerald-800 transition-colors"
                    >
                      <MessageCircle size={16} /> Confirmar al Cliente por WhatsApp
                    </a>
                    <a
                      href={agencyWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-3 px-4 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#42000B] dark:hover:bg-[#e2c258] transition-colors"
                    >
                      <MessageCircle size={16} /> Enviar a Sede JM Alquiler
                    </a>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        downloadRentalContractPdf({
                          reservation: createdReservation,
                          vehicle,
                          rates,
                        })
                      }
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#FAF8F6] dark:bg-[#1C1518] border border-[#D4AF37] text-[#181214] dark:text-[#F3D87B] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#F6F3EE] dark:hover:bg-[#251C20] transition-colors"
                    >
                      <FileDown size={15} className="text-[#600010] dark:text-[#D4AF37]" /> Descargar Contrato PDF
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 py-2.5 px-4 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-neutral-800 dark:text-[#E5DCD9] text-xs font-semibold hover:bg-[#F6F3EE] dark:hover:bg-[#22191C] transition-colors"
                    >
                      Volver al catálogo
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer Actions */}
          {step !== 5 && (
            <div className="px-6 py-4 border-t border-[#EBE4E0] dark:border-[#2B2124] bg-white dark:bg-[#151012] flex items-center justify-between gap-3 shrink-0">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStepError('');
                    setStep((s) => s - 1);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-sm font-semibold text-neutral-700 dark:text-[#E5DCD9] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C] flex items-center gap-1.5"
                >
                  <ChevronLeft size={16} /> Atrás
                </button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-6 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-sm font-semibold hover:bg-[#42000B] dark:hover:bg-[#e2c258] flex items-center gap-1.5 transition-colors"
                >
                  Continuar <ChevronRight size={16} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="px-6 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-sm font-semibold hover:bg-[#42000B] dark:hover:bg-[#e2c258] disabled:opacity-60 flex items-center gap-2 transition-colors"
                >
                  {submitting ? 'Confirmando...' : 'Confirmar y Firmar Reserva'}
                  <CheckCircle2 size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};