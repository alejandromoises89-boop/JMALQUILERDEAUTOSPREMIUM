import React, { useState } from 'react';
import { Camera, Car, Check, Info, Plus, RotateCcw, Save, Shield, ShieldCheck, Upload, X } from 'lucide-react';
import { Vehicle, VehicleStatus, VehicleStatusMode } from '../types';
import {
  getVehicleCabinGallery,
  getVehicleExteriorPhoto,
  getVehicleImagePresets,
  getVehicleInteriorPresets,
  getVehiclePhotoAudit,
  getVehicleRearPresets,
  getVehicleTrunkPresets,
} from '../utils/vehicleImages';
import { SmartVehicleImage } from './SmartVehicleImage';

interface VehicleEditorModalProps {
  initialVehicle?: Vehicle | null;
  onSave: (vehicle: Vehicle) => Promise<void>;
  onClose: () => void;
}

const COLOR_OPTIONS = [
  { name: 'Blanco Marfil', hex: '#F2EEE6' },
  { name: 'Negro Obsidiana', hex: '#181A1F' },
  { name: 'Gris Platino', hex: '#6E737B' },
  { name: 'Plata Metálico', hex: '#C2C7CE' },
  { name: 'Bordó Ejecutivo', hex: '#600010' },
  { name: 'Rojo Carmesí', hex: '#A81822' },
  { name: 'Azul Marino', hex: '#1E3F6E' },
  { name: 'Dorado Champagne', hex: '#BCA574' },
];

const SAFETY_SUGGESTIONS = [
  'Frenos ABS + EBD',
  '6 Airbags',
  'Control de Estabilidad (ESP)',
  'Cámara de Reversa HD',
  'Sensores de Estacionamiento',
  'Anclajes ISOFIX',
  'Control Crucero',
  'Apple CarPlay / Android Auto',
  'Asistente en Pendientes (HAC)',
  'Rastreo Satelital GPS 24/7',
];

const TYPE_TEMPLATES: {
  id: string;
  label: string;
  defaults: Partial<Vehicle>;
}[] = [
  {
    id: 'suv',
    label: 'SUV Ejecutiva',
    defaults: {
      pasajeros: 5,
      precio: 270,
      motor: '2.0 Turbo / CRDi',
      transmision: 'Automática 6 Vel.',
      combustible: 'Nafta',
      traccion: '4x2 Delantera',
      consumo: 'Ciudad: 10 km/l | Ruta: 14 km/l',
      potencia: '175 CV',
      tanque: '58 Litros',
      maletero: '540 Litros',
      dimensiones: '4.45m (L) x 1.84m (A) x 1.66m (H)',
      img: '/vehicles/tucson-ext.jpg',
      interiorImg: undefined,
      rearImg: undefined,
      trunkImg: undefined,
    },
  },
  {
    id: 'sedan',
    label: 'Sedán Ejecutivo',
    defaults: {
      pasajeros: 5,
      precio: 220,
      motor: '1.8 / 2.0 VVT-i',
      transmision: 'Automática CVT',
      combustible: 'Nafta',
      traccion: 'Delantera (FWD)',
      consumo: 'Ciudad: 12 km/l | Ruta: 16 km/l',
      potencia: '140 CV',
      tanque: '50 Litros',
      maletero: '470 Litros',
      dimensiones: '4.62m (L) x 1.78m (A) x 1.45m (H)',
      img: '/vehicles/vitz-ext.jpg',
      interiorImg: undefined,
      rearImg: undefined,
      trunkImg: undefined,
    },
  },
  {
    id: 'compact',
    label: 'Compacto Urbano',
    defaults: {
      pasajeros: 5,
      precio: 195,
      motor: '1.3 Dual VVT-i',
      transmision: 'Automática CVT',
      combustible: 'Nafta',
      traccion: 'Delantera',
      consumo: 'Ciudad: 14 km/l | Ruta: 18 km/l',
      potencia: '99 CV',
      tanque: '42 Litros',
      maletero: '286 Litros',
      dimensiones: '3.90m (L) x 1.69m (A) x 1.50m (H)',
      img: '/vehicles/vitz-ext.jpg',
      interiorImg: undefined,
      rearImg: undefined,
      trunkImg: undefined,
    },
  },
  {
    id: 'van',
    label: 'Van / Familiar 7+ Pax',
    defaults: {
      pasajeros: 7,
      precio: 255,
      motor: '2.0 Valvematic',
      transmision: 'Automática CVT 7 Vel.',
      combustible: 'Nafta',
      traccion: 'Delantera',
      consumo: 'Ciudad: 9 km/l | Ruta: 13 km/l',
      potencia: '158 CV',
      tanque: '60 Litros',
      maletero: 'Modulable (3ra fila abatible)',
      dimensiones: '4.60m (L) x 1.72m (A) x 1.85m (H)',
      img: '/vehicles/voxy-ext.jpg',
      interiorImg: undefined,
      rearImg: undefined,
      trunkImg: undefined,
    },
  },
  {
    id: 'pickup',
    label: 'Pickup 4x4',
    defaults: {
      pasajeros: 5,
      precio: 340,
      motor: '2.8 Turbo Diesel',
      transmision: 'Automática 6 Vel.',
      combustible: 'Diesel',
      traccion: '4x4 Integral con Reductora',
      consumo: 'Ciudad: 9 km/l | Ruta: 12 km/l',
      potencia: '204 CV / 500 Nm',
      tanque: '80 Litros',
      maletero: 'Caja abierta 1.000 kg',
      dimensiones: '5.32m (L) x 1.85m (A) x 1.81m (H)',
      img: '/vehicles/tucson-ext.jpg',
      interiorImg: undefined,
      rearImg: undefined,
      trunkImg: undefined,
    },
  },
  {
    id: 'sport',
    label: 'Hatchback Negro / Sport',
    defaults: {
      pasajeros: 5,
      precio: 195,
      motor: '1.3 / 1.5 VVT-i',
      transmision: 'Automática CVT',
      combustible: 'Nafta',
      traccion: 'Delantera',
      consumo: 'Ciudad: 13 km/l | Ruta: 17 km/l',
      potencia: '99 CV',
      tanque: '42 Litros',
      maletero: '286 Litros',
      dimensiones: '3.88m (L) x 1.69m (A) x 1.50m (H)',
      img: '/vehicles/vitz-black-ext.jpg',
      interiorImg: undefined,
      rearImg: undefined,
      trunkImg: undefined,
    },
  },
];

