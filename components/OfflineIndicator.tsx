import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-[90] flex items-center gap-2 rounded-xl bg-[#42000B] border border-[#D4AF37]/60 px-3.5 py-2 text-xs font-semibold text-white shadow-xl"
    >
      <WifiOff size={14} className="text-[#D4AF37] shrink-0" />
      <span>Sin conexión — Mostrando catálogo en caché</span>
    </div>
  );
};
