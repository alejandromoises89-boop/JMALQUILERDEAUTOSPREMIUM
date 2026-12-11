import crypto from 'node:crypto';
import type {
  SmsOverviewResponse,
  SmsReminderLog,
  SmsReminderSettings,
  SmsTriggerType,
  SmsUpcomingPickup,
} from '../types.ts';
import { dbStore, isValidYmd } from './store.ts';

const SETTINGS_KEY = 'sms_reminder_settings';
const LOGS_KEY = 'sms_reminder_logs';
const MAX_LOGS = 200;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const INITIAL_DELAY_MS = 15 * 1000;

export const DEFAULT_SMS_TEMPLATE =
  'Hola {cliente}, te recordamos tu retiro en JM Alquiler el {fecha} a las {hora} hs. Vehículo: {auto} (Placa {placa}). Sede Ciudad del Este. ¡Te esperamos!';

const DEFAULT_SETTINGS: SmsReminderSettings = {
  enabled: true,
  hoursBefore: 24,
  defaultCountryCode: '+595',
  template: DEFAULT_SMS_TEMPLATE,
};

export class SmsActionError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'SmsActionError';
    this.statusCode = statusCode;
  }
}

interface TwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber: string;
  messagingServiceSid: string;
}

const TWILIO_SID_RE = /^AC[a-f0-9]{32}$/i;
const TWILIO_MSG_SERVICE_RE = /^MG[a-f0-9]{32}$/i;
const E164_RE = /^\+[1-9]\d{7,14}$/;

function getTwilioConfig(): TwilioConfig | null {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const fromNumber = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const messagingServiceSid = (process.env.TWILIO_MESSAGING_SERVICE_SID || '').trim();

  if (!TWILIO_SID_RE.test(accountSid) || !authToken) {
    return null;
  }
  const hasValidFrom = E164_RE.test(fromNumber);
  const hasValidService = TWILIO_MSG_SERVICE_RE.test(messagingServiceSid);
  if (!hasValidFrom && !hasValidService) {
    return null;
  }
  return {
    accountSid,
    authToken,
    fromNumber: hasValidFrom ? fromNumber : '',
    messagingServiceSid: hasValidService ? messagingServiceSid : '',
  };
}

export function isTwilioConfigured(): boolean {
  return getTwilioConfig() !== null;
}

export function sanitizeCountryCode(raw?: string): string {
  const digits = String(raw || '')
    .trim()
    .replace(/[^\d]/g, '')
    .slice(0, 4);
  if (!digits || digits.startsWith('0')) return '+595';
  return `+${digits}`;
}

export function normalizePhoneToE164(raw: string, defaultCountryCode = '+595'): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  const compact = trimmed.replace(/[\s().-]/g, '');
  let candidate = '';

  if (compact.startsWith('00')) {
    candidate = `+${compact.slice(2).replace(/[^\d]/g, '')}`;
  } else if (compact.startsWith('+')) {
    candidate = `+${compact.slice(1).replace(/[^\d]/g, '')}`;
  } else {
    const digits = compact.replace(/[^\d]/g, '');
    if (digits.length < 6) return null;
    const cc = sanitizeCountryCode(defaultCountryCode);
    const ccDigits = cc.slice(1);
    if (digits.startsWith(ccDigits) && digits.length >= ccDigits.length + 7) {
      candidate = `+${digits}`;
    } else if (digits.startsWith('0')) {
      candidate = `+${ccDigits}${digits.slice(1)}`;
    } else {
      candidate = `+${ccDigits}${digits}`;
    }
  }

  return E164_RE.test(candidate) ? candidate : null;
}

export function maskPhone(value?: string | null): string | null {
  const s = String(value || '').trim();
  if (!s) return null;
  if (s.length <= 6) return s;
  return `${s.slice(0, 4)}••••${s.slice(-3)}`;
}

function getAsuncionOffsetForDate(refDate: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Asuncion',
      timeZoneName: 'shortOffset',
    }).formatToParts(refDate);
    const tz = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    const match = tz.match(/^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/);
    if (match) {
      const sign = match[1];
      const hh = match[2].padStart(2, '0');
      const mm = (match[3] || '00').padStart(2, '0');
      return `${sign}${hh}:${mm}`;
    }
  } catch {
    // Fallback below
  }
  return '-03:00';
}

