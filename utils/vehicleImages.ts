import { Vehicle } from '../types';
import tucsonExtWhiteImg from '../src/assets/images/tucson_2012_ext_white_1797006124061.jpg';
import tucsonLhdCabinImg from '../src/assets/images/tucson_lhd_cabin_1796939110188.jpg';
import tucsonRearWhiteImg from '../src/assets/images/tucson_2012_rear_white_1797005543345.jpg';
import tucsonTrunkWhiteImg from '../src/assets/images/tucson_2012_trunk_white_1797005545499.jpg';
import vitzExtWhiteImg from '../src/assets/images/vitz_2012_ext_white_1797006126377.jpg';
import vitzExtBlackImg from '../src/assets/images/vitz_2012_ext_black_1797006129142.jpg';
import vitzLhdCabinImg from '../src/assets/images/vitz_lhd_cabin_1796939110814.jpg';
import vitzRearWhiteImg from '../src/assets/images/vitz_2012_rear_white_1797005548235.jpg';
import vitzRearBlackImg from '../src/assets/images/vitz_2012_rear_black_1797006131629.jpg';
import vitzTrunkWhiteImg from '../src/assets/images/vitz_2012_trunk_hatch_1797005552363.jpg';
import vitzTrunkBlackImg from '../src/assets/images/vitz_2012_trunk_black_1797006134495.jpg';
import voxyExtGrayImg from '../src/assets/images/voxy_2011_ext_gray_1797006134285.jpg';
import voxyLhdCabinImg from '../src/assets/images/voxy_2011_cabin_lhd_1797005554770.jpg';
import voxyTrunkGrayImg from '../src/assets/images/voxy_2011_trunk_gray_1797005554324.jpg';

export type VehiclePhotoAngle = 'exterior' | 'front' | 'rear' | 'trunk';

export interface VehicleImagePreset {
  id: string;
  label: string;
  category: string;
  url: string;
}

export interface VehicleCabinGallery {
  exterior: string;
  front: string;
  rear: string;
  trunk: string;
}

export interface VehiclePhotoAudit {
  exterior: boolean;
  front: boolean;
  rear: boolean;
  trunk: boolean;
  verifiedCount: number;
  totalCount: number;
  allVerified: boolean;
  hasAnyVerified: boolean;
}

export interface AngleProvenance {
  isVerified: boolean;
  isExactModelPreset: boolean;
  shortLabel: string;
  detailNote: string;
  colorMismatchNote?: string;
}

const LEGACY_STOCK_PATTERNS = [
  'i.ibb.co/rGJHxvbm/Tucson-sin-fondo',
  'i.ibb.co/Y7ZHY8kX/pngegg',
  'i.ibb.co/rKFwJNZg/2014-toyota-yaris',
  'i.ibb.co/VpSpSJ9Q/voxy',
  'vehicles/tucson.png',
  'vehicles/vitz.png',
  'vehicles/vitz-rs.png',
  'vehicles/voxy.png',
  'vehicles/tucson-ext.jpg',
  'vehicles/vitz-ext.jpg',
  'vehicles/vitz-black-ext.jpg',
  'vehicles/voxy-ext.jpg',
  'vehicles/tucson-interior.jpg',
  'vehicles/vitz-interior.jpg',
  'vehicles/vitz-rs-interior.jpg',
  'vehicles/voxy-interior.jpg',
  'vehicles/voxy-rear-7pax.jpg',
];

const BUNDLED_REFERENCE_URLS = new Set<string>([
  tucsonExtWhiteImg,
  tucsonLhdCabinImg,
  tucsonRearWhiteImg,
  tucsonTrunkWhiteImg,
  vitzExtWhiteImg,
  vitzExtBlackImg,
  vitzLhdCabinImg,
  vitzRearWhiteImg,
  vitzRearBlackImg,
  vitzTrunkWhiteImg,
  vitzTrunkBlackImg,
  voxyExtGrayImg,
  voxyLhdCabinImg,
  voxyTrunkGrayImg,
]);

function isSafeClientImageUrl(raw?: string): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (
    s.startsWith('/') ||
    s.startsWith('./') ||
    s.startsWith('https://') ||
    s.startsWith('http://') ||
    /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(s)
  ) {
    return s;
  }
  return null;
}

