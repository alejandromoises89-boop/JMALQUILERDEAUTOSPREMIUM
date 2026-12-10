import { Vehicle } from '../types';
import tucsonLhdCabinImg from '../src/assets/images/tucson_lhd_cabin_1796939110188.jpg';
import vitzLhdCabinImg from '../src/assets/images/vitz_lhd_cabin_1796939110814.jpg';
import suvRearSeatsImg from '../src/assets/images/suv_rear_seats_1796939112844.jpg';
import compactRearSeatsImg from '../src/assets/images/compact_rear_seats_1796939113297.jpg';
import suvTrunkOpenImg from '../src/assets/images/suv_trunk_open_1796939113002.jpg';
import compactVanTrunkImg from '../src/assets/images/compact_van_trunk_1796939113119.jpg';

export interface VehicleImagePreset {
  id: string;
  label: string;
  category: string;
  url: string;
}

export interface VehicleCabinGallery {
  front: string;
  rear: string;
  trunk: string;
}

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

export function getVehicleImagePresets(): VehicleImagePreset[] {
  const base = import.meta.env.BASE_URL || './';
  return [
    {
      id: 'suv',
      label: 'SUV Ejecutiva (Silueta Tucson)',
      category: 'SUV / Crossover',
      url: `${base}vehicles/tucson.png`,
    },
    {
      id: 'compact',
      label: 'Compacto Urbano (Silueta Vitz)',
      category: 'Hatchback / Sedán',
      url: `${base}vehicles/vitz.png`,
    },
    {
      id: 'sport',
      label: 'Deportivo / Hatchback RS',
      category: 'Sport / Hatchback',
      url: `${base}vehicles/vitz-rs.png`,
    },
    {
      id: 'van',
      label: 'Minivan / Familiar 7+ Plazas',
      category: 'Van / Familiar',
      url: `${base}vehicles/voxy.png`,
    },
  ];
}

export function getLocalVehicleFallback(vehicleId?: string, vehicleName?: string): string {
  const base = import.meta.env.BASE_URL || './';
  const id = String(vehicleId || '').trim();
  const name = String(vehicleName || '').toLowerCase();

  if (
    id === '1' ||
    name.includes('tucson') ||
    name.includes('suv') ||
    name.includes('sportage') ||
    name.includes('fortuner') ||
    name.includes('hilux') ||
    name.includes('rav4')
  ) {
    return `${base}vehicles/tucson.png`;
  }
  if (id === '3' || name.includes('rs') || name.includes('sport') || name.includes('gt') || name.includes('turbo')) {
    return `${base}vehicles/vitz-rs.png`;
  }
  if (
    id === '2' ||
    name.includes('vitz') ||
    name.includes('yaris') ||
    name.includes('corolla') ||
    name.includes('hb20') ||
    name.includes('onix') ||
    name.includes('sedan')
  ) {
    return `${base}vehicles/vitz.png`;
  }
  if (
    id === '4' ||
    name.includes('voxy') ||
    name.includes('noah') ||
    name.includes('van') ||
    name.includes('carnival') ||
    name.includes('staria') ||
    name.includes('hiace') ||
    name.includes('7')
  ) {
    return `${base}vehicles/voxy.png`;
  }
  return `${base}vehicles/tucson.png`;
}

export function getVehicleInteriorPresets(): VehicleImagePreset[] {
  const base = import.meta.env.BASE_URL || './';
  return [
    {
      id: 'tucson-int',
      label: 'SUV / Crossover (Volante Izq.)',
      category: 'SUV / Pickup',
      url: tucsonLhdCabinImg,
    },
    {
      id: 'vitz-int',
      label: 'Compacto / Sedán (Volante Izq.)',
      category: 'Compacto / Sedán',
      url: vitzLhdCabinImg,
    },
    {
      id: 'vitz-rs-int',
      label: 'Deportivo RS (Volante Izq.)',
      category: 'Sport / RS',
      url: `${base}vehicles/vitz-rs-interior.jpg`,
    },
    {
      id: 'voxy-int',
      label: 'Familiar 7+ Plazas (Volante Izq.)',
      category: 'Minivan / Familiar',
      url: `${base}vehicles/voxy-interior.jpg`,
    },
  ];
}

export function getVehicleRearPresets(): VehicleImagePreset[] {
  const base = import.meta.env.BASE_URL || './';
  return [
    {
      id: 'suv-rear',
      label: 'Trasera Cuero SUV / Pickup',
      category: 'SUV / Pickup',
      url: suvRearSeatsImg,
    },
    {
      id: 'compact-rear',
      label: 'Trasera Tela Compacto / Sedán',
      category: 'Compacto / Sedán',
      url: compactRearSeatsImg,
    },
    {
      id: 'van-rear',
      label: '2da y 3ra Fila Familiar 7+ Pax',
      category: 'Minivan / Familiar',
      url: `${base}vehicles/voxy-interior.jpg`,
    },
  ];
}

export function getVehicleTrunkPresets(): VehicleImagePreset[] {
  return [
    {
      id: 'suv-trunk',
      label: 'Maletero Amplio SUV (591 L)',
      category: 'SUV / Crossover',
      url: suvTrunkOpenImg,
    },
    {
      id: 'compact-trunk',
      label: 'Maletero Hatchback / Van',
      category: 'Compacto / Familiar',
      url: compactVanTrunkImg,
    },
  ];
}

