import * as THREE from 'three';
import { Vehicle } from '../types';

export type VehicleBodyStyle = 'suv' | 'compact' | 'sport' | 'van' | 'sedan' | 'pickup';

interface BodyDimensions {
  length: number;
  width: number;
  height: number;
  clearance: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelbase: number;
  hoodEnd: number;
  cabinStart: number;
  cabinEnd: number;
  roofHeight: number;
  hasRoofRails: boolean;
  hasSpoiler: boolean;
  isPickup: boolean;
  isVan: boolean;
}

export function inferBodyStyle(vehicle: Vehicle): VehicleBodyStyle {
  const name = `${vehicle.nombre} ${vehicle.traccion || ''} ${vehicle.notasMecanicas || ''}`.toLowerCase();
  if (
    name.includes('hilux') ||
    name.includes('amarok') ||
    name.includes('ranger') ||
    name.includes('s10') ||
    name.includes('frontier') ||
    name.includes('l200') ||
    name.includes('pickup') ||
    name.includes('toro') ||
    name.includes('strada')
  ) {
    return 'pickup';
  }
  if (
    vehicle.pasajeros >= 7 ||
    name.includes('voxy') ||
    name.includes('noah') ||
    name.includes('staria') ||
    name.includes('hiace') ||
    name.includes('carnival') ||
    name.includes('minivan') ||
    name.includes('van')
  ) {
    return 'van';
  }
  if (
    name.includes(' rs') ||
    name.includes('sport') ||
    name.includes('gt') ||
    name.includes('coupe') ||
    name.includes('civic si')
  ) {
    return 'sport';
  }
  if (
    name.includes('tucson') ||
    name.includes('sportage') ||
    name.includes('rav4') ||
    name.includes('fortuner') ||
    name.includes('suv') ||
    name.includes('santa fe') ||
    name.includes('creta') ||
    name.includes('tracker') ||
    name.includes('kicks') ||
    name.includes('4x4') ||
    name.includes('awd')
  ) {
    return 'suv';
  }
  if (
    name.includes('corolla') ||
    name.includes('civic') ||
    name.includes('sentra') ||
    name.includes('cruze') ||
    name.includes('sedan') ||
    name.includes('camry') ||
    name.includes('cerato') ||
    name.includes('elantra')
  ) {
    return 'sedan';
  }
  return 'compact';
}

export function parsePaintColor(rawColor?: string): number {
  const s = (rawColor || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(s)) {
    return parseInt(s.slice(1), 16);
  }
  if (s.includes('marfil') || s.includes('perla')) return 0xf2eee6;
  if (s.includes('blanco')) return 0xf4f4f2;
  if (s.includes('negro') || s.includes('obsidiana')) return 0x16181c;
  if (s.includes('platino') || s.includes('gris') || s.includes('titanio') || s.includes('grafito')) return 0x6e737b;
  if (s.includes('plata') || s.includes('silver')) return 0xc2c7ce;
  if (s.includes('bordó') || s.includes('bordo') || s.includes('vino') || s.includes('granate')) return 0x600010;
  if (s.includes('rojo')) return 0xa81822;
  if (s.includes('azul') || s.includes('marino')) return 0x1e3f6e;
  if (s.includes('verde')) return 0x1f4b38;
  if (s.includes('dorado') || s.includes('champagne') || s.includes('arena')) return 0xbca574;
  return 0xeae5dd;
}

function getBodyDimensions(style: VehicleBodyStyle): BodyDimensions {
  switch (style) {
    case 'suv':
      return {
        length: 4.35,
        width: 1.84,
        height: 1.66,
        clearance: 0.22,
        wheelRadius: 0.36,
        wheelWidth: 0.24,
        wheelbase: 2.64,
        hoodEnd: 1.05,
        cabinStart: 0.72,
        cabinEnd: -1.78,
        roofHeight: 1.63,
        hasRoofRails: true,
        hasSpoiler: false,
        isPickup: false,
        isVan: false,
      };
    case 'van':
      return {
        length: 4.62,
        width: 1.76,
        height: 1.84,
        clearance: 0.17,
        wheelRadius: 0.32,
        wheelWidth: 0.21,
        wheelbase: 2.84,
        hoodEnd: 1.48,
        cabinStart: 1.15,
        cabinEnd: -2.14,
        roofHeight: 1.82,
        hasRoofRails: false,
        hasSpoiler: false,
        isPickup: false,
        isVan: true,
      };
    case 'pickup':
      return {
        length: 4.88,
        width: 1.88,
        height: 1.76,
        clearance: 0.26,
        wheelRadius: 0.39,
        wheelWidth: 0.26,
        wheelbase: 2.98,
        hoodEnd: 1.15,
        cabinStart: 0.85,
        cabinEnd: -0.78,
        roofHeight: 1.74,
        hasRoofRails: true,
        hasSpoiler: false,
        isPickup: true,
        isVan: false,
      };
    case 'sedan':
      return {
        length: 4.46,
        width: 1.78,
        height: 1.46,
        clearance: 0.15,
        wheelRadius: 0.32,
        wheelWidth: 0.21,
        wheelbase: 2.68,
        hoodEnd: 1.02,
        cabinStart: 0.65,
        cabinEnd: -1.25,
        roofHeight: 1.44,
        hasRoofRails: false,
        hasSpoiler: false,
        isPickup: false,
        isVan: false,
      };
    case 'sport':
      return {
        length: 3.96,
        width: 1.74,
        height: 1.45,
        clearance: 0.13,
        wheelRadius: 0.32,
        wheelWidth: 0.22,
        wheelbase: 2.48,
        hoodEnd: 1.02,
        cabinStart: 0.66,
        cabinEnd: -1.62,
        roofHeight: 1.43,
        hasRoofRails: false,
        hasSpoiler: true,
        isPickup: false,
        isVan: false,
      };
    case 'compact':
    default:
      return {
        length: 3.92,
        width: 1.72,
        height: 1.49,
        clearance: 0.15,
        wheelRadius: 0.3,
        wheelWidth: 0.19,
        wheelbase: 2.46,
        hoodEnd: 1.04,
        cabinStart: 0.7,
        cabinEnd: -1.6,
        roofHeight: 1.47,
        hasRoofRails: false,
        hasSpoiler: false,
        isPickup: false,
        isVan: false,
      };
  }
}