function createInitialDraft(initialVehicle?: Vehicle | null): Vehicle {
  if (initialVehicle) {
    return {
      ...initialVehicle,
      seguridad: Array.isArray(initialVehicle.seguridad) ? [...initialVehicle.seguridad] : [],
      statusMode: initialVehicle.statusMode || 'auto',
    };
  }
  const tpl = TYPE_TEMPLATES[0].defaults;
  return {
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `veh_${Date.now()}`,
    nombre: '',
    precio: Number(tpl.precio || 240),
    img: String(tpl.img || '/vehicles/tucson-ext.jpg'),
    estado: 'Disponible',
    statusMode: 'auto',
    placa: '',
    color: 'Blanco Marfil',
    transmision: String(tpl.transmision || 'Automática'),
    pasajeros: Number(tpl.pasajeros || 5),
    consumo: String(tpl.consumo || 'Ciudad: 10 km/l | Ruta: 14 km/l'),
    motor: String(tpl.motor || '2.0L'),
    combustible: String(tpl.combustible || 'Nafta'),
    traccion: String(tpl.traccion || '4x2 Delantera'),
    potencia: tpl.potencia || '',
    tanque: tpl.tanque || '',
    maletero: tpl.maletero || '',
    dimensiones: tpl.dimensiones || '',
    seguridad: ['Frenos ABS + EBD', 'Airbags', 'Control de Estabilidad (ESP)', 'Rastreo Satelital GPS 24/7'],
    kilometrajeActual: 45000,
    proximoServiceKm: 50000,
    proximoMantenimiento: '',
    vencimientoSeguro: '',
    vencimientoHabilitacion: '',
    vencimientoCartaVerde: '',
    vencimientoCuota: '',
    notasMecanicas: '',
  };
}