function resolveDefaultFamily(vehicle: Vehicle): 'sport' | 'van' | 'suv' | 'compact' {
  const id = String(vehicle.id || '').trim();
  const name = String(vehicle.nombre || '').toLowerCase();

  if (id === '3' || /\brs\b|sport|gt\b|coupe|turbo hatch/i.test(name)) {
    return 'sport';
  }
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
  if (id === '2' || /vitz|yaris|hb20|onix|corolla|civic|sentra|compact|sedan/i.test(name)) {
    return 'compact';
  }
  return vehicle.pasajeros >= 7 ? 'van' : 'suv';
}

export function getVehicleInteriorPhoto(vehicle: Vehicle): string {
  const custom = isSafeClientImageUrl(vehicle.interiorImg);
  // Ignore legacy RHD static interior filenames if saved previously so Paraguay LHD always displays
  if (
    custom &&
    !custom.endsWith('/vehicles/tucson-interior.jpg') &&
    !custom.endsWith('/vehicles/vitz-interior.jpg')
  ) {
    return custom;
  }

  const base = import.meta.env.BASE_URL || './';
  const family = resolveDefaultFamily(vehicle);
  if (family === 'sport') return `${base}vehicles/vitz-rs-interior.jpg`;
  if (family === 'van') return `${base}vehicles/voxy-interior.jpg`;
  if (family === 'compact') return vitzLhdCabinImg;
  return tucsonLhdCabinImg;
}

export function getVehicleRearPhoto(vehicle: Vehicle): string {
  const custom = isSafeClientImageUrl(vehicle.rearImg);
  if (custom) return custom;

  const base = import.meta.env.BASE_URL || './';
  const family = resolveDefaultFamily(vehicle);
  if (family === 'van') return `${base}vehicles/voxy-interior.jpg`;
  if (family === 'suv') return suvRearSeatsImg;
  return compactRearSeatsImg;
}

export function getVehicleTrunkPhoto(vehicle: Vehicle): string {
  const custom = isSafeClientImageUrl(vehicle.trunkImg);
  if (custom) return custom;

  const family = resolveDefaultFamily(vehicle);
  if (family === 'suv') return suvTrunkOpenImg;
  return compactVanTrunkImg;
}

export function getVehicleCabinGallery(vehicle: Vehicle): VehicleCabinGallery {
  return {
    front: getVehicleInteriorPhoto(vehicle),
    rear: getVehicleRearPhoto(vehicle),
    trunk: getVehicleTrunkPhoto(vehicle),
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
    : `${vehicle.estado} · Inspección mecánica al día`;
  const trunkDefault = vehicle.maletero?.trim() || 'Amplio compartimiento de carga abatible';

  if (vehicle.id === '1' || name.includes('tucson') || name.includes('ix35')) {
    return {
      cockpitStyle: 'Volante a la Izquierda (Paraguay) · Tablero Twin-Pod azul & Climatizador Dual',
      seatingSummary: `${vehicle.pasajeros} plazas en cuero perforado con apoyabrazos trasero`,
      trunkSummary: trunkDefault,
      conditionSummary: statusNote,
      clusterLabel: 'Twin-Pod Blue LED',
    };
  }
  if (vehicle.id === '3' || /\brs\b|sport/i.test(name)) {
    return {
      cockpitStyle: 'Volante a la Izquierda (Paraguay) · Levas RS (Paddle Shift) & Tablero Rojo',
      seatingSummary: `${vehicle.pasajeros} plazas · Butacas deportivas con anclajes ISOFIX atrás`,
      trunkSummary: trunkDefault,
      conditionSummary: statusNote,
      clusterLabel: 'Sport Red Cluster',
    };
  }
  if (vehicle.id === '4' || vehicle.pasajeros >= 7 || /voxy|noah/i.test(name)) {
    return {
      cockpitStyle: 'Volante a la Izquierda (Paraguay) · Selector CVT en consola & Piso libre',
      seatingSummary: `${vehicle.pasajeros} plazas (2+2 Capitán con apoyabrazos + 3ra fila)`,
      trunkSummary: trunkDefault,
      conditionSummary: statusNote,
      clusterLabel: 'Optitron High-Contrast',
    };
  }
  if (vehicle.id === '2' || name.includes('vitz') || name.includes('yaris')) {
    return {
      cockpitStyle: 'Volante a la Izquierda (Paraguay) · Instrumental XP130 & Consola Silver',
      seatingSummary: `${vehicle.pasajeros} plazas en tapizado charcoal de alta resistencia`,
      trunkSummary: trunkDefault,
      conditionSummary: statusNote,
      clusterLabel: 'XP130 Analógico',
    };
  }

  return {
    cockpitStyle: `Volante a la Izquierda (Paraguay) · ${vehicle.transmision} · ${vehicle.combustible}`,
    seatingSummary: `${vehicle.pasajeros} plazas configuradas · Cabina trasera confortable`,
    trunkSummary: trunkDefault,
    conditionSummary: statusNote,
    clusterLabel: 'Digital / Analógico',
  };
}

export function getLocalLogoFallback(): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}pwa-512x512.png`;
}