export function isStockReferenceUrl(raw?: string): boolean {
  const clean = isSafeClientImageUrl(raw);
  if (!clean) return true;
  if (BUNDLED_REFERENCE_URLS.has(clean)) return true;
  if (/^data:image\//i.test(clean)) return false;
  const lower = clean.toLowerCase();
  return LEGACY_STOCK_PATTERNS.some((pattern) => lower.includes(pattern.toLowerCase()));
}

function getBase(): string {
  return import.meta.env.BASE_URL || './';
}

function isWhiteColor(color?: string): boolean {
  return /blanc|white|marfil|ivory|perla|pearl/i.test(String(color || ''));
}

function isBlackColor(color?: string): boolean {
  return /negr|black|obsidiana|oscuro/i.test(String(color || ''));
}

function isGrayColor(color?: string): boolean {
  return /gris|plata|silver|platino|gray|grey|grafito/i.test(String(color || ''));
}

export function getVehicleImagePresets(): VehicleImagePreset[] {
  return [
    {
      id: 'tucson',
      label: 'Tucson 2012 Blanco',
      category: 'SUV / Crossover',
      url: tucsonExtWhiteImg,
    },
    {
      id: 'vitz-bco',
      label: 'Vitz 2012 Blanco',
      category: 'Hatchback / Compacto',
      url: vitzExtWhiteImg,
    },
    {
      id: 'vitz-ngo',
      label: 'Vitz 2012 Negro',
      category: 'Hatchback / Compacto',
      url: vitzExtBlackImg,
    },
    {
      id: 'voxy',
      label: 'Voxy 2011 Gris',
      category: 'Minivan / Familiar',
      url: voxyExtGrayImg,
    },
  ];
}

export function getLocalVehicleFallback(
  vehicleId?: string,
  vehicleName?: string,
  vehicleColor?: string
): string {
  const id = String(vehicleId || '').trim();
  const name = String(vehicleName || '').toLowerCase();
  const color = String(vehicleColor || '').toLowerCase();

  if (id === '1' || /tucson|ix35|sportage|fortuner|hilux|rav4|santa fe|suv|pickup/i.test(name)) {
    return tucsonExtWhiteImg;
  }
  if (id === '4' || /voxy|noah|van\b|minivan|carnival|staria|hiace|\b7\s*plaz/i.test(name)) {
    return voxyExtGrayImg;
  }
  if (id === '3') {
    return isWhiteColor(color) ? vitzExtWhiteImg : vitzExtBlackImg;
  }
  if (id === '2') {
    return isBlackColor(color) ? vitzExtBlackImg : vitzExtWhiteImg;
  }
  if (/vitz|yaris|hb20|onix|corolla|sedan|compact|hatch/i.test(name)) {
    return isBlackColor(color) ? vitzExtBlackImg : vitzExtWhiteImg;
  }
  return tucsonExtWhiteImg;
}

export function getVehicleInteriorPresets(): VehicleImagePreset[] {
  return [
    {
      id: 'tucson-int',
      label: 'Tucson 2012 Izq.',
      category: 'SUV / Crossover',
      url: tucsonLhdCabinImg,
    },
    {
      id: 'vitz-int',
      label: 'Vitz 2012 Izq.',
      category: 'Compacto / Hatchback',
      url: vitzLhdCabinImg,
    },
    {
      id: 'voxy-int',
      label: 'Voxy 2011 Izq.',
      category: 'Minivan / Familiar',
      url: voxyLhdCabinImg,
    },
  ];
}

export function getVehicleRearPresets(): VehicleImagePreset[] {
  const base = getBase();
  return [
    {
      id: 'tucson-rear',
      label: 'Tucson Blanco',
      category: 'SUV / Crossover',
      url: tucsonRearWhiteImg,
    },
    {
      id: 'vitz-bco-rear',
      label: 'Vitz Blanco',
      category: 'Compacto / Hatchback',
      url: vitzRearWhiteImg,
    },
    {
      id: 'vitz-ngo-rear',
      label: 'Vitz Negro',
      category: 'Compacto / Hatchback',
      url: vitzRearBlackImg,
    },
    {
      id: 'voxy-rear',
      label: 'Voxy 7 Pax',
      category: 'Minivan / Familiar',
      url: `${base}vehicles/voxy-rear-7pax.jpg`,
    },
  ];
}

export function getVehicleTrunkPresets(): VehicleImagePreset[] {
  return [
    {
      id: 'tucson-trunk',
      label: 'Tucson Blanco',
      category: 'SUV / Crossover',
      url: tucsonTrunkWhiteImg,
    },
    {
      id: 'vitz-bco-trunk',
      label: 'Vitz Blanco',
      category: 'Compacto / Hatchback',
      url: vitzTrunkWhiteImg,
    },
    {
      id: 'vitz-ngo-trunk',
      label: 'Vitz Negro',
      category: 'Compacto / Hatchback',
      url: vitzTrunkBlackImg,
    },
    {
      id: 'voxy-trunk',
      label: 'Voxy 2011 Gris',
      category: 'Minivan / Familiar',
      url: voxyTrunkGrayImg,
    },
  ];
}

type DefaultFamily = 'van' | 'suv' | 'compact-black' | 'compact-white';

function resolveDefaultFamily(vehicle: Vehicle): DefaultFamily {
  const id = String(vehicle.id || '').trim();
  const name = String(vehicle.nombre || '').toLowerCase();
  const placa = String(vehicle.placa || '').toUpperCase();

  if (
    id === '4' ||
    vehicle.pasajeros >= 7 ||
    /voxy|noah|staria|hiace|carnival|minivan|van\b/i.test(name)
  ) {
    return 'van';
  }
  if (
    id === '1' ||
    /tucson|ix35|sportage|rav4|fortuner|santa fe|hilux|amarok|ranger|pickup|suv|4x4|awd/i.test(name)
  ) {
    return 'suv';
  }
  if (id === '3' || placa === 'AAOR725') {
    return isWhiteColor(vehicle.color) ? 'compact-white' : 'compact-black';
  }
  if (id === '2' || /vitz|yaris|hb20|onix|corolla|civic|sentra|compact|sedan|hatch/i.test(name)) {
    return isBlackColor(vehicle.color) ? 'compact-black' : 'compact-white';
  }
  return vehicle.pasajeros >= 7 ? 'van' : 'suv';
}

function matchesExactBundledModel(vehicle: Vehicle): 'tucson' | 'vitz-white' | 'vitz-black' | 'voxy' | null {
  const name = String(vehicle.nombre || '').toLowerCase();
  if (/tucson|ix35/.test(name)) return 'tucson';
  if (/vitz|yaris/.test(name)) {
    return isBlackColor(vehicle.color) || vehicle.id === '3' ? 'vitz-black' : 'vitz-white';
  }
  if (/voxy|noah/.test(name)) return 'voxy';
  return null;
}

export function isAngleVerifiedReal(vehicle: Vehicle, angle: VehiclePhotoAngle): boolean {
  const raw =
    angle === 'exterior'
      ? vehicle.img
      : angle === 'front'
      ? vehicle.interiorImg
      : angle === 'rear'
      ? vehicle.rearImg
      : vehicle.trunkImg;
  const safe = isSafeClientImageUrl(raw);
  if (!safe) return false;
  return !isStockReferenceUrl(safe);
}

export function getVehiclePhotoAudit(vehicle: Vehicle): VehiclePhotoAudit {
  const exterior = isAngleVerifiedReal(vehicle, 'exterior');
  const front = isAngleVerifiedReal(vehicle, 'front');
  const rear = isAngleVerifiedReal(vehicle, 'rear');
  const trunk = isAngleVerifiedReal(vehicle, 'trunk');
  const verifiedCount = [exterior, front, rear, trunk].filter(Boolean).length;
  return {
    exterior,
    front,
    rear,
    trunk,
    verifiedCount,
    totalCount: 4,
    allVerified: verifiedCount === 4,
    hasAnyVerified: verifiedCount > 0,
  };
}

export function getVehicleExteriorPhoto(vehicle: Vehicle): string {
  const custom = isSafeClientImageUrl(vehicle.img);
  if (custom && !isStockReferenceUrl(custom)) {
    return custom;
  }
  // If admin selected one of the bundled full-frame presets in the editor, honor that choice directly
  if (custom && BUNDLED_REFERENCE_URLS.has(custom)) {
    return custom;
  }
  if (custom) {
    const lower = custom.toLowerCase();
    if (lower.includes('vehicles/tucson-ext.jpg') || lower.endsWith('vehicles/tucson.png')) {
      return tucsonExtWhiteImg;
    }
    if (
      lower.includes('vehicles/vitz-black-ext.jpg') ||
      lower.endsWith('vehicles/vitz-rs.png')
    ) {
      return vitzExtBlackImg;
    }
    if (lower.includes('vehicles/vitz-ext.jpg') || lower.endsWith('vehicles/vitz.png')) {
      return isBlackColor(vehicle.color) ? vitzExtBlackImg : vitzExtWhiteImg;
    }
    if (lower.includes('vehicles/voxy-ext.jpg') || lower.endsWith('vehicles/voxy.png')) {
      return voxyExtGrayImg;
    }
  }
  return getLocalVehicleFallback(vehicle.id, vehicle.nombre, vehicle.color);
}

export function getVehicleInteriorPhoto(vehicle: Vehicle): string {
  const custom = isSafeClientImageUrl(vehicle.interiorImg);
  // Upgrade any legacy static interior / RS mismatch unless it's a real user upload or chosen bundled preset
  if (custom && !isStockReferenceUrl(custom)) {
    return custom;
  }
  if (custom && BUNDLED_REFERENCE_URLS.has(custom)) {
    return custom;
  }

  const family = resolveDefaultFamily(vehicle);
  if (family === 'van') return voxyLhdCabinImg;
  if (family === 'compact-black' || family === 'compact-white') return vitzLhdCabinImg;
  return tucsonLhdCabinImg;
}

export function getVehicleRearPhoto(vehicle: Vehicle): string {
  const custom = isSafeClientImageUrl(vehicle.rearImg);
  if (custom && !isStockReferenceUrl(custom)) {
    return custom;
  }
  if (custom && BUNDLED_REFERENCE_URLS.has(custom)) {
    return custom;
  }

  const base = getBase();
  const family = resolveDefaultFamily(vehicle);
  if (family === 'van') return `${base}vehicles/voxy-rear-7pax.jpg`;
  if (family === 'suv') return tucsonRearWhiteImg;
  if (family === 'compact-black') return vitzRearBlackImg;
  return vitzRearWhiteImg;
}

export function getVehicleTrunkPhoto(vehicle: Vehicle): string {
  const custom = isSafeClientImageUrl(vehicle.trunkImg);
  if (custom && !isStockReferenceUrl(custom)) {
    return custom;
  }
  if (custom && BUNDLED_REFERENCE_URLS.has(custom)) {
    return custom;
  }

  const family = resolveDefaultFamily(vehicle);
  if (family === 'van') return voxyTrunkGrayImg;
  if (family === 'suv') return tucsonTrunkWhiteImg;
  if (family === 'compact-black') return vitzTrunkBlackImg;
  return vitzTrunkWhiteImg;
}

export function getVehicleCabinGallery(vehicle: Vehicle): VehicleCabinGallery {
  return {
    exterior: getVehicleExteriorPhoto(vehicle),
    front: getVehicleInteriorPhoto(vehicle),
    rear: getVehicleRearPhoto(vehicle),
    trunk: getVehicleTrunkPhoto(vehicle),
  };
}

export function getAngleProvenance(vehicle: Vehicle, angle: VehiclePhotoAngle): AngleProvenance {
  const placa = (vehicle.placa || 'pendiente').toUpperCase();
  const color = vehicle.color || 'según ficha';

  if (isAngleVerifiedReal(vehicle, angle)) {
    return {
      isVerified: true,
      isExactModelPreset: true,
      shortLabel: 'Foto real verificada',
      detailNote: `Fotografía real de la unidad física placa ${placa} (${vehicle.nombre} · ${color}).`,
    };
  }

  const exactModel = matchesExactBundledModel(vehicle);
  const baseDisclaimer =
    'Imagen referencial ilustrativa acorde a marca, modelo, año y color (no es fotografía directa del auto estacionado). El estado físico exacto, tapizado y accesorios se verifican en acta antes del retiro.';

  if (!exactModel) {
    return {
      isVerified: false,
      isExactModelPreset: false,
      shortLabel: 'Imagen referencial de categoría',
      detailNote: `${baseDisclaimer} La unidad entregada corresponde exactamente a ${vehicle.nombre}, color ${color}, placa ${placa}.`,
      colorMismatchNote: `Vista orientativa para vehículos de ${vehicle.pasajeros} plazas. Sube fotos reales de esta unidad desde Administración para verificación directa.`,
    };
  }

  let colorMismatchNote: string | undefined;

  if (exactModel === 'tucson' && !isWhiteColor(color) && angle !== 'front') {
    colorMismatchNote = `La vista referencial corresponde a Hyundai Tucson 2012 en Blanco Marfil; la unidad asignada es color ${color} (placa ${placa}).`;
  } else if (exactModel === 'vitz-white' && !isWhiteColor(color) && angle !== 'front') {
    colorMismatchNote = `La vista referencial corresponde a Toyota Vitz 2012 en Blanco Perla; la unidad asignada es color ${color} (placa ${placa}).`;
  } else if (exactModel === 'vitz-black' && !isBlackColor(color) && angle !== 'front') {
    colorMismatchNote = `La vista referencial corresponde a Toyota Vitz 2012 en Negro Obsidiana; la unidad asignada es color ${color} (placa ${placa}).`;
  } else if (exactModel === 'voxy' && !isGrayColor(color) && angle !== 'rear') {
    colorMismatchNote = `La vista referencial corresponde a Toyota Voxy 2011 en Gris Platino; la unidad asignada es color ${color} (placa ${placa}).`;
  }

  const angleRefTitle =
    angle === 'front'
      ? 'Referencia modelo/año · Volante izq.'
      : 'Imagen referencial del modelo';

  return {
    isVerified: false,
    isExactModelPreset: true,
    shortLabel: angleRefTitle,
    detailNote: `${baseDisclaimer} Especificación garantizada: ${vehicle.nombre}, ${color}, placa ${placa}.`,
    colorMismatchNote,
  };
}

export interface VehicleShowroomDetails {
  cockpitStyle: string;
  seatingSummary: string;
  trunkSummary: string;
  conditionSummary: string;
  clusterLabel: string;
}

export function getVehicleShowroomDetails(vehicle: Vehicle): VehicleShowroomDetails {
  const name = String(vehicle.nombre || '').toLowerCase();
  const statusNote = vehicle.notasMecanicas?.trim()
    ? vehicle.notasMecanicas
    : `${vehicle.estado} · Inspección previa a la entrega`;
  const trunkDefault = vehicle.maletero?.trim() || 'Compartimiento de carga abatible según ficha técnica';

  if (vehicle.id === '1' || name.includes('tucson') || name.includes('ix35')) {
    return {
      cockpitStyle: 'Volante a la Izquierda (Paraguay) · Tablero Tucson 2012 & Climatización',
      seatingSummary: `${vehicle.pasajeros} plazas · Asientos amplios con apoyabrazos trasero abatible (placa ${vehicle.placa})`,
      trunkSummary: trunkDefault,
      conditionSummary: statusNote,
      clusterLabel: 'Twin-Pod Azul 2012',
    };
  }
  if (vehicle.id === '4' || vehicle.pasajeros >= 7 || /voxy|noah/i.test(name)) {
    return {
      cockpitStyle: 'Volante a la Izquierda (Paraguay) · Selector CVT en consola central & Piso plano',
      seatingSummary: `${vehicle.pasajeros} plazas (2+2 capitán con apoyabrazos + 3ra fila abatible)`,
      trunkSummary: trunkDefault,
      conditionSummary: statusNote,
      clusterLabel: 'Optitron Central 2011',
    };
  }
  if (vehicle.id === '2' || vehicle.id === '3' || name.includes('vitz') || name.includes('yaris')) {
    return {
      cockpitStyle: 'Volante a la Izquierda (Paraguay) · Tablero XP130 2012 estándar & Audio',
      seatingSummary: `${vehicle.pasajeros} plazas en tapizado de tela oscura 60/40 abatible`,
      trunkSummary: trunkDefault,
      conditionSummary: statusNote,
      clusterLabel: 'XP130 Analógico 2012',
    };
  }

  return {
    cockpitStyle: `Volante a la Izquierda (Paraguay) · ${vehicle.transmision} · ${vehicle.combustible}`,
    seatingSummary: `${vehicle.pasajeros} plazas configuradas · Cabina trasera según ficha técnica`,
    trunkSummary: trunkDefault,
    conditionSummary: statusNote,
    clusterLabel: 'Según versión',
  };
}

export function getLocalLogoFallback(): string {
  const base = getBase();
  return `${base}pwa-512x512.png`;
}