function createLicensePlateTexture(placa: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8f7f3';
  ctx.fillRect(0, 0, 512, 144);

  // MERCOSUR blue header strip
  ctx.fillStyle = '#123d8a';
  ctx.fillRect(0, 0, 512, 34);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PARAGUAY · MERCOSUR', 256, 23);

  ctx.strokeStyle = '#1b1d20';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 136);

  ctx.fillStyle = '#181214';
  ctx.font = 'bold 64px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((placa || 'JM2026').toUpperCase(), 256, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createClusterTexture(vehicle: Vehicle, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, 512, 192);

  const nameLower = String(vehicle.nombre || '').toLowerCase();
  const isSportCluster = nameLower.includes(' rs') || nameLower.includes('sport');
  const isBlueCluster = nameLower.includes('tucson') || nameLower.includes('ix35');
  const isOptitronCluster = nameLower.includes('voxy') || vehicle.pasajeros >= 7;
  const ringAccent = isSportCluster
    ? '#ef4444'
    : isBlueCluster
    ? '#38bdf8'
    : isOptitronCluster
    ? '#67e8f9'
    : '#D4AF37';

  // Subtle bordó/accent glow frame
  ctx.strokeStyle = ringAccent;
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 500, 180);

  // Left tachometer dial
  const drawDial = (cx: number, cy: number, r: number, label: string, val: string, accent: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.strokeStyle = '#2a303c';
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 1.35);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.fillStyle = '#f8f6f2';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(val, cx, cy + 8);

    ctx.fillStyle = '#9aa3b2';
    ctx.font = '12px sans-serif';
    ctx.fillText(label, cx, cy + 30);
  };

  drawDial(108, 96, 62, 'RPM x1000', '0.8', ringAccent);
  drawDial(404, 96, 62, 'KM/H', '0', isSportCluster ? '#dc2626' : '#D4AF37');

  // Center digital vehicle telemetry readout
  ctx.fillStyle = '#12161e';
  ctx.fillRect(184, 34, 144, 124);
  ctx.strokeStyle = '#2d3545';
  ctx.lineWidth = 2;
  ctx.strokeRect(184, 34, 144, 124);

  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('JM ALQUILER', 256, 56);

  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('READY · P', 256, 84);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`${Number(vehicle.kilometrajeActual || 0).toLocaleString('es-PY')} km`, 256, 114);

  ctx.fillStyle = '#9ca3af';
  ctx.font = '11px sans-serif';
  ctx.fillText(`${vehicle.combustible.toUpperCase()} · FULL`, 256, 140);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createInfotainmentTexture(vehicle: Vehicle, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 288);
  grad.addColorStop(0, '#14080c');
  grad.addColorStop(1, '#260a12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 288);

  // Header bar
  ctx.fillStyle = '#600010';
  ctx.fillRect(0, 0, 512, 42);
  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('JM MULTIMEDIA · GPS TRIPLE FRONTERA', 18, 27);

  // Map card left
  ctx.fillStyle = '#18222e';
  ctx.fillRect(18, 58, 232, 168);
  ctx.strokeStyle = '#3b4a5e';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 58, 232, 168);

  // Stylized route lines
  ctx.strokeStyle = '#2d4259';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(30, 195);
  ctx.lineTo(130, 140);
  ctx.lineTo(235, 92);
  ctx.stroke();

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(54, 185);
  ctx.quadraticCurveTo(130, 120, 212, 110);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Ciudad del Este · CDE', 30, 82);
  ctx.fillStyle = '#93c5fd';
  ctx.font = '12px sans-serif';
  ctx.fillText('GPS Satelital Activo', 30, 212);

  // Vehicle info card right
  ctx.fillStyle = '#1d1518';
  ctx.fillRect(266, 58, 228, 168);
  ctx.strokeStyle = '#600010';
  ctx.strokeRect(266, 58, 228, 168);

  ctx.fillStyle = '#f9fafb';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(vehicle.nombre.slice(0, 22), 280, 88);

  ctx.fillStyle = '#D4AF37';
  ctx.font = '13px monospace';
  ctx.fillText(`PLACA: ${vehicle.placa}`, 280, 114);

  ctx.fillStyle = '#d1d5db';
  ctx.font = '13px sans-serif';
  ctx.fillText(vehicle.motor.slice(0, 26), 280, 142);
  ctx.fillText(vehicle.transmision.slice(0, 26), 280, 166);
  ctx.fillText(`Capacidad: ${vehicle.pasajeros} Plazas`, 280, 190);

  // Climate footer bar
  ctx.fillStyle = '#110b0d';
  ctx.fillRect(18, 238, 476, 36);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('A/C DUAL ZONE  21.5°C     ·     CARPLAY / ANDROID AUTO     ·     21.5°C', 256, 261);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 35, 256, 256, 245);
  grad.addColorStop(0, 'rgba(10, 6, 8, 0.78)');
  grad.addColorStop(0.55, 'rgba(10, 6, 8, 0.42)');
  grad.addColorStop(1, 'rgba(10, 6, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export interface BuiltVehicleScene {
  group: THREE.Group;
  style: VehicleBodyStyle;
  exteriorAnchors: {
    center: THREE.Vector3;
    heroCam: THREE.Vector3;
    frontCam: THREE.Vector3;
    sideCam: THREE.Vector3;
    rearCam: THREE.Vector3;
  };
  interiorAnchors: {
    driverEye: THREE.Vector3;
    driverLook: THREE.Vector3;
    dashEye: THREE.Vector3;
    dashLook: THREE.Vector3;
    rearEye: THREE.Vector3;
    rearLook: THREE.Vector3;
  };
  dispose: () => void;
}

