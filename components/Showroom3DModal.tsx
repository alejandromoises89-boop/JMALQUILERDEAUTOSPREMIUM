import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  Camera,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ExchangeRates, Vehicle } from '../types';
import { buildShowroomStage, buildVehicleModel, BuiltVehicleScene } from '../utils/vehicle3DBuilder';
import { getVehicleCabinGallery, getVehicleShowroomDetails } from '../utils/vehicleImages';
import { SmartVehicleImage } from './SmartVehicleImage';

export type ShowroomViewMode = 'exterior' | 'cabina_real';
type ExteriorPreset = 'hero' | 'front' | 'side' | 'rear';
type CabinAngle = 'front' | 'rear' | 'trunk';

interface Showroom3DModalProps {
  vehicles: Vehicle[];
  initialVehicleId?: string;
  initialMode?: ShowroomViewMode;
  rates: ExchangeRates;
  embedded?: boolean;
  onSelectVehicleForBooking?: (vehicle: Vehicle) => void;
  onClose?: () => void;
}

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  active: boolean;
}

export const Showroom3DModal: React.FC<Showroom3DModalProps> = ({
  vehicles,
  initialVehicleId,
  initialMode = 'exterior',
  rates,
  embedded = false,
  onSelectVehicleForBooking,
  onClose,
}) => {
  const safeVehicles = useMemo(() => (vehicles.length > 0 ? vehicles : []), [vehicles]);
  const [selectedId, setSelectedId] = useState<string>(
    () => initialVehicleId || safeVehicles[0]?.id || ''
  );
  const [mode, setMode] = useState<ShowroomViewMode>(initialMode);
  const [extPreset, setExtPreset] = useState<ExteriorPreset>('hero');
  const [autoRotate, setAutoRotate] = useState<boolean>(initialMode === 'exterior');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<string>('');

  // Interactive Real Cabin multi-angle + full pan & zoom (1.0x to 3.2x)
  const [cabinAngle, setCabinAngle] = useState<CabinAngle>('front');
  const [cabinZoom, setCabinZoom] = useState<number>(1.0);
  const [cabinPan, setCabinPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeHotspot, setActiveHotspot] = useState<string>('cockpit');
  const [showHotspots, setShowHotspots] = useState<boolean>(true);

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

  const mountRef = useRef<HTMLDivElement | null>(null);
  const activeVehicle = useMemo(
    () => safeVehicles.find((v) => v.id === selectedId) || safeVehicles[0],
    [safeVehicles, selectedId]
  );

  // Sync if initialVehicleId changes externally
  useEffect(() => {
    if (initialVehicleId && safeVehicles.some((v) => v.id === initialVehicleId)) {
      setSelectedId(initialVehicleId);
    }
  }, [initialVehicleId, safeVehicles]);

  // Reset cabin view cleanly when switching cars
  useEffect(() => {
    setCabinAngle('front');
    setCabinZoom(1.0);
    setCabinPan({ x: 0, y: 0 });
    setActiveHotspot('cockpit');
  }, [activeVehicle?.id]);

  // Reset zoom/pan & focus default hotspot when switching cabin angle
  const handleSelectCabinAngle = (angle: CabinAngle) => {
    setCabinAngle(angle);
    setCabinZoom(1.0);
    setCabinPan({ x: 0, y: 0 });
    setActiveHotspot(angle === 'front' ? 'cockpit' : angle === 'rear' ? 'rear-seats' : 'trunk-cap');
  };

  // Refs bridging React controls to active Three.js scene
  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    builtCar: BuiltVehicleScene | null;
    goal: CameraGoal;
    requestRender: () => void;
    autoRotate: boolean;
  } | null>(null);

  // Initialize Three.js WebGL Showroom once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!probeGl) {
        setWebglError('Tu dispositivo no tiene WebGL habilitado para la vista 3D.');
        return;
      }
      const debugExt = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = debugExt
        ? String(probeGl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
        : '';
      const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });

      const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(pixelRatio);
      const rect = container.getBoundingClientRect();
      renderer.setSize(Math.max(rect.width, 320), Math.max(rect.height, 320));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      if (!isSoftwareGl) {
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x120d0f);
      scene.fog = new THREE.Fog(0x120d0f, 9, 24);

      const camera = new THREE.PerspectiveCamera(
        46,
        Math.max(rect.width, 320) / Math.max(rect.height, 320),
        0.04,
        60
      );
      camera.position.set(3.85, 1.85, 4.15);

      // RoomEnvironment IBL reflections
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();

      // Dealership 3-Point + Softbox Lighting
      const hemi = new THREE.HemisphereLight(0xfef3e6, 0x261519, 0.85);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
      keyLight.position.set(5.5, 7.5, 4.8);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 22;
        const d = 4.2;
        keyLight.shadow.camera.left = -d;
        keyLight.shadow.camera.right = d;
        keyLight.shadow.camera.top = d;
        keyLight.shadow.camera.bottom = -d;
        keyLight.shadow.bias = -0.0005;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xd4af37, 0.95);
      rimLight.position.set(-5.2, 4.2, -5.0);
      scene.add(rimLight);

      const cabinFillLight = new THREE.PointLight(0xfff7ed, 1.35, 4.5);
      cabinFillLight.position.set(0, 1.48, 0.15);
      scene.add(cabinFillLight);

      let softboxLight: THREE.RectAreaLight | null = null;
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        softboxLight = new THREE.RectAreaLight(0xfffaf0, 2.2, 5.2, 2.2);
        softboxLight.position.set(0, 4.4, 0.3);
        softboxLight.lookAt(0, 0.8, 0.3);
        scene.add(softboxLight);
      }

      const stage = buildShowroomStage(isSoftwareGl);
      scene.add(stage.group);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.target.set(0, 0.78, 0);
      controls.minDistance = 2.6;
      controls.maxDistance = 10.5;
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.minPolarAngle = 0.12;
      controls.autoRotate = !isSoftwareGl && initialMode === 'exterior';
      controls.autoRotateSpeed = 0.75;

      const goal: CameraGoal = {
        pos: camera.position.clone(),
        target: controls.target.clone(),
        active: false,
      };

      const maxAnisotropy = isSoftwareGl
        ? 1
        : Math.min(8, renderer.capabilities.getMaxAnisotropy());

      let rafId = 0;
      let renderRequested = false;
      let disposed = false;
      let lastTime = performance.now();

      const requestRender = () => {
        if (disposed || renderRequested) return;
        renderRequested = true;
        rafId = requestAnimationFrame(tick);
      };

      const tick = (now: number) => {
        renderRequested = false;
        if (disposed) return;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsMore = false;

        if (goal.active) {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, lambda, dt);

          const distPos = camera.position.distanceTo(goal.pos);
          const distTarget = controls.target.distanceTo(goal.target);
          if (distPos < 0.012 && distTarget < 0.012) {
            camera.position.copy(goal.pos);
            controls.target.copy(goal.target);
            goal.active = false;
          } else {
            needsMore = true;
          }
        }

        controls.autoRotate = Boolean(sceneRefs.current?.autoRotate && !isSoftwareGl && !goal.active);
        const updated = controls.update();
        if (updated || controls.autoRotate) {
          needsMore = true;
        }

        renderer.render(scene, camera);

        if (isSoftwareGl) {
          const gl = renderer.getContext();
          if (typeof (gl as WebGL2RenderingContext).fenceSync === 'function') {
            const gl2 = gl as WebGL2RenderingContext;
            const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (sync) {
              gl2.flush();
              gl2.deleteSync(sync);
            }
          }
        }

        if (needsMore) {
          requestRender();
        }
      };

      const onControlStart = () => {
        goal.active = false;
        if (sceneRefs.current && sceneRefs.current.autoRotate) {
          sceneRefs.current.autoRotate = false;
          setAutoRotate(false);
        }
        requestRender();
      };

      const onControlChange = () => {
        requestRender();
      };

      controls.addEventListener('start', onControlStart);
      controls.addEventListener('change', onControlChange);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(entry.contentRect.width, 300);
          const h = Math.max(entry.contentRect.height, 260);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        }
      });
      resizeObserver.observe(container);

      sceneRefs.current = {
        scene,
        camera,
        controls,
        renderer,
        isSoftwareGl,
        maxAnisotropy,
        builtCar: null,
        goal,
        requestRender,
        autoRotate: !isSoftwareGl && initialMode === 'exterior',
      };

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', onControlChange);
        controls.dispose();

        if (sceneRefs.current?.builtCar) {
          scene.remove(sceneRefs.current.builtCar.group);
          sceneRefs.current.builtCar.dispose();
        }
        stage.dispose();
        envRT.dispose();
        renderer.dispose();
        sceneRefs.current = null;
      };
    } catch (err: any) {
      setWebglError(err?.message || 'No se pudo inicializar el motor 3D WebGL.');
    }
  }, [initialMode]);

  // Helper to orient camera for Exterior 3D 360° or pause rendering during Cabina Real
  const applyCameraTarget = (
    built: BuiltVehicleScene,
    nextMode: ShowroomViewMode,
    nextExt: ExteriorPreset,
    instant = false
  ) => {
    const ctx = sceneRefs.current;
    if (!ctx) return;

    const { camera, controls, goal, requestRender, isSoftwareGl } = ctx;

    if (nextMode === 'cabina_real') {
      ctx.autoRotate = false;
      requestRender();
      return;
    }

    camera.fov = 46;
    camera.updateProjectionMatrix();
    controls.minDistance = 2.6;
    controls.maxDistance = 10.5;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.rotateSpeed = 0.72;

    const targetVec = built.exteriorAnchors.center.clone();
    const posVec = (
      nextExt === 'front'
        ? built.exteriorAnchors.frontCam
        : nextExt === 'side'
        ? built.exteriorAnchors.sideCam
        : nextExt === 'rear'
        ? built.exteriorAnchors.rearCam
        : built.exteriorAnchors.heroCam
    ).clone();

    if (instant) {
      camera.position.copy(posVec);
      controls.target.copy(targetVec);
      goal.active = false;
      controls.update();
    } else {
      goal.pos.copy(posVec);
      goal.target.copy(targetVec);
      goal.active = true;
    }
    ctx.autoRotate = !isSoftwareGl && autoRotate;

    requestRender();
  };

  // Swap 3D vehicle model whenever selected vehicle changes
  useEffect(() => {
    const ctx = sceneRefs.current;
    if (!ctx || !activeVehicle) return;

    if (ctx.builtCar) {
      ctx.scene.remove(ctx.builtCar.group);
      ctx.builtCar.dispose();
      ctx.builtCar = null;
    }

    const built = buildVehicleModel(activeVehicle, ctx.isSoftwareGl, ctx.maxAnisotropy);
    ctx.scene.add(built.group);
    ctx.builtCar = built;

    applyCameraTarget(built, mode, extPreset, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVehicle?.id, activeVehicle?.color, activeVehicle?.pasajeros, activeVehicle?.placa]);

  // Smooth transition when mode or presets change
  useEffect(() => {
    const ctx = sceneRefs.current;
    if (!ctx || !ctx.builtCar) return;
    applyCameraTarget(ctx.builtCar, mode, extPreset, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, extPreset]);

  // Sync autoRotate toggle
  useEffect(() => {
    const ctx = sceneRefs.current;
    if (!ctx) return;
    ctx.autoRotate = !ctx.isSoftwareGl && autoRotate && mode === 'exterior';
    ctx.requestRender();
  }, [autoRotate, mode]);

  const currentIdx = safeVehicles.findIndex((v) => v.id === activeVehicle?.id);
  const handleStepVehicle = (dir: -1 | 1) => {
    if (safeVehicles.length <= 1) return;
    const nextIdx = (currentIdx + dir + safeVehicles.length) % safeVehicles.length;
    setSelectedId(safeVehicles[nextIdx].id);
  };

  if (!activeVehicle) return null;

  const showroomDetails = getVehicleShowroomDetails(activeVehicle);
  const cabinGallery = getVehicleCabinGallery(activeVehicle);
  const activeCabinPhoto =
    cabinAngle === 'rear'
      ? cabinGallery.rear
      : cabinAngle === 'trunk'
      ? cabinGallery.trunk
      : cabinGallery.front;

  const cabinHotspots = useMemo(() => {
    if (cabinAngle === 'rear') {
      return [
        {
          id: 'rear-seats',
          title: 'Asientos Traseros',
          badge: `${activeVehicle.pasajeros} plazas`,
          detail: showroomDetails.seatingSummary,
          xPct: 50,
          yPct: 56,
        },
        {
          id: 'rear-safety',
          title: 'Confort & Anclajes',
          badge: 'ISOFIX · 3 Puntos',
          detail:
            activeVehicle.seguridad && activeVehicle.seguridad.length > 0
              ? activeVehicle.seguridad.slice(0, 4).join(' · ')
              : 'Cinturones inerciales de 3 puntos y anclajes ISOFIX verificados',
          xPct: 26,
          yPct: 44,
        },
      ];
    }
    if (cabinAngle === 'trunk') {
      return [
        {
          id: 'trunk-cap',
          title: 'Capacidad de Maletero',
          badge: activeVehicle.maletero || 'Amplio Baúl',
          detail: showroomDetails.trunkSummary,
          xPct: 50,
          yPct: 54,
        },
        {
          id: 'trunk-care',
          title: 'Equipamiento & Auxilio',
          badge: activeVehicle.estado,
          detail: activeVehicle.dimensiones
            ? `Dimensiones: ${activeVehicle.dimensiones} · Rueda de auxilio y kit de seguridad incluidos`
            : 'Rueda de auxilio, gato hidráulico y kit vial MERCOSUR incluidos en entrega',
          xPct: 74,
          yPct: 66,
        },
      ];
    }
    return [
      {
        id: 'cockpit',
        title: 'Volante Izq. & Tablero',
        badge: `${activeVehicle.kilometrajeActual.toLocaleString('es-PY')} km`,
        detail: `${showroomDetails.cockpitStyle} · Relojes ${showroomDetails.clusterLabel}`,
        xPct: 30,
        yPct: 46,
      },
      {
        id: 'transmission',
        title: 'Consola & Motor',
        badge: activeVehicle.combustible,
        detail: `${activeVehicle.transmision} · ${activeVehicle.motor}`,
        xPct: 51,
        yPct: 68,
      },
      {
        id: 'condition',
        title: 'Estado Real de Unidad',
        badge: activeVehicle.estado,
        detail: showroomDetails.conditionSummary,
        xPct: 76,
        yPct: 48,
      },
    ];
  }, [activeVehicle, cabinAngle, showroomDetails]);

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
    if (mode !== 'cabina_real') return;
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
    cabinAngle === 'front'
      ? 'Cabina Frontal (Volante Izquierdo)'
      : cabinAngle === 'rear'
      ? 'Parte de Atrás · Plazas Traseras'
      : 'Maletero / Baúl Abierto';

  const wrapperClass = embedded
    ? 'relative w-full h-[600px] sm:h-[660px] rounded-2xl overflow-hidden border border-[#2d2124] bg-[#120d0f] shadow-xl select-none'
    : 'fixed inset-0 z-[90] bg-[#120d0f] flex flex-col select-none';

  return (
    <div className={wrapperClass} role={embedded ? undefined : 'dialog'} aria-modal={embedded ? undefined : 'true'}>
      {/* Dedicated Viewport Container */}
      <div className="relative flex-1 w-full h-full overflow-hidden">
        {/* WebGL Three.js Canvas (kept mounted so mode switches are instant) */}
        <div
          ref={mountRef}
          className={`w-full h-full transition-opacity duration-300 ${
            mode === 'cabina_real' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />

        {/* Photorealistic Model-Matched Interior Showroom Layer (LHD + Rear + Trunk + Full Zoom) */}
        {mode === 'cabina_real' && (
          <div
            ref={cabinStageRef}
            onWheel={handleCabinWheel}
            onDoubleClick={() => (cabinZoom > 1.25 ? resetCabinZoom() : applyCabinZoom(2.1))}
            onPointerDown={handleCabinPointerDown}
            onPointerMove={handleCabinPointerMove}
            onPointerUp={handleCabinPointerUp}
            onPointerCancel={handleCabinPointerUp}
            onPointerLeave={handleCabinPointerUp}
            className="absolute inset-0 bg-[#0e0a0b] overflow-hidden cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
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
                alt={`${angleTitle} - ${activeVehicle.nombre}`}
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-contain select-none"
              />

              {/* Interactive Dealership Inspection Pins on Real Interior */}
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
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-xl text-[11px] font-bold shadow-lg border transition-transform hover:scale-105 whitespace-nowrap flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#D4AF37] text-[#181214] border-white'
                          : 'bg-[#181214]/92 text-white border-[#D4AF37]/60'
                      }`}
                    >
                      <CheckCircle2 size={12} className={isSelected ? 'text-[#600010]' : 'text-[#D4AF37]'} />
                      <span>{spot.title}</span>
                    </button>
                  );
                })}
            </div>

            {/* Active Hotspot Spec Readout + Real Exterior Cutout Thumbnail */}
            <div className="hidden sm:flex absolute top-24 left-4 flex-col gap-2.5 max-w-xs pointer-events-none">
              <div className="pointer-events-auto bg-[#181214]/94 border border-[#D4AF37]/45 rounded-xl p-3 text-white shadow-xl space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                    {selectedHotspot.title}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#600010] text-white">
                    {selectedHotspot.badge}
                  </span>
                </div>
                <p className="text-xs text-white/90 leading-relaxed">{selectedHotspot.detail}</p>
              </div>

              <div className="pointer-events-auto bg-[#181214]/94 border border-white/15 rounded-xl p-2.5 text-white flex items-center gap-3 shadow-lg">
                <SmartVehicleImage
                  src={activeVehicle.img}
                  alt={activeVehicle.nombre}
                  vehicleId={activeVehicle.id}
                  vehicleName={activeVehicle.nombre}
                  className="w-20 h-12 object-contain bg-[#F6F3EE] rounded-lg p-1 shrink-0"
                />
                <div className="min-w-0 text-[11px]">
                  <p className="font-semibold text-white truncate">{angleTitle}</p>
                  <p className="text-white/70 truncate">
                    {activeVehicle.color} · {activeVehicle.motor}
                  </p>
                  <p className="text-[#D4AF37] font-mono">{activeVehicle.estado}</p>
                </div>
              </div>
            </div>

            {/* Full Cabin Zoom & Hotspot Visibility Controls */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-20 right-4 flex items-center gap-1.5 bg-[#181214]/94 border border-white/15 rounded-xl p-1 shadow-xl"
            >
              <button
                type="button"
                onClick={() => applyCabinZoom(cabinZoom - 0.35)}
                disabled={cabinZoom <= 1.0}
                aria-label="Alejar cabina"
                title="Alejar zoom"
                className="p-2 rounded-lg text-white hover:bg-[#600010] disabled:opacity-40 transition-colors"
              >
                <ZoomOut size={15} />
              </button>
              <span className="px-1.5 text-[11px] font-mono font-bold text-[#D4AF37] tabular-nums min-w-[42px] text-center">
                {cabinZoom.toFixed(1)}x
              </span>
              <button
                type="button"
                onClick={() => applyCabinZoom(cabinZoom + 0.35)}
                disabled={cabinZoom >= 3.2}
                aria-label="Acercar cabina"
                title="Acercar zoom"
                className="p-2 rounded-lg text-white hover:bg-[#600010] disabled:opacity-40 transition-colors"
              >
                <ZoomIn size={15} />
              </button>
              {cabinZoom > 1.02 && (
                <button
                  type="button"
                  onClick={resetCabinZoom}
                  aria-label="Restablecer zoom 1x"
                  title="Ver cabina completa (1x)"
                  className="p-2 rounded-lg text-white/85 hover:bg-[#600010] hover:text-white transition-colors"
                >
                  <RotateCcw size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHotspots((prev) => !prev)}
                aria-label={showHotspots ? 'Ocultar etiquetas' : 'Mostrar etiquetas'}
                title={showHotspots ? 'Ocultar etiquetas sobre foto' : 'Mostrar etiquetas sobre foto'}
                className="p-2 rounded-lg text-white/85 hover:bg-[#600010] hover:text-white transition-colors border-l border-white/10"
              >
                {showHotspots ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
        )}

        {webglError && mode !== 'cabina_real' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#120d0f] p-6 text-center text-white">
            <div className="max-w-md space-y-3">
              <p className="text-lg font-bold luxury-title text-[#D4AF37]">Vista 3D no disponible</p>
              <p className="text-sm text-white/75">{webglError}</p>
              <button
                type="button"
                onClick={() => setMode('cabina_real')}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#181214] text-xs font-bold"
              >
                Ver Cabina Real del Modelo
              </button>
            </div>
          </div>
        )}

        {/* Top-Left Compact Vehicle Identity + Fleet Switcher (No backdrop-blur over WebGL) */}
        <div className="absolute top-4 left-4 right-4 sm:right-auto flex flex-wrap items-center justify-between sm:justify-start gap-2.5 pointer-events-none">
          <div className="pointer-events-auto bg-[#181214]/94 border border-[#D4AF37]/40 rounded-xl px-3.5 py-2 text-white flex items-center gap-3 shadow-lg">
            {safeVehicles.length > 1 && (
              <button
                type="button"
                onClick={() => handleStepVehicle(-1)}
                aria-label="Vehículo anterior"
                className="p-1.5 rounded-lg bg-[#2a1e22] hover:bg-[#600010] text-white transition-colors"
              >
                <ChevronLeft size={16} />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37]">
                  {mode === 'cabina_real' ? 'Cabina Real Paraguay' : 'Showroom 3D 360°'}
                </span>
                <span className="text-[10px] font-mono text-white/60">
                  {activeVehicle.placa} · {activeVehicle.color}
                </span>
              </div>
              <p className="text-sm sm:text-base font-bold luxury-title truncate text-white">
                {activeVehicle.nombre}
              </p>
              <p className="text-[11px] text-white/70 font-mono tabular-nums">
                R$ {activeVehicle.precio.toFixed(0)}/día · Gs.{' '}
                {(activeVehicle.precio * rates.PYG).toLocaleString('es-PY')} · {activeVehicle.pasajeros} plazas
              </p>
            </div>
            {safeVehicles.length > 1 && (
              <button
                type="button"
                onClick={() => handleStepVehicle(1)}
                aria-label="Siguiente vehículo"
                className="p-1.5 rounded-lg bg-[#2a1e22] hover:bg-[#600010] text-white transition-colors"
              >
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Top-Right Booking CTA & Close */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          {onSelectVehicleForBooking && (
            <button
              type="button"
              onClick={() => onSelectVehicleForBooking(activeVehicle)}
              className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#c5a12d] text-[#181214] text-xs font-bold shadow-lg transition-colors whitespace-nowrap"
            >
              Reservar esta unidad
            </button>
          )}
          {!embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar showroom 3D"
              className="p-2.5 rounded-xl bg-[#181214]/94 border border-white/20 text-white hover:bg-[#600010] transition-colors shadow-lg"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Bottom Center Collapsible Control Dock (Single Dock) */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[95vw]">
          {dockCollapsed ? (
            <button
              type="button"
              onClick={() => setDockCollapsed(false)}
              className="px-4 py-2 rounded-xl bg-[#181214]/95 border border-[#D4AF37]/45 text-white text-xs font-semibold flex items-center gap-2 shadow-lg hover:bg-[#2a1d21]"
            >
              <SlidersHorizontal size={14} className="text-[#D4AF37]" />
              Mostrar controles 3D / Cabina
            </button>
          ) : (
            <div className="bg-[#181214]/95 border border-[#D4AF37]/35 rounded-2xl p-2.5 sm:p-3 text-white shadow-2xl space-y-2.5 w-full sm:w-auto">
              {/* Row 1: Exterior 3D 360° vs Cabina Real */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 bg-[#251b1e] p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('exterior');
                      setAutoRotate(true);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      mode === 'exterior'
                        ? 'bg-[#600010] text-white'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    <Car size={14} /> Exterior 3D 360°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('cabina_real');
                      setAutoRotate(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      mode === 'cabina_real'
                        ? 'bg-[#D4AF37] text-[#181214]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    <Camera size={14} /> Cabina Real · Maletero
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {mode === 'exterior' && (
                    <button
                      type="button"
                      onClick={() => setAutoRotate((prev) => !prev)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 border transition-colors whitespace-nowrap ${
                        autoRotate
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37]'
                          : 'bg-[#251b1e] border-white/10 text-white/75 hover:text-white'
                      }`}
                    >
                      <RotateCw size={12} /> Girar 360°
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDockCollapsed(true)}
                    title="Minimizar controles"
                    className="p-1.5 rounded-lg bg-[#251b1e] border border-white/10 text-white/70 hover:text-white"
                  >
                    <ChevronDown size={14} />
                  </button>
                </div>
              </div>

              {/* Row 2: Camera Presets OR Cabin Angle Selector + Hint */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                {mode === 'exterior' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'hero', label: 'Vista Concesionaria' },
                      { id: 'front', label: 'Frontal' },
                      { id: 'side', label: 'Lateral' },
                      { id: 'rear', label: 'Trasera' },
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setAutoRotate(false);
                          setExtPreset(preset.id as ExteriorPreset);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                          extPreset === preset.id
                            ? 'bg-white text-[#181214] font-semibold'
                            : 'bg-[#251b1e] text-white/80 hover:bg-[#33262a]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'front', label: 'Cabina Frontal (Volante Izq.)' },
                        { id: 'rear', label: 'Parte de Atrás' },
                        { id: 'trunk', label: 'Maletero / Baúl' },
                      ] as const
                    ).map((ang) => (
                      <button
                        key={ang.id}
                        type="button"
                        onClick={() => handleSelectCabinAngle(ang.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          cabinAngle === ang.id
                            ? 'bg-[#D4AF37] text-[#181214]'
                            : 'bg-[#251b1e] text-white/85 hover:bg-[#33262a]'
                        }`}
                      >
                        {ang.label}
                      </button>
                    ))}
                  </div>
                )}

                <span className="hidden md:inline text-[11px] text-white/55 pl-2">
                  {mode === 'cabina_real'
                    ? 'Rueda / doble clic / pellizca para zoom hasta 3.2x y arrastra por toda la cabina'
                    : 'Arrastra para rotar 360° · Rueda/pellizca para zoom'}
                </span>
              </div>

              {/* Row 3: Quick Fleet Selector */}
              {safeVehicles.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pt-1.5 border-t border-white/10">
                  {safeVehicles.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedId(v.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                        v.id === activeVehicle.id
                          ? 'bg-[#600010] text-[#D4AF37] border border-[#D4AF37]/60'
                          : 'bg-[#22191c] text-white/70 hover:text-white'
                      }`}
                    >
                      {v.nombre}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
