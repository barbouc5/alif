import { useUiLocale } from '../curriculum/UiLocaleContext';
import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const { t: uiTranslate } = useUiLocale();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-[#FFFBEB] px-2 py-1 text-xs font-semibold text-[#92400E]"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{uiTranslate("screens.offlineIndicator.text001")}</span>
    </div>
  );
};