export const VehicleEditorModal: React.FC<VehicleEditorModalProps> = ({
  initialVehicle,
  onSave,
  onClose,
}) => {
  const isEditing = Boolean(initialVehicle);
  const [draft, setDraft] = useState<Vehicle>(() => createInitialDraft(initialVehicle));
  const [cabinTab, setCabinTab] = useState<'front' | 'rear' | 'trunk'>('front');
  const [safetyInput, setSafetyInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const presets = getVehicleImagePresets();
  const interiorPresets = getVehicleInteriorPresets();
  const rearPresets = getVehicleRearPresets();
  const trunkPresets = getVehicleTrunkPresets();
  const cabinGallery = getVehicleCabinGallery(draft);
  const photoAudit = getVehiclePhotoAudit(draft);

  const patch = (next: Partial<Vehicle>) => {
    setDraft((prev) => ({ ...prev, ...next }));
  };

  const applyTemplate = (tplId: string) => {
    const found = TYPE_TEMPLATES.find((t) => t.id === tplId);
    if (!found) return;
    setDraft((prev) => ({
      ...prev,
      ...found.defaults,
      nombre: prev.nombre,
      placa: prev.placa,
      color: prev.color,
    }));
  };

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'img' | 'interiorImg' | 'rearImg' | 'trunkImg'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = field === 'img' ? 960 : 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const isPng =
            field === 'img' && (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png'));
          const dataUrl = canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.85);
          patch({ [field]: dataUrl });
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const toggleSafetyTag = (tag: string) => {
    const list = draft.seguridad || [];
    if (list.includes(tag)) {
      patch({ seguridad: list.filter((item) => item !== tag) });
    } else {
      patch({ seguridad: [...list, tag] });
    }
  };

  const addCustomSafety = () => {
    const clean = safetyInput.trim();
    if (!clean) return;
    const list = draft.seguridad || [];
    if (!list.includes(clean)) {
      patch({ seguridad: [...list, clean] });
    }
    setSafetyInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!draft.nombre.trim()) {
      setError('Ingresa el nombre o modelo del vehículo (ej: Toyota Corolla 2023).');
      return;
    }
    if (!draft.placa.trim()) {
      setError('Ingresa la placa/chapa única del vehículo.');
      return;
    }
    if (!draft.precio || draft.precio <= 0) {
      setError('La tarifa diaria en R$ debe ser mayor a 0.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        ...draft,
        nombre: draft.nombre.trim(),
        placa: draft.placa.trim().toUpperCase(),
        color: draft.color.trim() || 'Blanco',
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar el vehículo.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37] dark:[color-scheme:dark]';

  return (
    <div className="fixed inset-0 z-[95] bg-black/70 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#151012] text-[#181214] dark:text-[#F7F2EB] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-fadeIn">
        {/* Header */}
        <div className="px-6 py-4 bg-[#600010] dark:bg-[#1B1316] dark:border-b dark:border-[#D4AF37]/25 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/15 dark:bg-[#D4AF37]/15 flex items-center justify-center text-[#D4AF37]">
              <Car size={18} />
            </div>
            <div>
              <h3 className="text-lg font-bold luxury-title">
                {isEditing ? `Editar Ficha: ${initialVehicle?.nombre}` : 'Agregar Nuevo Vehículo a la Flota'}
              </h3>
              <p className="text-[11px] text-white/75 dark:text-[#C7BCB8]">
                Completa datos comerciales, sube fotos reales de la unidad (para reemplazar referencias), ficha técnica y vencimientos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-800 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Quick Body-Style Template Selector when Creating */}
          {!isEditing && (
            <div className="bg-[#FAF8F6] dark:bg-[#120D0F] border border-[#E8E1DC] dark:border-[#2D2326] rounded-xl p-4 space-y-2.5">
              <p className="text-xs font-bold text-[#181214] dark:text-[#F7F2EB]">
                Plantilla rápida según tipo de vehículo (opcional, editable abajo):
              </p>
              <div className="flex flex-wrap gap-2">
                {TYPE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.id)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1C1518] border border-[#DFD6D0] dark:border-[#362B2E] text-[#181214] dark:text-[#E5DCD9] hover:border-[#600010] dark:hover:border-[#D4AF37] hover:text-[#600010] dark:hover:text-[#D4AF37] text-xs font-semibold transition-colors"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1. Identity, Pricing & Photo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-[#F6F3EE] dark:bg-[#110C0E] border border-[#E5DDD8] dark:border-[#2D2326] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div
                className={`p-2.5 rounded-lg border text-[11px] leading-snug flex items-start gap-2 ${
                  photoAudit.allVerified
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/55 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-[#231B10] border-amber-200 dark:border-[#D4AF37]/35 text-amber-900 dark:text-[#F1DC9E]'
                }`}
              >
                {photoAudit.allVerified ? (
                  <ShieldCheck size={14} className="shrink-0 mt-0.5" />
                ) : (
                  <Info size={14} className="shrink-0 mt-0.5" />
                )}
                <span>
                  <strong>
                    {photoAudit.verifiedCount}/4 fotos reales cargadas.
                  </strong>{' '}
                  {photoAudit.allVerified
                    ? 'Todas las vistas muestran fotografías reales verificadas de esta unidad.'
                    : 'Las vistas sin foto propia se muestran automáticamente como “Imagen referencial” para protegerte de reclamos. Sube fotos reales desde tu teléfono.'}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-[#D9CFD2]">
                <span className="inline-flex items-center gap-1.5">
                  Exterior
                  <span
                    className={`text-[10px] font-medium ${
                      photoAudit.exterior
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-[#E7C96B]'
                    }`}
                  >
                    ({photoAudit.exterior ? 'Foto real' : 'Referencia'})
                  </span>
                </span>
                <span className="font-mono text-[11px] text-neutral-500 dark:text-[#9A8E91]">{draft.placa || 'SIN PLACA'}</span>
              </div>
              <div className="w-full aspect-[16/10] rounded-lg overflow-hidden border border-[#DFD6D0] dark:border-[#32272B] bg-[#E8E5E0] dark:bg-[#191315]">
                <SmartVehicleImage
                  src={getVehicleExteriorPhoto(draft)}
                  alt={draft.nombre || 'Nuevo vehículo'}
                  vehicleId={draft.id}
                  vehicleName={draft.nombre || 'Nuevo'}
                  vehicleColor={draft.color}
                  className="w-full h-full object-cover object-center"
                />
              </div>

              <div className="space-y-2 text-xs">
                <label className="block font-medium text-neutral-600 dark:text-[#BFB4B0]">URL de imagen o silueta</label>
                <input
                  type="text"
                  value={draft.img}
                  onChange={(e) => patch({ img: e.target.value })}
                  placeholder="https://... o /vehicles/tucson.png"
                  className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#181215] text-[#181214] dark:text-[#F7F2EB] text-xs font-mono"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="px-3 py-1.5 rounded-lg bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-[11px] font-semibold cursor-pointer hover:bg-[#42000B] dark:hover:bg-[#e2c258] inline-flex items-center gap-1.5">
                    <Upload size={12} /> Subir exterior
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, 'img')}
                      className="hidden"
                    />
                  </label>
                  {presets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => patch({ img: p.url })}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-[#1C1518] border border-[#DFD6D0] dark:border-[#362B2E] text-neutral-700 dark:text-[#E5DCD9] text-[11px] hover:border-[#600010] dark:hover:border-[#D4AF37]"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Interior & Trunk 3-Angle photo selector / uploader */}
              <div className="pt-3 mt-1 border-t border-[#E4DCD6] dark:border-[#2C2225] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 font-semibold text-neutral-700 dark:text-[#D9CFD2]">
                  <span className="inline-flex items-center gap-1.5">
                    <Camera size={13} className="text-[#600010] dark:text-[#D4AF37]" /> Cabina y Maletero (Volante Izq.)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patch(
                        cabinTab === 'front'
                          ? { interiorImg: undefined }
                          : cabinTab === 'rear'
                          ? { rearImg: undefined }
                          : { trunkImg: undefined }
                      )
                    }
                    title="Restaurar imagen referencial automática según modelo"
                    className="inline-flex items-center gap-1 text-[11px] text-[#600010] dark:text-[#D4AF37] hover:underline font-semibold"
                  >
                    <RotateCcw size={11} /> Ref. Auto
                  </button>
                </div>

                {/* 3-Tab Switcher */}
                <div className="grid grid-cols-3 gap-1 bg-white dark:bg-[#181215] p-1 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E]">
                  {(
                    [
                      { id: 'front', label: 'Frontal Izq.', verified: photoAudit.front },
                      { id: 'rear', label: 'Parte Atrás', verified: photoAudit.rear },
                      { id: 'trunk', label: 'Maletero', verified: photoAudit.trunk },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCabinTab(t.id)}
                      className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                        cabinTab === t.id
                          ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]'
                          : 'text-neutral-600 dark:text-[#BDB2B5] hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{t.label}</span>
                      {t.verified && <Check size={10} />}
                    </button>
                  ))}
                </div>

                <div className="h-28 rounded-lg overflow-hidden border border-[#DFD6D0] dark:border-[#362B2E] bg-[#181214]">
                  <img
                    src={
                      cabinTab === 'rear'
                        ? cabinGallery.rear
                        : cabinTab === 'trunk'
                        ? cabinGallery.trunk
                        : cabinGallery.front
                    }
                    alt={`Vista ${cabinTab} ${draft.nombre || 'vehículo'}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                {(() => {
                  const field: 'interiorImg' | 'rearImg' | 'trunkImg' =
                    cabinTab === 'rear'
                      ? 'rearImg'
                      : cabinTab === 'trunk'
                      ? 'trunkImg'
                      : 'interiorImg';
                  const activePresets =
                    cabinTab === 'rear'
                      ? rearPresets
                      : cabinTab === 'trunk'
                      ? trunkPresets
                      : interiorPresets;
                  const val =
                    cabinTab === 'rear'
                      ? draft.rearImg || ''
                      : cabinTab === 'trunk'
                      ? draft.trunkImg || ''
                      : draft.interiorImg || '';

                  return (
                    <>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => patch({ [field]: e.target.value || undefined })}
                        placeholder="Automática Paraguay según modelo o pega URL / sube foto..."
                        className="w-full px-2.5 py-2 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#181215] text-[#181214] dark:text-[#F7F2EB] text-xs font-mono"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="px-3 py-1.5 rounded-lg bg-[#181214] dark:bg-[#D4AF37]/20 dark:border dark:border-[#D4AF37]/50 text-[#D4AF37] text-[11px] font-semibold cursor-pointer hover:bg-[#600010] hover:text-white dark:hover:bg-[#D4AF37] dark:hover:text-[#140F10] inline-flex items-center gap-1.5">
                          <Upload size={12} /> Subir {cabinTab === 'front' ? 'frontal' : cabinTab === 'rear' ? 'trasera' : 'maletero'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleImageUpload(e, field)}
                            className="hidden"
                          />
                        </label>
                        {activePresets.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => patch({ [field]: p.url })}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-[#1C1518] border border-[#DFD6D0] dark:border-[#362B2E] text-neutral-700 dark:text-[#E5DCD9] text-[11px] hover:border-[#600010] dark:hover:border-[#D4AF37]"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1">
                  Marca, Modelo y Año *
                </label>
                <input
                  type="text"
                  required
                  value={draft.nombre}
                  onChange={(e) => patch({ nombre: e.target.value })}
                  placeholder="Ej: Toyota Hilux SRV 2024 o Kia Sportage 2022"
                  className={`${inputCls} py-2.5 text-sm font-semibold`}
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1">Placa / Chapa *</label>
                <input
                  type="text"
                  required
                  value={draft.placa}
                  onChange={(e) => patch({ placa: e.target.value.toUpperCase() })}
                  placeholder="Ej: AAZZ901"
                  className={`${inputCls} py-2.5 font-mono uppercase`}
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1">Tarifa Diaria (R$) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={draft.precio}
                  onChange={(e) => patch({ precio: Number(e.target.value) })}
                  className={`${inputCls} py-2.5 font-mono font-bold`}
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1">Pasajeros (Plazas)</label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => patch({ pasajeros: 5 })}
                    className={`px-3 py-2 rounded-xl border font-semibold ${
                      draft.pasajeros === 5
                        ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] border-[#600010] dark:border-[#D4AF37]'
                        : 'bg-white dark:bg-[#1C1518] border-[#DFD6D0] dark:border-[#362B2E] text-[#181214] dark:text-[#E5DCD9]'
                    }`}
                  >
                    5
                  </button>
                  <button
                    type="button"
                    onClick={() => patch({ pasajeros: 7 })}
                    className={`px-3 py-2 rounded-xl border font-semibold ${
                      draft.pasajeros === 7
                        ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] border-[#600010] dark:border-[#D4AF37]'
                        : 'bg-white dark:bg-[#1C1518] border-[#DFD6D0] dark:border-[#362B2E] text-[#181214] dark:text-[#E5DCD9]'
                    }`}
                  >
                    7
                  </button>
                  <input
                    type="number"
                    min={2}
                    max={15}
                    value={draft.pasajeros}
                    onChange={(e) => patch({ pasajeros: Number(e.target.value || 5) })}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1">
                  Estado Operativo ({draft.statusMode === 'manual' ? 'Manual' : 'Automático'})
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={draft.estado}
                    onChange={(e) => {
                      const nextEstado = e.target.value as VehicleStatus;
                      patch({
                        estado: nextEstado,
                        statusMode: nextEstado === 'En Taller' || nextEstado === 'Alquilado' ? 'manual' : draft.statusMode,
                      });
                    }}
                    className={`${inputCls} px-2.5 py-2.5 font-semibold`}
                  >
                    <option value="Disponible">Disponible</option>
                    <option value="Alquilado">Alquilado</option>
                    <option value="En Taller">En Taller</option>
                  </select>
                  <select
                    value={draft.statusMode || 'auto'}
                    onChange={(e) => patch({ statusMode: e.target.value as VehicleStatusMode })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-[#FAF8F6] dark:bg-[#1A1416] text-[#181214] dark:text-[#F7F2EB] font-semibold"
                  >
                    <option value="auto">Auto (Según reservas)</option>
                    <option value="manual">Manual fijo</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1">
                  Color exterior
                </label>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => patch({ color: c.name })}
                      title={c.name}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                        draft.color.toLowerCase() === c.name.toLowerCase()
                          ? 'border-[#600010] dark:border-[#D4AF37] bg-[#FAF8F6] dark:bg-[#231A1D] text-[#181214] dark:text-[#F3D87B] font-bold'
                          : 'border-[#E5DDD8] dark:border-[#362B2E] bg-white dark:bg-[#181215] text-neutral-700 dark:text-[#D4C9C5]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/20 dark:border-white/25"
                        style={{ backgroundColor: c.hex }}
                      />
                      {c.name}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={draft.color}
                  onChange={(e) => patch({ color: e.target.value })}
                  placeholder="Ej: Blanco Marfil, Rojo Rubí, Gris Grafito..."
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* 2. Technical Specifications */}
          <div className="border-t border-[#EBE4E0] dark:border-[#2C2225] pt-5 space-y-3">
            <h4 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">Especificaciones Técnicas</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Motorización</label>
                <input
                  type="text"
                  value={draft.motor}
                  onChange={(e) => patch({ motor: e.target.value })}
                  placeholder="Ej: 2.0 CRDi VGT (Diesel)"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Transmisión</label>
                <input
                  type="text"
                  value={draft.transmision}
                  onChange={(e) => patch({ transmision: e.target.value })}
                  placeholder="Ej: Automática H-Matic 6 Vel."
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Combustible</label>
                <select
                  value={draft.combustible}
                  onChange={(e) => patch({ combustible: e.target.value })}
                  className={inputCls}
                >
                  <option value="Nafta">Nafta</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Flex (Nafta/Etanol)">Flex (Nafta/Etanol)</option>
                  <option value="Híbrido">Híbrido</option>
                  <option value="Eléctrico">Eléctrico</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Tracción</label>
                <input
                  type="text"
                  value={draft.traccion}
                  onChange={(e) => patch({ traccion: e.target.value })}
                  placeholder="Ej: 4x2 Delantera / 4x4 AWD"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Consumo</label>
                <input
                  type="text"
                  value={draft.consumo}
                  onChange={(e) => patch({ consumo: e.target.value })}
                  placeholder="Ciudad: 10 km/l | Ruta: 14 km/l"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Potencia / Torque</label>
                <input
                  type="text"
                  value={draft.potencia || ''}
                  onChange={(e) => patch({ potencia: e.target.value })}
                  placeholder="Ej: 184 CV @ 4000 rpm"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Tanque</label>
                <input
                  type="text"
                  value={draft.tanque || ''}
                  onChange={(e) => patch({ tanque: e.target.value })}
                  placeholder="Ej: 58 Litros"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Maletero / Carga</label>
                <input
                  type="text"
                  value={draft.maletero || ''}
                  onChange={(e) => patch({ maletero: e.target.value })}
                  placeholder="Ej: 591 Litros"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Dimensiones</label>
                <input
                  type="text"
                  value={draft.dimensiones || ''}
                  onChange={(e) => patch({ dimensiones: e.target.value })}
                  placeholder="4.41m (L) x 1.82m (A) x 1.65m (H)"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* 3. Safety Features */}
          <div className="border-t border-[#EBE4E0] dark:border-[#2C2225] pt-5 space-y-3 text-xs">
            <h4 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB] flex items-center gap-1.5">
              <Shield size={15} className="text-[#600010] dark:text-[#D4AF37]" /> Equipamiento de Seguridad y Confort
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {SAFETY_SUGGESTIONS.map((tag) => {
                const active = (draft.seguridad || []).includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleSafetyTag(tag)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1 transition-colors ${
                      active
                        ? 'bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] border-[#600010] dark:border-[#D4AF37]'
                        : 'bg-[#FAF8F6] dark:bg-[#1C1518] text-neutral-700 dark:text-[#D4C9C5] border-[#DFD6D0] dark:border-[#362B2E] hover:border-[#600010] dark:hover:border-[#D4AF37]'
                    }`}
                  >
                    {active && <Check size={11} />}
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={safetyInput}
                onChange={(e) => setSafetyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomSafety();
                  }
                }}
                placeholder="Agregar otro equipamiento (ej: Techo Panorámico, Asientos en Cuero)..."
                className="flex-1 px-3 py-2 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB]"
              />
              <button
                type="button"
                onClick={addCustomSafety}
                className="px-3.5 py-2 rounded-xl bg-[#F6F3EE] dark:bg-[#22191C] border border-[#DFD6D0] dark:border-[#362B2E] text-[#181214] dark:text-[#F5EFE6] font-semibold hover:bg-[#EDE5DD] dark:hover:bg-[#2C2125] inline-flex items-center gap-1"
              >
                <Plus size={14} /> Añadir
              </button>
            </div>

            {(draft.seguridad || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(draft.seguridad || []).map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F6F3EE] dark:bg-[#1C1518] text-neutral-800 dark:text-[#E5DCD9] border border-[#E5DDD8] dark:border-[#362B2E]"
                  >
                    {item}
                    <button
                      type="button"
                      onClick={() => toggleSafetyTag(item)}
                      className="text-neutral-400 hover:text-red-700 dark:hover:text-red-400"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 4. Odometer & Legal Expirations */}
          <div className="border-t border-[#EBE4E0] dark:border-[#2C2225] pt-5 space-y-3 text-xs">
            <h4 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">Control de Odómetro, Service y Documentación</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Odómetro Actual (km)</label>
                <input
                  type="number"
                  min={0}
                  value={draft.kilometrajeActual}
                  onChange={(e) => patch({ kilometrajeActual: Number(e.target.value || 0) })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Próximo Service (km)</label>
                <input
                  type="number"
                  min={0}
                  value={draft.proximoServiceKm}
                  onChange={(e) => patch({ proximoServiceKm: Number(e.target.value || 0) })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Próx. Mantenimiento (Fecha)</label>
                <input
                  type="date"
                  value={draft.proximoMantenimiento || ''}
                  onChange={(e) => patch({ proximoMantenimiento: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Vencimiento Seguro</label>
                <input
                  type="date"
                  value={draft.vencimientoSeguro || ''}
                  onChange={(e) => patch({ vencimientoSeguro: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Habilitación Municipal</label>
                <input
                  type="date"
                  value={draft.vencimientoHabilitacion || ''}
                  onChange={(e) => patch({ vencimientoHabilitacion: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Carta Verde MERCOSUR</label>
                <input
                  type="date"
                  value={draft.vencimientoCartaVerde || ''}
                  onChange={(e) => patch({ vencimientoCartaVerde: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Vencimiento Cuota / Leasing</label>
                <input
                  type="date"
                  value={draft.vencimientoCuota || ''}
                  onChange={(e) => patch({ vencimientoCuota: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-neutral-600 dark:text-[#BFB4B0] mb-1">Notas Mecánicas / Particularidades</label>
                <input
                  type="text"
                  value={draft.notasMecanicas || ''}
                  onChange={(e) => patch({ notasMecanicas: e.target.value })}
                  placeholder="Ej: Cubiertas nuevas Michelín, batería cambiada en..."
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-[#EBE4E0] dark:border-[#2C2225] flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] text-xs font-semibold text-neutral-700 dark:text-[#E5DCD9] hover:bg-[#F6F3EE] dark:hover:bg-[#22191C]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] text-xs font-semibold hover:bg-[#42000B] dark:hover:bg-[#e2c258] inline-flex items-center gap-2 disabled:opacity-60"
            >
              <Save size={15} />
              {saving ? 'Guardando unidad...' : isEditing ? 'Guardar Cambios' : 'Registrar Vehículo en Flota'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
