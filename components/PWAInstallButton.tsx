import React, { useState } from 'react';
import {
  Download,
  ExternalLink,
  Laptop,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'drawer';
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // When already running as an installed standalone app on Android, iOS or PC, hide install UI
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        onAction?.();
        return;
      }
      if (result === 'dismissed') return;
    }
    setShowGuideModal(true);
  };

  const buttonClasses =
    variant === 'header'
      ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4AF37]/50 text-[#F6E4A4] text-xs font-semibold hover:bg-white/10 transition-colors whitespace-nowrap shrink-0'
      : variant === 'drawer'
      ? 'w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#600010] dark:bg-[#1E1619] border border-[#D4AF37]/40 text-[#F6E4A4] text-xs font-semibold'
      : 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#151012] text-[#600010] dark:text-[#D4AF37] text-xs font-bold hover:border-[#600010] dark:hover:border-[#D4AF37] transition-colors whitespace-nowrap';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={buttonClasses}
        title="Instalar JM Alquiler como aplicación en Android, iPhone o PC"
      >
        <Download size={14} />
        <span>Instalar App</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#FDFCFB] dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] shadow-2xl overflow-hidden text-[#181214] dark:text-[#F7F2EB]">
            <div className="bg-[#600010] dark:bg-[#1B1316] dark:border-b dark:border-[#D4AF37]/25 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
                  alt="JM Alquiler"
                  className="w-10 h-10 rounded-xl border border-[#D4AF37]/60"
                />
                <div>
                  <h3 id="pwa-guide-title" className="text-base font-bold luxury-title text-white">
                    Instalar JM Alquiler
                  </h3>
                  <p className="text-[11px] text-[#D4AF37]">
                    App nativa para Android, iPhone y PC
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Cerrar"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs leading-relaxed">
              {isInIframe && typeof window !== 'undefined' && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-[#231B10] border border-amber-200 dark:border-[#D4AF37]/40 text-amber-900 dark:text-[#F2DD9F] space-y-2">
                  <p className="font-semibold">
                    Estás viendo la app dentro de un visor incrustado.
                  </p>
                  <p>
                    Para que tu navegador muestre el instalador automático, ábrela primero en una
                    pestaña directa:
                  </p>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] font-semibold hover:bg-[#42000B] dark:hover:bg-[#e2c258]"
                  >
                    <ExternalLink size={13} /> Abrir en navegador completo
                  </a>
                </div>
              )}

              {/* iPhone / iPad (iOS Safari) */}
              <div
                className={`p-4 rounded-xl border ${
                  isIOS
                    ? 'bg-[#F6F3EE] dark:bg-[#1F171A] border-[#600010] dark:border-[#D4AF37]'
                    : 'bg-white dark:bg-[#120D0F] border-[#E5DDD8] dark:border-[#2C2225]'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-[#600010] dark:text-[#D4AF37] mb-1.5">
                  <Smartphone size={15} />
                  <span>iPhone / iPad (Safari)</span>
                  {isIOS && (
                    <span className="ml-auto text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]">
                      Tu dispositivo
                    </span>
                  )}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-neutral-700 dark:text-[#D2C7C3]">
                  <li>
                    Abre este enlace en <strong>Safari</strong> y toca{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#181214] dark:text-[#F7F2EB]">
                      <Share size={12} /> Compartir
                    </span>{' '}
                    en la barra inferior.
                  </li>
                  <li>
                    Desliza y selecciona{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#181214] dark:text-[#F7F2EB]">
                      <PlusSquare size={12} /> Agregar a inicio
                    </span>
                    .
                  </li>
                  <li>
                    Presiona <strong>Agregar</strong> arriba a la derecha.
                  </li>
                </ol>
              </div>

              {/* Android */}
              <div
                className={`p-4 rounded-xl border ${
                  isAndroid
                    ? 'bg-[#F6F3EE] dark:bg-[#1F171A] border-[#600010] dark:border-[#D4AF37]'
                    : 'bg-white dark:bg-[#120D0F] border-[#E5DDD8] dark:border-[#2C2225]'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-[#600010] dark:text-[#D4AF37] mb-1.5">
                  <Smartphone size={15} />
                  <span>Android (Chrome / Edge)</span>
                  {isAndroid && (
                    <span className="ml-auto text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10]">
                      Tu dispositivo
                    </span>
                  )}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-neutral-700 dark:text-[#D2C7C3]">
                  <li>
                    Toca el menú{' '}
                    <span className="inline-flex items-center font-semibold text-[#181214] dark:text-[#F7F2EB]">
                      <MoreVertical size={12} /> (tres puntos)
                    </span>{' '}
                    arriba a la derecha en Chrome.
                  </li>
                  <li>
                    Selecciona <strong>Instalar aplicación</strong> o{' '}
                    <strong>Agregar a la pantalla principal</strong>.
                  </li>
                </ol>
              </div>

              {/* Windows / macOS / Linux PC */}
              <div
                className={`p-4 rounded-xl border ${
                  !isIOS && !isAndroid
                    ? 'bg-[#F6F3EE] dark:bg-[#1F171A] border-[#600010] dark:border-[#D4AF37]'
                    : 'bg-white dark:bg-[#120D0F] border-[#E5DDD8] dark:border-[#2C2225]'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-[#600010] dark:text-[#D4AF37] mb-1.5">
                  <Laptop size={15} />
                  <span>PC Windows / Mac (Chrome o Edge)</span>
                </div>
                <p className="text-neutral-700 dark:text-[#D2C7C3]">
                  Haz clic en el ícono de <strong>Instalar</strong> en el extremo derecho de la
                  barra de direcciones (o en Menú →{' '}
                  <strong>Guardar y compartir → Instalar JM Alquiler</strong>).
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] font-semibold text-xs hover:bg-[#42000B] dark:hover:bg-[#e2c258] transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
