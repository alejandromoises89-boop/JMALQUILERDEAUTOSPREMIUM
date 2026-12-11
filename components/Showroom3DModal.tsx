import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Info,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ExchangeRates, Vehicle } from '../types';
import {
  getAngleProvenance,
  getVehicleCabinGallery,
  getVehiclePhotoAudit,
  getVehicleShowroomDetails,
  VehiclePhotoAngle,
} from '../utils/vehicleImages';

export type CabinAngle = VehiclePhotoAngle;

interface Showroom3DModalProps {
  vehicles: Vehicle[];
  initialVehicleId?: string;
  initialAngle?: CabinAngle;
  rates: ExchangeRates;
  onSelectVehicleForBooking?: (vehicle: Vehicle) => void;
  onClose?: () => void;
}

export const Showroom3DModal: React.FC<Showroom3DModalProps> = ({
  vehicles,
  initialVehicleId,
  initialAngle = 'front',
  rates,
  onSelectVehicleForBooking,
  onClose,
}) => {
  const safeVehicles = useMemo(() => (vehicles.length > 0 ? vehicles : []), [vehicles]);
  const [selectedId, setSelectedId] = useState<string>(
    () => initialVehicleId || safeVehicles[0]?.id || ''
  );
  const [cabinAngle, setCabinAngle] = useState<CabinAngle>(initialAngle);
  const [cabinZoom, setCabinZoom] = useState<number>(1.0);
  const [cabinPan, setCabinPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeHotspot, setActiveHotspot] = useState<string>(
    initialAngle === 'exterior'
      ? 'ext-identity'
      : initialAngle === 'rear'
      ? 'rear-seats'
      : initialAngle === 'trunk'
      ? 'trunk-cap'
      : 'cockpit'
  );
  // Keep photo cleanly unobstructed by default; user can toggle inspection pins anytime
  const [showHotspots, setShowHotspots] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const cabinStageRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const duplicateNames = useMemo(() => {
    const counts = new Map<string, number>();
    safeVehicles.forEach((v) => {
      const key = v.nombre.trim().toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [safeVehicles]);

  const activeVehicle = useMemo(
    () => safeVehicles.find((v) => v.id === selectedId) || safeVehicles[0] || null,
    [safeVehicles, selectedId]
  );

  useEffect(() => {
    if (initialVehicleId && safeVehicles.some((v) => v.id === initialVehicleId)) {
      setSelectedId(initialVehicleId);
    }
  }, [initialVehicleId, safeVehicles]);

  useEffect(() => {
    setCabinAngle(initialAngle);
  }, [initialAngle]);

  useEffect(() => {
    if (!onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const defaultHotspotFor = (angle: CabinAngle) => {
    if (angle === 'exterior') return 'ext-identity';
    if (angle === 'rear') return 'rear-seats';
    if (angle === 'trunk') return 'trunk-cap';
    return 'cockpit';
  };

  useEffect(() => {
    setCabinZoom(1.0);
    setCabinPan({ x: 0, y: 0 });
    setActiveHotspot(defaultHotspotFor(cabinAngle));
  }, [activeVehicle?.id, cabinAngle]);

  const showroomDetails = useMemo(
    () => (activeVehicle ? getVehicleShowroomDetails(activeVehicle) : null),
    [activeVehicle]
  );

  const cabinHotspots = useMemo(() => {
    if (!activeVehicle || !showroomDetails) return [];
    if (cabinAngle === 'exterior') {
      return [
        {
          id: 'ext-identity',
          title: 'Identificación Exacta',
          badge: `Placa ${activeVehicle.placa}`,
          detail: `${activeVehicle.nombre} · Color ${activeVehicle.color} · ${activeVehicle.kilometrajeActual.toLocaleString('es-PY')} km registrados`,
          xPct: 50,
          yPct: 48,
        },
        {
          id: 'ext-powertrain',
          title: 'Motor y Tracción',
          badge: activeVehicle.combustible,
          detail: `${activeVehicle.motor} · ${activeVehicle.transmision} · ${activeVehicle.traccion}`,
          xPct: 30,
          yPct: 62,
        },
        {
          id: 'ext-handover',
          title: 'Inspección al Retiro',
          badge: activeVehicle.estado,
          detail: showroomDetails.conditionSummary,
          xPct: 72,
          yPct: 56,
        },
      ];
    }
    if (cabinAngle === 'rear') {
      return [
        {
          id: 'rear-seats',
          title: 'Asientos Traseros',
          badge: `${activeVehicle.pasajeros} plazas`,
          detail: showroomDetails.seatingSummary,
          xPct: 54,
          yPct: 58,
        },
        {
          id: 'rear-safety',
          title: 'Seguridad de Cabina',
          badge: 'Según ficha',
          detail:
            activeVehicle.seguridad && activeVehicle.seguridad.length > 0
              ? activeVehicle.seguridad.slice(0, 4).join(' · ')
              : 'Cinturones inerciales de 3 puntos verificados antes de la entrega',
          xPct: 28,
          yPct: 44,
        },
      ];
    }
    if (cabinAngle === 'trunk') {
      return [
        {
          id: 'trunk-cap',
          title: 'Capacidad de Maletero',
          badge: activeVehicle.maletero || 'Según ficha',
          detail: showroomDetails.trunkSummary,
          xPct: 50,
          yPct: 54,
        },
        {
          id: 'trunk-care',
          title: 'Dimensiones y Auxilio',
          badge: activeVehicle.estado,
          detail: activeVehicle.dimensiones
            ? `Dimensiones: ${activeVehicle.dimensiones} · Rueda de auxilio y kit vial verificados en entrega`
            : 'Rueda de auxilio, gato y kit vial verificados en el acta de entrega',
          xPct: 72,
          yPct: 62,
        },
      ];
    }
    return [
      {
        id: 'cockpit',
        title: 'Volante Izq. y Tablero',
        badge: `${activeVehicle.kilometrajeActual.toLocaleString('es-PY')} km`,
        detail: `${showroomDetails.cockpitStyle} · ${showroomDetails.clusterLabel}`,
        xPct: 32,
        yPct: 46,
      },
      {
        id: 'transmission',
        title: 'Consola y Transmisión',
        badge: activeVehicle.combustible,
        detail: `${activeVehicle.transmision} · ${activeVehicle.motor}`,
        xPct: 51,
        yPct: 64,
      },
      {
        id: 'condition',
        title: 'Ficha y Mantenimiento',
        badge: activeVehicle.estado,
        detail: showroomDetails.conditionSummary,
        xPct: 74,
        yPct: 48,
      },
    ];
  }, [activeVehicle, cabinAngle, showroomDetails]);

  if (!activeVehicle || !showroomDetails) return null;

  const isWorkshop = activeVehicle.estado === 'En Taller';
  const cabinGallery = getVehicleCabinGallery(activeVehicle);
  const photoAudit = getVehiclePhotoAudit(activeVehicle);
  const provenance = getAngleProvenance(activeVehicle, cabinAngle);
  const activeCabinPhoto = cabinGallery[cabinAngle];

  const handleSelectCabinAngle = (angle: CabinAngle) => {
    setCabinAngle(angle);
    setCabinZoom(1.0);
    setCabinPan({ x: 0, y: 0 });
    setActiveHotspot(defaultHotspotFor(angle));
  };

  const currentIdx = safeVehicles.findIndex((v) => v.id === activeVehicle.id);
  const handleStepVehicle = (dir: -1 | 1) => {
    if (safeVehicles.length <= 1) return;
    const nextIdx = (currentIdx + dir + safeVehicles.length) % safeVehicles.length;
    setSelectedId(safeVehicles[nextIdx].id);
  };

  const selectedHotspot = cabinHotspots.find((h) => h.id === activeHotspot) || cabinHotspots[0];

  const clampCabinPan = (x: number, y: number, zoom: number) => {
    if (zoom <= 1.01) return { x: 0, y: 0 };
    const rect = cabinStageRef.current?.getBoundingClientRect();
    const maxW = rect ? Math.max(100, ((zoom - 1) * rect.width) / 2 + 60) : 300 * (zoom - 0.85);
    const maxH = rect ? Math.max(80, ((zoom - 1) * rect.height) / 2 + 60) : 200 * (zoom - 0.85);
    return {
      x: Math.max(-maxW, Math.min(maxW, x)),
      y: Math.max(-maxH, Math.min(maxH, y)),
    };
  };

  const applyCabinZoom = (nextZoomRaw: number) => {
    const nextZoom = Math.max(1.0, Math.min(3.2, Number(nextZoomRaw.toFixed(2))));
    setCabinZoom(nextZoom);
    setCabinPan((prev) => clampCabinPan(prev.x, prev.y, nextZoom));
  };

  const resetCabinZoom = () => {
    setCabinZoom(1.0);
    setCabinPan({ x: 0, y: 0 });
  };

  const handleCabinWheel = (e: React.WheelEvent) => {
    const delta = e.deltaY < 0 ? 0.22 : -0.22;
    applyCabinZoom(cabinZoom + delta);
  };

  const handleCabinPointerDown = (e: React.PointerEvent) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchRef.current = { dist, zoom: cabinZoom };
      dragRef.current.active = false;
      return;
    }
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: cabinPan.x,
      origY: cabinPan.y,
    };
  };

  const handleCabinPointerMove = (e: React.PointerEvent) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchRef.current.dist > 10) {
        const nextZoom = pinchRef.current.zoom * (dist / pinchRef.current.dist);
        applyCabinZoom(nextZoom);
      }
      return;
    }
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setCabinPan(clampCabinPan(dragRef.current.origX + dx, dragRef.current.origY + dy, cabinZoom));
  };

  const handleCabinPointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragRef.current.active = false;
    }
  };

  const angleTitle =
    cabinAngle === 'exterior'
      ? `Exterior · ${activeVehicle.color}`
      : cabinAngle === 'front'
      ? 'Cabina Frontal (Volante Izq.)'
      : cabinAngle === 'rear'
      ? activeVehicle.pasajeros >= 7
        ? '2da y 3ra Fila · 7 Plazas'
        : 'Parte de Atrás · Plazas Traseras'
      : 'Maletero / Baúl Abierto';

  const angles: { id: CabinAngle; label: string; thumb: string; verified: boolean }[] = [
    { id: 'exterior', label: 'Exterior', thumb: cabinGallery.exterior, verified: photoAudit.exterior },
    { id: 'front', label: 'Cabina Frontal', thumb: cabinGallery.front, verified: photoAudit.front },
    { id: 'rear', label: 'Parte de Atrás', thumb: cabinGallery.rear, verified: photoAudit.rear },
    { id: 'trunk', label: 'Maletero', thumb: cabinGallery.trunk, verified: photoAudit.trunk },
  ];

  const getFleetTabLabel = (v: Vehicle) => {
    const isDup = (duplicateNames.get(v.nombre.trim().toLowerCase()) || 0) > 1;
    if (!isDup) return v.nombre;
    const shortColor = (v.color || v.placa).split(' ')[0];
    return `${v.nombre} · ${shortColor}`;
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-[#0B0809] flex flex-col select-none animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={`Galería de ${activeVehicle.nombre} ${activeVehicle.color}`}
    >
      <div className="relative flex-1 w-full h-full overflow-hidden">
        {/* Full-Frame Interactive Multi-Angle Viewer (1.0x–3.2x Zoom & Pan) */}
        <div
          ref={cabinStageRef}
          onWheel={handleCabinWheel}
          onDoubleClick={() => (cabinZoom > 1.25 ? resetCabinZoom() : applyCabinZoom(2.1))}
          onPointerDown={handleCabinPointerDown}
          onPointerMove={handleCabinPointerMove}
          onPointerUp={handleCabinPointerUp}
          onPointerCancel={handleCabinPointerUp}
          onPointerLeave={handleCabinPointerUp}
          className="absolute inset-0 bg-[#120E10] overflow-hidden cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
        >
          <div
            className="w-full h-full relative transition-transform duration-100 ease-out flex items-center justify-center"
            style={{
              transform: `translate3d(${cabinPan.x}px, ${cabinPan.y}px, 0) scale(${cabinZoom})`,
              transformOrigin: 'center center',
            }}
          >
            <img
              src={activeCabinPhoto}
              alt={`${angleTitle} - ${activeVehicle.nombre} ${activeVehicle.color}`}
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-contain select-none"
            />

            {showHotspots &&
              cabinHotspots.map((spot) => {
                const isSelected = spot.id === activeHotspot;
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveHotspot(spot.id);
                    }}
                    style={{ left: `${spot.xPct}%`, top: `${spot.yPct}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl text-[11px] font-bold shadow-xl border transition-transform hover:scale-105 whitespace-nowrap flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#D4AF37] text-[#140F10] border-white'
                        : 'bg-[#140F11]/95 text-[#F7F2EB] border-[#D4AF37]/70 backdrop-blur-md'
                    }`}
                  >
                    <CheckCircle2 size={12} className={isSelected ? 'text-[#600010]' : 'text-[#D4AF37]'} />
                    <span>{spot.title}</span>
                  </button>
                );
              })}
          </div>
        </div>

        {/* Top-Left Compact High-Contrast Vehicle Identity + Fleet Switcher */}
        <div className="absolute top-4 left-4 right-4 sm:right-auto flex flex-col items-start gap-2 pointer-events-none z-10 max-w-[calc(100vw-2rem)] sm:max-w-md">
          <div className="pointer-events-auto bg-[#140F11]/95 backdrop-blur-md border border-[#D4AF37]/45 rounded-xl px-3.5 py-2.5 text-[#F7F2EB] flex items-center gap-3 shadow-2xl">
            {safeVehicles.length > 1 && (
              <button
                type="button"
                onClick={() => handleStepVehicle(-1)}
                aria-label="Vehículo anterior"
                className="p-1.5 rounded-lg bg-[#241B1E] hover:bg-[#600010] text-white transition-colors shrink-0"
              >
                <ChevronLeft size={16} />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                <span
                  className={`font-semibold inline-flex items-center gap-1 ${
                    provenance.isVerified ? 'text-emerald-400' : 'text-[#F0D372]'
                  }`}
                >
                  {provenance.isVerified ? <ShieldCheck size={12} /> : <Camera size={12} />}
                  {provenance.shortLabel}
                </span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span className="font-mono text-white/80">
                  {activeVehicle.placa} · {activeVehicle.color}
                </span>
              </div>
              <p className="text-sm sm:text-base font-bold luxury-title truncate text-white">
                {activeVehicle.nombre}
              </p>
              <p className="text-[11px] text-white/80 font-mono tabular-nums truncate">
                R$ {activeVehicle.precio.toFixed(0)}/día · {activeVehicle.pasajeros} plazas ·{' '}
                {activeVehicle.transmision.split(' ')[0]} · {activeVehicle.combustible}
              </p>
            </div>
            {safeVehicles.length > 1 && (
              <button
                type="button"
                onClick={() => handleStepVehicle(1)}
                aria-label="Siguiente vehículo"
                className="p-1.5 rounded-lg bg-[#241B1E] hover:bg-[#600010] text-white transition-colors shrink-0"
              >
                <ChevronRight size={16} />
              </button>
            )}
          </div>

          {/* Active Hotspot Spec Readout (Shown only when inspection pins are enabled) */}
          {showHotspots && selectedHotspot && (
            <div className="hidden sm:block pointer-events-auto bg-[#140F11]/95 backdrop-blur-md border border-[#D4AF37]/45 rounded-xl p-3.5 text-[#F7F2EB] shadow-2xl space-y-1 max-w-xs">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-[#F0D372]">{selectedHotspot.title}</span>
                <span className="text-[11px] font-mono text-white/80 whitespace-nowrap">
                  {selectedHotspot.badge}
                </span>
              </div>
              <p className="text-xs text-white/90 leading-relaxed">{selectedHotspot.detail}</p>
            </div>
          )}

          {provenance.colorMismatchNote && (
            <div className="hidden sm:flex pointer-events-auto bg-[#1D150E]/95 backdrop-blur-md border border-[#D4AF37]/50 rounded-xl px-3 py-2.5 text-[11px] text-[#F6E4AD] leading-relaxed items-start gap-2 shadow-xl max-w-xs">
              <Info size={14} className="text-[#D4AF37] shrink-0 mt-0.5" />
              <span>{provenance.colorMismatchNote}</span>
            </div>
          )}
        </div>

        {/* Top-Right Booking CTA & Close */}
        <div className="absolute top-4 right-4 flex flex-col items-end gap-2 z-10">
          <div className="flex items-center gap-2">
            {onSelectVehicleForBooking && (
              <button
                type="button"
                disabled={isWorkshop}
                onClick={() => onSelectVehicleForBooking(activeVehicle)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-xl transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                  isWorkshop
                    ? 'bg-[#241B1E] text-white/50 border border-white/15 cursor-not-allowed'
                    : 'bg-[#D4AF37] hover:bg-[#e3c04f] text-[#140F10]'
                }`}
              >
                {isWorkshop ? (
                  <>
                    <Clock size={14} /> En taller
                  </>
                ) : (
                  'Reservar esta unidad'
                )}
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar galería"
                className="p-2.5 rounded-xl bg-[#140F11]/95 backdrop-blur-md border border-white/25 text-white hover:bg-[#600010] transition-colors shadow-xl"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Compact Zoom & Optional Hotspot Pin Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 bg-[#140F11]/95 backdrop-blur-md border border-[#D4AF37]/35 rounded-xl p-1 shadow-xl"
          >
            <button
              type="button"
              onClick={() => applyCabinZoom(cabinZoom - 0.35)}
              disabled={cabinZoom <= 1.0}
              aria-label="Alejar"
              title="Alejar zoom"
              className="p-2 rounded-lg text-white hover:bg-[#600010] disabled:opacity-35 transition-colors"
            >
              <ZoomOut size={15} />
            </button>
            <span className="px-1.5 text-[11px] font-mono font-bold text-[#F0D372] tabular-nums min-w-[40px] text-center">
              {cabinZoom.toFixed(1)}x
            </span>
            <button
              type="button"
              onClick={() => applyCabinZoom(cabinZoom + 0.35)}
              disabled={cabinZoom >= 3.2}
              aria-label="Acercar"
              title="Acercar zoom"
              className="p-2 rounded-lg text-white hover:bg-[#600010] disabled:opacity-35 transition-colors"
            >
              <ZoomIn size={15} />
            </button>
            {cabinZoom > 1.02 && (
              <button
                type="button"
                onClick={resetCabinZoom}
                aria-label="Restablecer zoom 1x"
                title="Ver imagen completa (1x)"
                className="p-2 rounded-lg text-white/90 hover:bg-[#600010] hover:text-white transition-colors"
              >
                <RotateCcw size={14} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHotspots((prev) => !prev)}
              aria-label={showHotspots ? 'Ocultar etiquetas técnicas' : 'Mostrar etiquetas técnicas'}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border-l border-white/15 ml-0.5 transition-colors whitespace-nowrap ${
                showHotspots
                  ? 'bg-[#D4AF37] text-[#140F10]'
                  : 'text-white/90 hover:bg-[#600010] hover:text-white'
              }`}
            >
              {showHotspots ? <EyeOff size={13} /> : <Eye size={13} />}
              <span className="hidden sm:inline">Ficha</span>
            </button>
          </div>
        </div>

        {/* Bottom Center Collapsible Gallery Dock */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[95vw]">
          {dockCollapsed ? (
            <button
              type="button"
              onClick={() => setDockCollapsed(false)}
              className="px-4 py-2.5 rounded-xl bg-[#140F11]/95 backdrop-blur-md border border-[#D4AF37]/45 text-white text-xs font-semibold flex items-center gap-2 shadow-2xl hover:bg-[#241B1E] whitespace-nowrap"
            >
              <SlidersHorizontal size={14} className="text-[#D4AF37]" />
              {angleTitle} · Cambiar vista
            </button>
          ) : (
            <div className="bg-[#140F11]/95 backdrop-blur-md border border-[#D4AF37]/40 rounded-2xl p-2.5 sm:p-3 text-white shadow-2xl space-y-2 w-full sm:w-auto">
              {/* Row 1: 4-Angle Full-Frame Thumbnails */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {angles.map((ang) => {
                    const active = cabinAngle === ang.id;
                    return (
                      <button
                        key={ang.id}
                        type="button"
                        onClick={() => handleSelectCabinAngle(ang.id)}
                        className={`pr-3 pl-1.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#D4AF37] text-[#140F10] border-white/70'
                            : 'bg-[#22191C] text-white/90 border-white/15 hover:border-[#D4AF37]/50 hover:text-white'
                        }`}
                      >
                        <img
                          src={ang.thumb}
                          alt={ang.label}
                          referrerPolicy="no-referrer"
                          className="w-10 h-6 rounded-md object-cover shrink-0 bg-[#140F11]"
                        />
                        <span>{ang.label}</span>
                        {ang.verified && (
                          <ShieldCheck
                            size={12}
                            className={active ? 'text-[#140F10]' : 'text-emerald-400'}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setDockCollapsed(true)}
                  title="Ocultar barra para ver foto completa"
                  aria-label="Minimizar barra"
                  className="p-2 rounded-lg bg-[#22191C] border border-white/15 text-white/80 hover:text-white shrink-0"
                >
                  <ChevronDown size={14} />
                </button>
              </div>

              {/* Row 2: Quick Fleet Switcher + Zoom Hint */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1.5 border-t border-white/15">
                {safeVehicles.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {safeVehicles.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedId(v.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                          v.id === activeVehicle.id
                            ? 'bg-[#600010] text-[#F0D372] border border-[#D4AF37]/65'
                            : 'bg-[#22191C] text-white/80 hover:text-white'
                        }`}
                      >
                        {getFleetTabLabel(v)}
                      </button>
                    ))}
                  </div>
                )}

                <span className="hidden md:inline text-[11px] text-white/65 whitespace-nowrap">
                  Doble clic, rueda o pellizco para zoom hasta 3.2x · {photoAudit.verifiedCount}/4 fotos reales
                </span>
              </div>

              {/* Row 3: Honest Provenance Line */}
              <p className="text-[10.5px] text-white/75 leading-snug border-t border-white/15 pt-1.5 max-w-3xl">
                {provenance.isVerified ? (
                  <span className="text-emerald-300">{provenance.detailNote}</span>
                ) : (
                  <>
                    <span className="text-[#F0D372] font-semibold">Aviso referencial:</span>{' '}
                    {provenance.colorMismatchNote || provenance.detailNote}
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
