
import { ExchangeRates } from '../types';

export const currencyService = {
  getRatesFromBRL: async (): Promise<ExchangeRates> => {
    try {
      // er-api provides reliable latest rates
      const response = await fetch("https://open.er-api.com/v6/latest/BRL");
      const data = await response.json();
      return {
        PYG: Math.round(data.rates.PYG),
        USD: Number(data.rates.USD)
      };
    } catch (error) {
      console.warn("Using fallback exchange rates");
      return {
        PYG: 1450.0,
        USD: 0.18 // ~5.5 BRL per USD
      };
    }
  }
};
