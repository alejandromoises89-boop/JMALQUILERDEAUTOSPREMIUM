import React, { useEffect, useState } from 'react';
import { getLocalVehicleFallback } from '../utils/vehicleImages';

interface SmartVehicleImageProps {
  src?: string;
  alt: string;
  vehicleId?: string;
  vehicleName?: string;
  fallbackSrc?: string;
  className?: string;
}

export const SmartVehicleImage: React.FC<SmartVehicleImageProps> = ({
  src,
  alt,
  vehicleId,
  vehicleName,
  fallbackSrc,
  className = '',
}) => {
  const resolvedFallback = fallbackSrc || getLocalVehicleFallback(vehicleId, vehicleName || alt);
  const [activeSrc, setActiveSrc] = useState<string>(resolvedFallback);

  useEffect(() => {
    setActiveSrc(resolvedFallback);
    if (!src || src === resolvedFallback) return;

    // Non-remote local/data URLs can be applied directly
    if (!/^https?:\/\//i.test(src)) {
      setActiveSrc(src);
      return;
    }

    let cancelled = false;
    const probe = new Image();
    probe.referrerPolicy = 'no-referrer';

    const timer = window.setTimeout(() => {
      cancelled = true;
    }, 3500);

    probe.onload = () => {
      window.clearTimeout(timer);
      if (!cancelled && probe.naturalWidth > 0) {
        setActiveSrc(src);
      }
    };

    probe.onerror = () => {
      window.clearTimeout(timer);
    };

    probe.src = src;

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
