import { CORPORATE_WA } from '../constants';
import { ExchangeRates, Reservation, Vehicle } from '../types';
import { formatDisplayDate } from './dateUtils';

/**
 * Normalizes Paraguay/Brazil/Mercosur phone numbers into clean WhatsApp digits.
 */
export function normalizeWhatsAppPhone(rawPhone?: string): string {
  const digits = String(rawPhone || '').replace(/\D+/g, '');
  if (!digits) return '';

  // Paraguayan mobile starting with 09xxxxxxxx -> 5959xxxxxxxx
  if (digits.startsWith('09') && digits.length >= 10) {
    return `595${digits.slice(1)}`;
  }
  // Paraguayan mobile missing country prefix (9xxxxxxxx)
  if (digits.length === 9 && digits.startsWith('9')) {
    return `595${digits}`;
  }
  // Stripped leading 00
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  return digits;
}

/**
 * Instant confirmation message sent directly to the CLIENT's WhatsApp.
 */
export function buildClientConfirmationWhatsAppUrl(params: {
  reservation: Reservation;
  vehicle?: Vehicle | null;
  rates: ExchangeRates;
}): string {
  const { reservation, vehicle, rates } = params;
  const clientDigits = normalizeWhatsAppPhone(reservation.celular);
  const targetPhone = clientDigits.length >= 8 ? clientDigits : CORPORATE_WA;
  const code = reservation.id.slice(0, 8).toUpperCase();
  const saldo = Math.max(0, Number(reservation.total || 0) - Number(reservation.pagado || 0));
  const totalGs = Math.round(Number(reservation.total || 0) * rates.PYG);

  const lines = [
    `*JM ALQUILER · CONFIRMACIÓN DE RESERVA #${code}*`,
    `Estimado/a *${reservation.cliente}*, ¡su reserva ha sido registrada y confirmada!`,
    '',
    `*Unidad:* ${vehicle?.nombre || reservation.auto}`,
    vehicle?.placa ? `*Placa:* ${vehicle.placa} · *Color:* ${vehicle.color}` : '',
    `*Retiro:* ${formatDisplayDate(reservation.inicio)} a las ${reservation.horaInicio || '09:00'} hs`,
    `*Devolución:* ${formatDisplayDate(reservation.fin)} a las ${reservation.horaFin || '09:00'} hs`,
    `*Duración:* ${reservation.dias} día(s)`,
    `*Total contrato:* R$ ${Number(reservation.total || 0).toFixed(2)} (aprox. Gs. ${totalGs.toLocaleString('es-PY')})`,
    saldo > 0
      ? `*Pagado:* R$ ${Number(reservation.pagado || 0).toFixed(2)} · *Saldo al retiro:* R$ ${saldo.toFixed(2)}`
      : `*Estado de pago:* Liquidado (R$ ${Number(reservation.pagado || 0).toFixed(2)})`,
    `*Método:* ${reservation.metodoPago}`,
    '',
    `*Sede Central:* Av. Aviadores del Chaco c/ Av. Monseñor Rodríguez, Ciudad del Este.`,
    `Consultas o cambios: +${CORPORATE_WA}`,
  ].filter(Boolean);

  return `https://wa.me/${targetPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Agency notification message sent to JM Alquiler corporate WhatsApp.
 */
export function buildAgencyBookingWhatsAppUrl(params: {
  reservation: Reservation;
  vehicle: Vehicle;
  horaInicio: string;
  horaFin: string;
}): string {
  const { reservation, vehicle, horaInicio, horaFin } = params;
  const message = [
    '*SOLICITUD DE RESERVA — JM ALQUILER*',
    `ID: #${reservation.id.slice(0, 8).toUpperCase()}`,
    `Vehículo: ${vehicle.nombre} (${vehicle.placa})`,
    `Retiro: ${formatDisplayDate(reservation.inicio)} · ${horaInicio} hs`,
    `Devolución: ${formatDisplayDate(reservation.fin)} · ${horaFin} hs`,
    `Días: ${reservation.dias}`,
    `Total: R$ ${reservation.total.toFixed(2)}`,
    `Método: ${reservation.metodoPago}`,
    `Cliente: ${reservation.cliente} (${reservation.ci})`,
  ].join('\n');

  return `https://wa.me/${CORPORATE_WA}?text=${encodeURIComponent(message)}`;
}
