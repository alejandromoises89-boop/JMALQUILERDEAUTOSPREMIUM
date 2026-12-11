import { ExchangeRates } from '../types';

const FALLBACK_RATES: ExchangeRates = {
  PYG: 1450.0,
  USD: 0.18,
};

export const currencyService = {
  getRatesFromBRL: async (): Promise<ExchangeRates> => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      const response = await fetch('https://open.er-api.com/v6/latest/BRL', {
        signal: controller ? controller.signal : undefined,
      });
      if (!response.ok) return FALLBACK_RATES;
      const data = await response.json();
      const pyg = Number(data?.rates?.PYG);
      const usd = Number(data?.rates?.USD);
      if (!Number.isFinite(pyg) || !Number.isFinite(usd) || pyg <= 0 || usd <= 0) {
        return FALLBACK_RATES;
      }
      return {
        PYG: Math.round(pyg),
        USD: usd,
      };
    } catch {
      return FALLBACK_RATES;
    } finally {
      if (timer) clearTimeout(timer);
    }
  },
};