function normalizeTimeHm(raw?: string): string {
  const match = String(raw || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '09:00';
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function computeHoursUntilPickup(inicioYmd: string, horaInicio?: string, nowMs = Date.now()): number {
  if (!isValidYmd(inicioYmd)) return -9999;
  const hm = normalizeTimeHm(horaInicio);
  const probe = new Date(`${inicioYmd}T12:00:00Z`);
  const offset = getAsuncionOffsetForDate(probe);
  const pickupMs = Date.parse(`${inicioYmd}T${hm}:00${offset}`);
  if (Number.isNaN(pickupMs)) return -9999;
  return (pickupMs - nowMs) / 3_600_000;
}

function formatDisplayDateEs(ymd: string): string {
  if (!isValidYmd(ymd)) return ymd;
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

function renderTemplate(
  template: string,
  vars: { cliente: string; auto: string; placa: string; fecha: string; hora: string }
): string {
  const tokens: Record<string, string> = {
    '{cliente}': vars.cliente,
    '{auto}': vars.auto,
    '{placa}': vars.placa,
    '{fecha}': vars.fecha,
    '{hora}': vars.hora,
  };
  return template
    .replace(/\{(cliente|auto|placa|fecha|hora)\}/g, (match) => tokens[match] ?? match)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 640);
}

function sanitizeSettings(raw: any): SmsReminderSettings {
  const hoursRaw = Number(raw?.hoursBefore);
  const hoursBefore = Number.isFinite(hoursRaw)
    ? Math.min(72, Math.max(1, Math.round(hoursRaw)))
    : DEFAULT_SETTINGS.hoursBefore;
  const templateRaw = typeof raw?.template === 'string' ? raw.template.trim() : '';
  const template = templateRaw.length > 0 ? templateRaw.slice(0, 480) : DEFAULT_SETTINGS.template;

  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_SETTINGS.enabled,
    hoursBefore,
    defaultCountryCode: sanitizeCountryCode(raw?.defaultCountryCode || DEFAULT_SETTINGS.defaultCountryCode),
    template,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

function sanitizeLogs(raw: any): SmsReminderLog[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
    .slice(0, MAX_LOGS) as SmsReminderLog[];
}

async function sendViaTwilio(
  config: TwilioConfig,
  toE164: string,
  body: string
): Promise<{ sid: string }> {
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
    config.accountSid
  )}/Messages.json`;

  const params = new URLSearchParams();
  params.set('To', toE164);
  params.set('Body', body);
  if (config.messagingServiceSid) {
    params.set('MessagingServiceSid', config.messagingServiceSid);
  } else {
    params.set('From', config.fromNumber);
  }

  const credentials = Buffer.from(`${config.accountSid}:${config.authToken}`, 'utf8').toString('base64');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: params.toString(),
      signal: controller.signal,
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      const safeDetail =
        typeof data?.message === 'string' && data.message.trim()
          ? data.message.trim().slice(0, 180)
          : `Error HTTP ${response.status} del proveedor SMS.`;
      throw new SmsActionError(safeDetail, 502);
    }

    return { sid: String(data?.sid || '') };
  } catch (err: any) {
    if (err instanceof SmsActionError) throw err;
    if (err?.name === 'AbortError') {
      throw new SmsActionError('Tiempo de espera agotado al contactar el servicio SMS.', 504);
    }
    throw new SmsActionError('No se pudo conectar con el servicio de envío SMS.', 502);
  } finally {
    clearTimeout(timeout);
  }
}

let isRunningCheck = false;
let schedulerTimer: NodeJS.Timeout | null = null;
let lastCheckAt: string | null = null;

async function appendLog(entry: SmsReminderLog): Promise<void> {
  const existing = sanitizeLogs(await dbStore.getSetting(LOGS_KEY));
  const updated = [entry, ...existing].slice(0, MAX_LOGS);
  await dbStore.setSetting(LOGS_KEY, updated);
}

export const smsService = {
  async getSettings(): Promise<SmsReminderSettings> {
    const raw = await dbStore.getSetting(SETTINGS_KEY);
    return sanitizeSettings(raw);
  },

  async saveSettings(patch: Partial<SmsReminderSettings>): Promise<SmsReminderSettings> {
    const current = await this.getSettings();
    const next = sanitizeSettings({
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    await dbStore.setSetting(SETTINGS_KEY, next);
    return next;
  },

  async getLogs(): Promise<SmsReminderLog[]> {
    return sanitizeLogs(await dbStore.getSetting(LOGS_KEY));
  },

  async getOverview(): Promise<SmsOverviewResponse> {
    const [settings, logs, adminData] = await Promise.all([
      this.getSettings(),
      this.getLogs(),
      dbStore.getAdminData(),
    ]);

    const config = getTwilioConfig();
    const nowMs = Date.now();
    const plateByVehicleId = new Map(adminData.fleet.map((v) => [v.id, v.placa]));
    const plateByName = new Map(adminData.fleet.map((v) => [v.nombre, v.placa]));

    const upcoming: SmsUpcomingPickup[] = [];

    for (const r of adminData.reservations) {
      if (r.status === 'Cancelada' || r.status === 'Completada' || r.status === 'En Curso') {
        continue;
      }
      const horaInicio = normalizeTimeHm(r.horaInicio);
      const hoursUntilPickup = computeHoursUntilPickup(r.inicio, horaInicio, nowMs);
      // Include upcoming pickups starting within the next 14 days (and grace of 1h recent)
      if (hoursUntilPickup < -1 || hoursUntilPickup > 14 * 24) {
        continue;
      }

      const pickupKey = `${r.inicio}T${horaInicio}`;
      const phoneE164 = normalizePhoneToE164(r.celular, settings.defaultCountryCode);
      const placa = plateByVehicleId.get(r.vehicleId) || plateByName.get(r.auto) || 'A confirmar';
      const previewMessage = renderTemplate(settings.template, {
        cliente: r.cliente.trim() || 'Cliente',
        auto: r.auto,
        placa,
        fecha: formatDisplayDateEs(r.inicio),
        hora: horaInicio,
      });

      const matchingLogs = logs.filter(
        (l) => l.reservationId === r.id && l.pickupKey === pickupKey
      );
      const reminderSent = matchingLogs.some((l) => l.status === 'sent');
      const lastLog = matchingLogs[0] || null;

      upcoming.push({
        reservationId: r.id,
        cliente: r.cliente,
        phoneRaw: r.celular,
        phoneE164,
        auto: r.auto,
        placa,
        inicio: r.inicio,
        horaInicio,
        pickupKey,
        status: r.status,
        hoursUntilPickup: Math.round(hoursUntilPickup * 10) / 10,
        inWindow: hoursUntilPickup > 0 && hoursUntilPickup <= settings.hoursBefore,
        previewMessage,
        reminderSent,
        lastLog,
      });
    }

    upcoming.sort((a, b) => a.hoursUntilPickup - b.hoursUntilPickup);

    return {
      providerConfigured: config !== null,
      fromNumberMasked: config
        ? config.fromNumber
          ? maskPhone(config.fromNumber)
          : `Servicio ${config.messagingServiceSid.slice(0, 6)}…${config.messagingServiceSid.slice(-4)}`
        : null,
      settings,
      upcoming,
      logs,
      lastCheckAt,
    };
  },

  async sendReminderForReservation(
    reservationId: string,
    customMessage?: string,
    trigger: SmsTriggerType = 'manual'
  ): Promise<SmsReminderLog> {
    const config = getTwilioConfig();
    if (!config) {
      throw new SmsActionError(
        'El envío automático de SMS requiere configurar TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN y TWILIO_FROM_NUMBER en las variables seguras del servidor.',
        400
      );
    }

    const [settings, adminData] = await Promise.all([
      this.getSettings(),
      dbStore.getAdminData(),
    ]);

    const reservation = adminData.reservations.find((r) => r.id === reservationId);
    if (!reservation) {
      throw new SmsActionError('Reserva no encontrada.', 404);
    }
    if (reservation.status === 'Cancelada' || reservation.status === 'Completada') {
      throw new SmsActionError('No se puede enviar recordatorio a una reserva cancelada o completada.', 400);
    }

    const phoneE164 = normalizePhoneToE164(reservation.celular, settings.defaultCountryCode);
    if (!phoneE164) {
      throw new SmsActionError(
        `El número "${reservation.celular || 'vacío'}" no tiene un formato telefónico válido.`,
        400
      );
    }

    const horaInicio = normalizeTimeHm(reservation.horaInicio);
    const pickupKey = `${reservation.inicio}T${horaInicio}`;
    const vehicle = adminData.fleet.find(
      (v) => v.id === reservation.vehicleId || v.nombre === reservation.auto
    );
    const placa = vehicle?.placa || 'A confirmar';

    const messageText =
      typeof customMessage === 'string' && customMessage.trim().length > 0
        ? customMessage.trim().slice(0, 640)
        : renderTemplate(settings.template, {
            cliente: reservation.cliente.trim() || 'Cliente',
            auto: reservation.auto,
            placa,
            fecha: formatDisplayDateEs(reservation.inicio),
            hora: horaInicio,
          });

    try {
      const result = await sendViaTwilio(config, phoneE164, messageText);
      const logEntry: SmsReminderLog = {
        id: crypto.randomUUID(),
        reservationId: reservation.id,
        pickupKey,
        cliente: reservation.cliente,
        phone: maskPhone(phoneE164) || phoneE164,
        auto: reservation.auto,
        inicio: reservation.inicio,
        horaInicio,
        message: messageText,
        status: 'sent',
        trigger,
        providerMessageId: result.sid || undefined,
        sentAt: new Date().toISOString(),
      };
      await appendLog(logEntry);
      return logEntry;
    } catch (err: any) {
      const errorMessage =
        err instanceof SmsActionError ? err.message : 'Fallo al despachar el mensaje SMS.';
      const failEntry: SmsReminderLog = {
        id: crypto.randomUUID(),
        reservationId: reservation.id,
        pickupKey,
        cliente: reservation.cliente,
        phone: maskPhone(phoneE164) || phoneE164,
        auto: reservation.auto,
        inicio: reservation.inicio,
        horaInicio,
        message: messageText,
        status: 'failed',
        trigger,
        errorMessage,
        sentAt: new Date().toISOString(),
      };
      await appendLog(failEntry);
      throw err instanceof SmsActionError ? err : new SmsActionError(errorMessage, 502);
    }
  },

  async runDueRemindersCheck(manualTrigger = false): Promise<{
    providerConfigured: boolean;
    enabled: boolean;
    checkedAt: string;
    sent: number;
    failed: number;
    skipped: number;
  }> {
    const checkedAt = new Date().toISOString();
    const settings = await this.getSettings();
    const configured = isTwilioConfigured();

    if (!configured || (!settings.enabled && !manualTrigger)) {
      lastCheckAt = checkedAt;
      return {
        providerConfigured: configured,
        enabled: settings.enabled,
        checkedAt,
        sent: 0,
        failed: 0,
        skipped: 0,
      };
    }

    if (isRunningCheck) {
      return {
        providerConfigured: configured,
        enabled: settings.enabled,
        checkedAt,
        sent: 0,
        failed: 0,
        skipped: 0,
      };
    }

    isRunningCheck = true;
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    try {
      const overview = await this.getOverview();
      for (const item of overview.upcoming) {
        if (!item.inWindow || item.reminderSent) {
          continue;
        }
        if (!item.phoneE164) {
          skipped += 1;
          continue;
        }
        // Avoid retrying automatically every 15m if the same pickup already failed within the last 2 hours
        if (!manualTrigger && item.lastLog?.status === 'failed') {
          const elapsedMs = Date.now() - Date.parse(item.lastLog.sentAt);
          if (Number.isFinite(elapsedMs) && elapsedMs < 2 * 60 * 60 * 1000) {
            skipped += 1;
            continue;
          }
        }
        try {
          await this.sendReminderForReservation(
            item.reservationId,
            undefined,
            manualTrigger ? 'manual' : 'auto'
          );
          sent += 1;
        } catch {
          failed += 1;
        }
      }
      lastCheckAt = new Date().toISOString();
      return {
        providerConfigured: configured,
        enabled: settings.enabled,
        checkedAt: lastCheckAt,
        sent,
        failed,
        skipped,
      };
    } finally {
      isRunningCheck = false;
    }
  },

  startScheduler(): void {
    if (schedulerTimer) return;
    const initial = setTimeout(() => {
      this.runDueRemindersCheck(false).catch(() => undefined);
    }, INITIAL_DELAY_MS);
    initial.unref();

    schedulerTimer = setInterval(() => {
      this.runDueRemindersCheck(false).catch(() => undefined);
    }, CHECK_INTERVAL_MS);
    schedulerTimer.unref();
  },
};