export function buildVehicleModel(
  vehicle: Vehicle,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): BuiltVehicleScene {
  const style = inferBodyStyle(vehicle);
  const dims = getBodyDimensions(style);
  const paintHex = parsePaintColor(vehicle.color);

  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Calibrated PBR Materials
  const paintMat = trackMat(
    isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: paintHex,
          roughness: 0.34,
          metalness: 0.35,
        })
      : new THREE.MeshPhysicalMaterial({
          color: paintHex,
          roughness: 0.22,
          metalness: 0.35,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
  );

  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1e22,
      roughness: 0.72,
      metalness: 0.15,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3e7ee,
      roughness: 0.16,
      metalness: 0.92,
    })
  );

  const bordoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x600010,
      roughness: 0.35,
      metalness: 0.45,
    })
  );

  const goldAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.28,
      metalness: 0.85,
    })
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151618,
      roughness: 0.85,
      metalness: 0.05,
    })
  );

  const isSportCabin = style === 'sport' || vehicle.nombre.toLowerCase().includes(' rs');
  const isTucsonCabin = vehicle.nombre.toLowerCase().includes('tucson');

  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isSportCabin || isTucsonCabin ? 0x1b191b : 0x2a272a,
      roughness: isTucsonCabin ? 0.48 : 0.68,
      metalness: 0.06,
    })
  );

  const ivoryTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isSportCabin ? 0x8f1d28 : isTucsonCabin ? 0x9ca3af : 0xd5cdc2,
      roughness: 0.56,
      metalness: isTucsonCabin ? 0.35 : 0.08,
    })
  );

  const carpetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171416,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff4d6,
      emissiveIntensity: 0.85,
      roughness: 0.12,
    })
  );

  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x990f1e,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.72,
      roughness: 0.2,
    })
  );

  const halfW = dims.width / 2;
  const halfL = dims.length / 2;
  const beltY = dims.clearance + 0.66;
  const floorY = dims.clearance + 0.04;

  // 1. CHASSIS FLOORPAN + SIDE SKIRTS
  const chassisGeo = trackGeo(new THREE.BoxGeometry(dims.width - 0.14, 0.11, dims.length - 0.18));
  const chassisMesh = new THREE.Mesh(chassisGeo, carpetMat);
  chassisMesh.position.set(0, floorY, 0);
  chassisMesh.castShadow = !isSoftwareGl;
  chassisMesh.receiveShadow = true;
  root.add(chassisMesh);

  // Lower rocker skirts (left & right)
  [-1, 1].forEach((side) => {
    const skirtGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.17, dims.wheelbase - dims.wheelRadius * 2.1));
    const skirt = new THREE.Mesh(skirtGeo, trimMat);
    skirt.position.set(side * (halfW - 0.06), dims.clearance + 0.09, (dims.hoodEnd + dims.cabinEnd) * 0.05);
    root.add(skirt);
  });

  // 2. LOWER SCULPTED BODY PANELS (HOOD + FRONT/REAR BUMPERS + DOORS + FENDERS)
  // Front hood & nose
  const hoodLen = halfL - dims.cabinStart;
  const hoodGeo = trackGeo(new THREE.BoxGeometry(dims.width - 0.06, 0.44, hoodLen));
  const hood = new THREE.Mesh(hoodGeo, paintMat);
  hood.position.set(0, dims.clearance + 0.34, dims.cabinStart + hoodLen / 2 - 0.04);
  hood.rotation.x = 0.055;
  hood.castShadow = !isSoftwareGl;
  hood.receiveShadow = true;
  root.add(hood);

  // Front grille & bumper
  const frontBumperGeo = trackGeo(new THREE.BoxGeometry(dims.width - 0.04, 0.25, 0.22));
  const frontBumper = new THREE.Mesh(frontBumperGeo, trimMat);
  frontBumper.position.set(0, dims.clearance + 0.14, halfL - 0.05);
  root.add(frontBumper);

  const grilleGeo = trackGeo(new THREE.BoxGeometry(dims.width * 0.48, 0.22, 0.06));
  const grille = new THREE.Mesh(grilleGeo, trimMat);
  grille.position.set(0, dims.clearance + 0.38, halfL + 0.01);
  root.add(grille);

  for (let s = -1; s <= 1; s++) {
    const slatGeo = trackGeo(new THREE.BoxGeometry(dims.width * 0.44, 0.024, 0.07));
    const slat = new THREE.Mesh(slatGeo, s === 0 ? goldAccentMat : chromeMat);
    slat.position.set(0, dims.clearance + 0.38 + s * 0.06, halfL + 0.02);
    root.add(slat);
  }

  // Headlights
  [-1, 1].forEach((side) => {
    const hlGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.12));
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(side * (halfW - 0.25), dims.clearance + 0.44, halfL - 0.03);
    root.add(hl);
  });

  // Side door outer skins (kept below beltline so cabin interior & seats stay fully visible!)
  const doorLen = dims.cabinStart - dims.cabinEnd;
  const doorHeight = beltY - (dims.clearance + 0.12);
  [-1, 1].forEach((side) => {
    const doorGeo = trackGeo(new THREE.BoxGeometry(0.08, doorHeight, doorLen));
    const door = new THREE.Mesh(doorGeo, paintMat);
    door.position.set(side * (halfW - 0.04), dims.clearance + 0.12 + doorHeight / 2, (dims.cabinStart + dims.cabinEnd) / 2);
    door.castShadow = !isSoftwareGl;
    door.receiveShadow = true;
    root.add(door);

    // Interior door card panel (visible from inside in 360° Interior mode)
    const innerCardGeo = trackGeo(new THREE.BoxGeometry(0.04, doorHeight - 0.04, doorLen - 0.12));
    const innerCard = new THREE.Mesh(innerCardGeo, leatherMat);
    innerCard.position.set(side * (halfW - 0.095), dims.clearance + 0.12 + doorHeight / 2, (dims.cabinStart + dims.cabinEnd) / 2);
    root.add(innerCard);

    const armrestGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.055, doorLen * 0.68));
    const armrest = new THREE.Mesh(armrestGeo, ivoryTrimMat);
    armrest.position.set(side * (halfW - 0.12), floorY + 0.44, (dims.cabinStart + dims.cabinEnd) / 2);
    root.add(armrest);

    // Exterior door handles
    [0.18, -0.72].forEach((hz) => {
      const handleGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.032, 0.15));
      const handle = new THREE.Mesh(handleGeo, chromeMat);
      handle.position.set(side * (halfW + 0.01), beltY - 0.11, hz);
      root.add(handle);
    });

    // Side mirrors
    const mirrorStemGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.04, 0.06));
    const mirrorStem = new THREE.Mesh(mirrorStemGeo, trimMat);
    mirrorStem.position.set(side * (halfW + 0.03), beltY + 0.04, dims.cabinStart - 0.18);
    root.add(mirrorStem);

    const mirrorCapGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.1, 0.12));
    const mirrorCap = new THREE.Mesh(mirrorCapGeo, paintMat);
    mirrorCap.position.set(side * (halfW + 0.11), beltY + 0.06, dims.cabinStart - 0.21);
    root.add(mirrorCap);
  });

  // Rear section (hatchback/SUV tailgate OR sedan trunk OR pickup cargo bed)
  const rearLen = Math.max(0.26, dims.cabinEnd - -halfL);
  if (dims.isPickup) {
    // Open pickup bed walls
    const bedWallH = 0.52;
    [-1, 1].forEach((side) => {
      const wallGeo = trackGeo(new THREE.BoxGeometry(0.09, bedWallH, rearLen));
      const wall = new THREE.Mesh(wallGeo, paintMat);
      wall.position.set(side * (halfW - 0.045), dims.clearance + 0.16 + bedWallH / 2, -halfL + rearLen / 2);
      root.add(wall);
    });
    const tailgateGeo = trackGeo(new THREE.BoxGeometry(dims.width - 0.08, bedWallH, 0.1));
    const tailgate = new THREE.Mesh(tailgateGeo, paintMat);
    tailgate.position.set(0, dims.clearance + 0.16 + bedWallH / 2, -halfL + 0.05);
    root.add(tailgate);
  } else {
    const rearBodyH = beltY - dims.clearance - 0.08;
    const rearGeo = trackGeo(new THREE.BoxGeometry(dims.width - 0.04, rearBodyH, rearLen + 0.12));
    const rearMesh = new THREE.Mesh(rearGeo, paintMat);
    rearMesh.position.set(0, dims.clearance + 0.12 + rearBodyH / 2, -halfL + rearLen / 2);
    rearMesh.castShadow = !isSoftwareGl;
    root.add(rearMesh);
  }

  // Rear bumper & ruby taillights
  const rearBumperGeo = trackGeo(new THREE.BoxGeometry(dims.width - 0.03, 0.23, 0.2));
  const rearBumper = new THREE.Mesh(rearBumperGeo, trimMat);
  rearBumper.position.set(0, dims.clearance + 0.14, -halfL + 0.04);
  root.add(rearBumper);

  [-1, 1].forEach((side) => {
    const tlGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.15, 0.1));
    const tl = new THREE.Mesh(tlGeo, taillightMat);
    tl.position.set(side * (halfW - 0.24), beltY - 0.12, -halfL + 0.02);
    root.add(tl);
  });

  // License Plates (Front & Rear)
  const plateTex = trackTex(createLicensePlateTexture(vehicle.placa, maxAnisotropy));
  const plateMat = trackMat(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 }));
  const frontPlateGeo = trackGeo(new THREE.PlaneGeometry(0.42, 0.12));
  const frontPlate = new THREE.Mesh(frontPlateGeo, plateMat);
  frontPlate.position.set(0, dims.clearance + 0.21, halfL + 0.065);
  root.add(frontPlate);

  const rearPlate = new THREE.Mesh(frontPlateGeo, plateMat);
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, dims.clearance + 0.34, -halfL - 0.065);
  root.add(rearPlate);

  // 3. GREENHOUSE ROOF + PILLARS + PANORAMIC GLAZING
  const roofStart = dims.cabinStart - 0.42;
  const roofEnd = dims.isPickup ? dims.cabinEnd + 0.08 : dims.cabinEnd + 0.22;
  const roofLen = Math.max(1.1, roofStart - roofEnd);
  const roofCenterZ = (roofStart + roofEnd) / 2;
  const roofWidth = dims.width - 0.34;

  // Outer roof shell & inner headliner
  const roofGeo = trackGeo(new THREE.BoxGeometry(roofWidth, 0.055, roofLen));
  const roof = new THREE.Mesh(roofGeo, paintMat);
  roof.position.set(0, dims.roofHeight, roofCenterZ);
  roof.castShadow = !isSoftwareGl;
  root.add(roof);

  const headlinerGeo = trackGeo(new THREE.BoxGeometry(roofWidth - 0.08, 0.03, roofLen - 0.08));
  const headliner = new THREE.Mesh(headlinerGeo, ivoryTrimMat);
  headliner.position.set(0, dims.roofHeight - 0.035, roofCenterZ);
  root.add(headliner);

  // A, B, C Pillars (left & right)
  const createPillar = (x: number, zBot: number, yBot: number, zTop: number, yTop: number, radius = 0.038) => {
    const start = new THREE.Vector3(x, yBot, zBot);
    const end = new THREE.Vector3(x, yTop, zTop);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const pGeo = trackGeo(new THREE.CylinderGeometry(radius, radius * 1.15, len, 8));
    const mesh = new THREE.Mesh(pGeo, trimMat);
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    root.add(mesh);
  };

  [-1, 1].forEach((side) => {
    const botX = side * (halfW - 0.07);
    const topX = side * (roofWidth / 2 - 0.03);
    // A-pillar
    createPillar(topX + side * 0.04, dims.cabinStart - 0.04, beltY, roofStart - 0.02, dims.roofHeight - 0.01, 0.036);
    // B-pillar
    createPillar((botX + topX) * 0.5, -0.05, beltY, -0.08, dims.roofHeight - 0.01, 0.042);
    // C-pillar
    createPillar((botX + topX) * 0.5, dims.cabinEnd + 0.08, beltY, roofEnd + 0.04, dims.roofHeight - 0.01, 0.048);
  });

  // Windshield (angled glass)
  const wsBot = new THREE.Vector3(0, beltY, dims.cabinStart - 0.02);
  const wsTop = new THREE.Vector3(0, dims.roofHeight - 0.01, roofStart);
  const wsVec = new THREE.Vector3().subVectors(wsTop, wsBot);
  const wsLen = wsVec.length();
  const wsGeo = trackGeo(new THREE.PlaneGeometry(roofWidth - 0.04, wsLen));
  const windshield = new THREE.Mesh(wsGeo, glassMat);
  windshield.position.copy(wsBot).addScaledVector(wsVec, 0.5);
  windshield.lookAt(wsBot.clone().add(new THREE.Vector3(0, wsVec.z, -wsVec.y)));
  root.add(windshield);

  // Side windows & rear window
  const sideWinH = dims.roofHeight - beltY - 0.02;
  [-1, 1].forEach((side) => {
    const swGeo = trackGeo(new THREE.PlaneGeometry(roofLen + 0.12, sideWinH));
    const sw = new THREE.Mesh(swGeo, glassMat);
    sw.rotation.y = side * (Math.PI / 2);
    sw.position.set(side * ((halfW + roofWidth / 2) * 0.5 - 0.04), beltY + sideWinH / 2, roofCenterZ);
    root.add(sw);
  });

  const rwBot = new THREE.Vector3(0, beltY, dims.cabinEnd + 0.06);
  const rwTop = new THREE.Vector3(0, dims.roofHeight - 0.01, roofEnd + 0.02);
  const rwVec = new THREE.Vector3().subVectors(rwTop, rwBot);
  const rwGeo = trackGeo(new THREE.PlaneGeometry(roofWidth - 0.06, rwVec.length()));
  const rearWindow = new THREE.Mesh(rwGeo, glassMat);
  rearWindow.position.copy(rwBot).addScaledVector(rwVec, 0.5);
  rearWindow.lookAt(rwBot.clone().add(new THREE.Vector3(0, -rwVec.z, rwVec.y)));
  root.add(rearWindow);

  // Optional Roof Rails (SUV/Pickup) or Rear Sport Spoiler (Sport)
  if (dims.hasRoofRails) {
    [-1, 1].forEach((side) => {
      const railGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.05, roofLen * 0.78));
      const rail = new THREE.Mesh(railGeo, chromeMat);
      rail.position.set(side * (roofWidth / 2 - 0.1), dims.roofHeight + 0.05, roofCenterZ);
      root.add(rail);
    });
  }
  if (dims.hasSpoiler) {
    const wingGeo = trackGeo(new THREE.BoxGeometry(roofWidth + 0.08, 0.035, 0.24));
    const wing = new THREE.Mesh(wingGeo, paintMat);
    wing.position.set(0, dims.roofHeight + 0.07, roofEnd - 0.05);
    wing.rotation.x = -0.14;
    root.add(wing);
  }

  // 4. FOUR ARTICULATED WHEELS + ALLOY RIMS + BORDO CALIPERS
  const frontAxleZ = dims.wheelbase * 0.5 - 0.08;
  const rearAxleZ = -dims.wheelbase * 0.5 - 0.08;
  const wheelY = dims.wheelRadius;
  const wheelPositions: [number, number, number][] = [
    [-halfW + 0.05, wheelY, frontAxleZ],
    [halfW - 0.05, wheelY, frontAxleZ],
    [-halfW + 0.05, wheelY, rearAxleZ],
    [halfW - 0.05, wheelY, rearAxleZ],
  ];

  wheelPositions.forEach(([wx, wy, wz]) => {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(wx, wy, wz);
    const sideSign = wx < 0 ? -1 : 1;

    // Tire
    const tireGeo = trackGeo(new THREE.CylinderGeometry(dims.wheelRadius, dims.wheelRadius, dims.wheelWidth, 28));
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    wheelGroup.add(tire);

    // Alloy Rim Barrel
    const rimRadius = dims.wheelRadius * 0.65;
    const rimGeo = trackGeo(new THREE.CylinderGeometry(rimRadius, rimRadius, dims.wheelWidth + 0.015, 20));
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, trimMat);
    wheelGroup.add(rim);

    // 5 Dual Alloy Spokes
    for (let i = 0; i < 5; i++) {
      const spokeGeo = trackGeo(new THREE.BoxGeometry(0.025, rimRadius * 1.78, 0.036));
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.x = (i * Math.PI) / 5;
      spoke.position.x = sideSign * (dims.wheelWidth * 0.5 + 0.005);
      wheelGroup.add(spoke);
    }

    // Center cap
    const capGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14));
    capGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, bordoMat);
    cap.position.x = sideSign * (dims.wheelWidth * 0.5 + 0.012);
    wheelGroup.add(cap);

    // Caliper
    const caliperGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.14, 0.09));
    const caliper = new THREE.Mesh(caliperGeo, bordoMat);
    caliper.position.set(sideSign * (dims.wheelWidth * 0.25), 0.04, 0.14);
    wheelGroup.add(caliper);

    root.add(wheelGroup);
  });

  // 5. DETAILED 360° CABIN INTERIOR (VISIBLE FROM OUTSIDE & FULL 360° INSIDE)
  const cabinW = dims.width - 0.24;
  const dashZ = dims.cabinStart - 0.24;
  const dashY = floorY + 0.58;

  // Main Dashboard Structure
  const dashGeo = trackGeo(new THREE.BoxGeometry(cabinW, 0.24, 0.42));
  const dash = new THREE.Mesh(dashGeo, leatherMat);
  dash.position.set(0, dashY, dashZ);
  root.add(dash);

  const dashTrimGeo = trackGeo(new THREE.BoxGeometry(cabinW - 0.08, 0.035, 0.43));
  const dashTrim = new THREE.Mesh(dashTrimGeo, ivoryTrimMat);
  dashTrim.position.set(0, dashY - 0.05, dashZ - 0.01);
  root.add(dashTrim);

  // Driver position (Paraguay / MERCOSUR left-hand drive: positive X faces +Z forward)
  const driverX = 0.34;
  const passengerX = -0.34;

  // Instrument Cluster with real odometer CanvasTexture
  const clusterTex = trackTex(createClusterTexture(vehicle, maxAnisotropy));
  const clusterMat = trackMat(
    new THREE.MeshBasicMaterial({ map: clusterTex })
  );
  const clusterGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.12));
  const cluster = new THREE.Mesh(clusterGeo, clusterMat);
  cluster.rotation.y = Math.PI;
  cluster.position.set(driverX, dashY + 0.04, dashZ - 0.215);
  root.add(cluster);

  // Center Infotainment Screen
  const screenTex = trackTex(createInfotainmentTexture(vehicle, maxAnisotropy));
  const screenMat = trackMat(new THREE.MeshBasicMaterial({ map: screenTex }));
  const screenHousingGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.17, 0.03));
  const screenHousing = new THREE.Mesh(screenHousingGeo, trimMat);
  screenHousing.position.set(0, dashY + 0.13, dashZ - 0.16);
  root.add(screenHousing);

  const screenGeo = trackGeo(new THREE.PlaneGeometry(0.25, 0.14));
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.rotation.y = Math.PI;
  screenMesh.position.set(0, dashY + 0.13, dashZ - 0.178);
  root.add(screenMesh);

  // Steering Column + Multi-spoke Steering Wheel
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.24, 12));
  colGeo.rotateX(Math.PI / 2 - 0.28);
  const col = new THREE.Mesh(colGeo, trimMat);
  col.position.set(driverX, dashY + 0.01, dashZ - 0.28);
  root.add(col);

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(driverX, dashY + 0.04, dashZ - 0.38);
  wheelGroup.rotation.x = -0.28;

  const steeringRimGeo = trackGeo(new THREE.TorusGeometry(0.165, 0.021, 10, 28));
  const steeringRim = new THREE.Mesh(steeringRimGeo, leatherMat);
  wheelGroup.add(steeringRim);

  const steeringHubGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 16));
  steeringHubGeo.rotateX(Math.PI / 2);
  const steeringHub = new THREE.Mesh(steeringHubGeo, trimMat);
  wheelGroup.add(steeringHub);

  const logoBadgeGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.046, 12));
  logoBadgeGeo.rotateX(Math.PI / 2);
  const logoBadge = new THREE.Mesh(logoBadgeGeo, goldAccentMat);
  wheelGroup.add(logoBadge);

  [-1, 1].forEach((s) => {
    const spokeG = trackGeo(new THREE.BoxGeometry(0.14, 0.028, 0.022));
    const spokeM = new THREE.Mesh(spokeG, chromeMat);
    spokeM.position.x = s * 0.08;
    wheelGroup.add(spokeM);
  });
  const lowerSpokeGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.14, 0.022));
  const lowerSpoke = new THREE.Mesh(lowerSpokeGeo, chromeMat);
  lowerSpoke.position.y = -0.08;
  wheelGroup.add(lowerSpoke);

  if (isSportCabin) {
    // Paddle shifters behind 3-spoke sport steering wheel
    [-1, 1].forEach((s) => {
      const paddleGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.075, 0.01));
      const paddle = new THREE.Mesh(paddleGeo, chromeMat);
      paddle.position.set(s * 0.115, 0.03, 0.028);
      wheelGroup.add(paddle);
    });
  }
  root.add(wheelGroup);

  // Center Console + Gear Shift Lever (Van uses dash-mounted shifter for open walk-through floor!)
  if (dims.isVan) {
    const dashShiftHousingGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.18, 0.16));
    const dashShiftHousing = new THREE.Mesh(dashShiftHousingGeo, leatherMat);
    dashShiftHousing.position.set(0.06, dashY - 0.14, dashZ - 0.18);
    root.add(dashShiftHousing);

    const vanShaftGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.12, 10));
    vanShaftGeo.rotateX(Math.PI * 0.32);
    const vanShaft = new THREE.Mesh(vanShaftGeo, chromeMat);
    vanShaft.position.set(0.06, dashY - 0.12, dashZ - 0.28);
    root.add(vanShaft);

    const vanKnobGeo = trackGeo(new THREE.SphereGeometry(0.026, 12, 10));
    const vanKnob = new THREE.Mesh(vanKnobGeo, trimMat);
    vanKnob.position.set(0.06, dashY - 0.09, dashZ - 0.33);
    root.add(vanKnob);
  } else {
    const consoleGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.32, 1.05));
    const centerConsole = new THREE.Mesh(consoleGeo, leatherMat);
    centerConsole.position.set(0, floorY + 0.21, dashZ - 0.62);
    root.add(centerConsole);

    const shiftShaftGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.015, 0.14, 10));
    const shiftShaft = new THREE.Mesh(shiftShaftGeo, chromeMat);
    shiftShaft.position.set(0, floorY + 0.42, dashZ - 0.34);
    root.add(shiftShaft);

    const shiftKnobGeo = trackGeo(new THREE.SphereGeometry(0.028, 12, 10));
    const shiftKnob = new THREE.Mesh(shiftKnobGeo, bordoMat);
    shiftKnob.position.set(0, floorY + 0.49, dashZ - 0.34);
    root.add(shiftKnob);
  }

  // Interior Rearview Mirror
  const rvmGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.055, 0.03));
  const rvm = new THREE.Mesh(rvmGeo, trimMat);
  rvm.position.set(0, dims.roofHeight - 0.14, roofStart - 0.12);
  root.add(rvm);

  // Helper to build sculpted automotive seat
  const addSeat = (x: number, z: number, width = 0.48, withBolsters = true) => {
    const seatGroup = new THREE.Group();
    seatGroup.position.set(x, floorY + 0.15, z);

    // Base cushion
    const baseGeo = trackGeo(new THREE.BoxGeometry(width, 0.12, 0.48));
    const base = new THREE.Mesh(baseGeo, leatherMat);
    seatGroup.add(base);

    const centerInsertGeo = trackGeo(new THREE.BoxGeometry(width * 0.64, 0.128, 0.44));
    const centerInsert = new THREE.Mesh(centerInsertGeo, ivoryTrimMat);
    seatGroup.add(centerInsert);

    if (withBolsters) {
      [-1, 1].forEach((b) => {
        const bolGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.15, 0.46));
        const bol = new THREE.Mesh(bolGeo, leatherMat);
        bol.position.set(b * (width * 0.44), 0.02, 0);
        seatGroup.add(bol);
      });
    }

    // Backrest
    const backGeo = trackGeo(new THREE.BoxGeometry(width, 0.58, 0.12));
    const back = new THREE.Mesh(backGeo, leatherMat);
    back.position.set(0, 0.32, -0.2);
    back.rotation.x = -0.14;
    seatGroup.add(back);

    const backCenterGeo = trackGeo(new THREE.BoxGeometry(width * 0.6, 0.52, 0.13));
    const backCenter = new THREE.Mesh(backCenterGeo, ivoryTrimMat);
    backCenter.position.set(0, 0.32, -0.2);
    backCenter.rotation.x = -0.14;
    seatGroup.add(backCenter);

    // Headrest
    const headGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.16, 0.09));
    const head = new THREE.Mesh(headGeo, leatherMat);
    head.position.set(0, 0.68, -0.24);
    seatGroup.add(head);

    root.add(seatGroup);
  };

  const frontSeatZ = dashZ - 0.72;
  addSeat(driverX, frontSeatZ, 0.46, true);
  addSeat(passengerX, frontSeatZ, 0.46, true);

  // 2nd Row Seats
  const row2Z = frontSeatZ - 0.78;
  if (vehicle.pasajeros >= 7) {
    // 2 captain/split seats + middle seat
    addSeat(0.38, row2Z, 0.42, false);
    addSeat(-0.38, row2Z, 0.42, false);
    addSeat(0, row2Z, 0.32, false);
    // 3rd Row when 7+ passengers!
    const row3Z = Math.max(dims.cabinEnd + 0.3, row2Z - 0.66);
    addSeat(0.34, row3Z, 0.4, false);
    addSeat(-0.34, row3Z, 0.4, false);
  } else {
    addSeat(0.36, row2Z, 0.44, false);
    addSeat(0, row2Z, 0.36, false);
    addSeat(-0.36, row2Z, 0.44, false);
  }

  // Camera Anchor Points (Exterior & Interior 360°)
  const centerY = dims.clearance + dims.height * 0.36;
  const driverHeadY = floorY + 0.88;

  return {
    group: root,
    style,
    exteriorAnchors: {
      center: new THREE.Vector3(0, centerY, 0),
      heroCam: new THREE.Vector3(3.85, 1.85, 4.15),
      frontCam: new THREE.Vector3(0.45, 1.45, 5.2),
      sideCam: new THREE.Vector3(5.35, 1.42, 0.1),
      rearCam: new THREE.Vector3(-2.6, 1.75, -4.6),
    },
    interiorAnchors: {
      driverEye: new THREE.Vector3(driverX, driverHeadY, frontSeatZ + 0.08),
      driverLook: new THREE.Vector3(driverX - 0.08, dashY + 0.08, dashZ - 0.12),
      dashEye: new THREE.Vector3(0.04, driverHeadY - 0.06, frontSeatZ + 0.22),
      dashLook: new THREE.Vector3(0, dashY + 0.08, dashZ - 0.12),
      rearEye: new THREE.Vector3(0, driverHeadY - 0.02, frontSeatZ - 0.12),
      rearLook: new THREE.Vector3(0, floorY + 0.65, row2Z - 0.25),
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export interface BuiltShowroomStage {
  group: THREE.Group;
  dispose: () => void;
}

export function buildShowroomStage(isSoftwareGl: boolean): BuiltShowroomStage {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // Showroom dark slate floor
  const floorGeo = new THREE.CircleGeometry(18, 64);
  floorGeo.rotateX(-Math.PI / 2);
  geometries.push(floorGeo);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x151012,
    roughness: 0.42,
    metalness: 0.18,
  });
  materials.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -0.14;
  floorMesh.receiveShadow = !isSoftwareGl;
  group.add(floorMesh);

  // Dealership Turntable Plinth (top sits precisely at y = 0.0)
  const plinthGeo = new THREE.CylinderGeometry(3.25, 3.4, 0.14, 64);
  geometries.push(plinthGeo);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x22191c,
    roughness: 0.34,
    metalness: 0.28,
  });
  materials.push(plinthMat);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = -0.07;
  plinth.receiveShadow = !isSoftwareGl;
  group.add(plinth);

  // Bordó recessed band around turntable edge
  const bordoBandGeo = new THREE.CylinderGeometry(3.33, 3.36, 0.075, 64, 1, true);
  geometries.push(bordoBandGeo);
  const bordoBandMat = new THREE.MeshStandardMaterial({
    color: 0x600010,
    roughness: 0.32,
    metalness: 0.45,
  });
  materials.push(bordoBandMat);
  const bordoBand = new THREE.Mesh(bordoBandGeo, bordoBandMat);
  bordoBand.position.y = -0.072;
  group.add(bordoBand);

  // Gold metallic perimeter ring on turntable top edge
  const goldRingGeo = new THREE.RingGeometry(3.16, 3.24, 64);
  goldRingGeo.rotateX(-Math.PI / 2);
  geometries.push(goldRingGeo);
  const goldRingMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.25,
    metalness: 0.85,
  });
  materials.push(goldRingMat);
  const goldRing = new THREE.Mesh(goldRingGeo, goldRingMat);
  goldRing.position.y = 0.002;
  group.add(goldRing);

  // Soft radial contact shadow directly beneath the vehicle
  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);
  const contactGeo = new THREE.PlaneGeometry(5.6, 3.2);
  contactGeo.rotateX(-Math.PI / 2);
  contactGeo.rotateY(Math.PI / 2);
  geometries.push(contactGeo);
  const contactMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });
  materials.push(contactMat);
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.position.y = 0.004;
  group.add(contactShadow);

  // Subtle architectural dealership light columns at horizon radius
  const finGeo = new THREE.BoxGeometry(0.14, 4.4, 0.36);
  geometries.push(finGeo);
  const finMat = new THREE.MeshStandardMaterial({
    color: 0x2c1b20,
    roughness: 0.5,
    metalness: 0.4,
  });
  materials.push(finMat);

  const stripGeo = new THREE.BoxGeometry(0.05, 3.8, 0.05);
  geometries.push(stripGeo);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    emissive: 0xd4af37,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  materials.push(stripMat);

  const colCount = 12;
  const colRadius = 11.2;
  for (let i = 0; i < colCount; i++) {
    const angle = (i / colCount) * Math.PI * 2;
    const x = Math.cos(angle) * colRadius;
    const z = Math.sin(angle) * colRadius;

    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(x, 2.05, z);
    fin.lookAt(0, 2.05, 0);
    group.add(fin);

    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(x * 0.98, 2.05, z * 0.98);
    strip.lookAt(0, 2.05, 0);
    group.add(strip);
  }

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
