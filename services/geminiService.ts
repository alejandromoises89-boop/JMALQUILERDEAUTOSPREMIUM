import { ExchangeRates } from '../types';
import { apiService } from './apiService';

export const geminiService = {
  analyzeBusiness: async (rates: ExchangeRates): Promise<string> => {
    return apiService.analyzeBusiness(rates);
  },
};
