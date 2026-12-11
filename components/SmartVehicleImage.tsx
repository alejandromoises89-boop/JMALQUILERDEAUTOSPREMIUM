import React, { useEffect, useState } from 'react';
import { getLocalVehicleFallback, isStockReferenceUrl } from '../utils/vehicleImages';

interface SmartVehicleImageProps {
  src?: string;
  alt: string;
  vehicleId?: string;
  vehicleName?: string;
  vehicleColor?: string;
  fallbackSrc?: string;
  className?: string;
}

export const SmartVehicleImage: React.FC<SmartVehicleImageProps> = ({
  src,
  alt,
  vehicleId,
  vehicleName,
  vehicleColor,
  fallbackSrc,
  className = '',
}) => {
  const resolvedFallback =
    fallbackSrc || getLocalVehicleFallback(vehicleId, vehicleName || alt, vehicleColor);
  const [activeSrc, setActiveSrc] = useState<string>(() => {
    const clean = String(src || '').trim();
    if (!clean) return resolvedFallback;
    // Skip remote fragile stock seed URLs (e.g. legacy i.ibb.co) and render bundled reference asset directly
    if (/^https?:\/\//i.test(clean) && isStockReferenceUrl(clean)) {
      return resolvedFallback;
    }
    if (!/^https?:\/\//i.test(clean)) {
      return clean;
    }
    return resolvedFallback;
  });

  useEffect(() => {
    const clean = String(src || '').trim();
    if (!clean || clean === resolvedFallback) {
      setActiveSrc(resolvedFallback);
      return;
    }

    if (/^https?:\/\//i.test(clean) && isStockReferenceUrl(clean)) {
      setActiveSrc(resolvedFallback);
      return;
    }

    // Non-remote local/data URLs can be applied directly
    if (!/^https?:\/\//i.test(clean)) {
      setActiveSrc(clean);
      return;
    }

    setActiveSrc(resolvedFallback);
    let cancelled = false;
    const probe = new Image();
    probe.referrerPolicy = 'no-referrer';

    const timer = window.setTimeout(() => {
      cancelled = true;
    }, 3500);

    probe.onload = () => {
      window.clearTimeout(timer);
      if (!cancelled && probe.naturalWidth > 0) {
        setActiveSrc(clean);
      }
    };

    probe.onerror = () => {
      window.clearTimeout(timer);
    };

    probe.src = clean;

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [src, resolvedFallback]);

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (activeSrc !== resolvedFallback) {
          setActiveSrc(resolvedFallback);
        }
      }}
      className={className}
    />
  );
};
