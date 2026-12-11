import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Save,
  Send,
  Smartphone,
} from 'lucide-react';
import { apiService } from '../services/apiService';
import { SmsOverviewResponse } from '../types';
import { formatDisplayDate } from '../utils/dateUtils';

interface SmsRemindersPanelProps {
  onNotify?: (message: string, tone?: 'ok' | 'err') => void;
}

const TEMPLATE_TOKENS = [
  { token: '{cliente}', label: 'Cliente' },
  { token: '{auto}', label: 'Vehículo' },
  { token: '{placa}', label: 'Placa' },
  { token: '{fecha}', label: 'Fecha' },
  { token: '{hora}', label: 'Hora' },
];

const SAFE_E164_RE = /^\+[1-9]\d{7,14}$/;

function buildDeviceSmsHref(phoneE164: string | null, message: string): string | null {
  if (!phoneE164 || !SAFE_E164_RE.test(phoneE164)) return null;
  return `sms:${phoneE164}?body=${encodeURIComponent(message)}`;
}

function formatCountdown(hours: number): string {
  if (hours <= 0) return 'Retiro inminente';
  if (hours < 1) return `En ${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 24) return `En ${Math.round(hours)} h`;
  const days = Math.floor(hours / 24);
  const remHours = Math.round(hours % 24);
  return remHours > 0 ? `En ${days}d ${remHours}h` : `En ${days}d`;
}

function formatSentTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-PY', {
      timeZone: 'America/Asuncion',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export const SmsRemindersPanel: React.FC<SmsRemindersPanelProps> = ({ onNotify }) => {
  const [overview, setOverview] = useState<SmsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [enabled, setEnabled] = useState(true);
  const [hoursBefore, setHoursBefore] = useState(24);
  const [defaultCountryCode, setDefaultCountryCode] = useState('+595');
  const [template, setTemplate] = useState('');

  const [savingSettings, setSavingSettings] = useState(false);
  const [runningCheck, setRunningCheck] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [expandedPreviewId, setExpandedPreviewId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setError('');
      setLoading(true);
      const data = await apiService.getSmsOverview();
      setOverview(data);
      setEnabled(data.settings.enabled);
      setHoursBefore(data.settings.hoursBefore);
      setDefaultCountryCode(data.settings.defaultCountryCode);
      setTemplate(data.settings.template);
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar el módulo de recordatorios SMS.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiService.saveSmsSettings({
        enabled,
        hoursBefore: Math.min(72, Math.max(1, Math.round(Number(hoursBefore) || 24))),
        defaultCountryCode: defaultCountryCode.trim() || '+595',
        template: template.trim(),
      });
      await loadOverview();
      onNotify?.('Configuración de recordatorios SMS guardada.', 'ok');
    } catch (err: any) {
      onNotify?.(err?.message || 'No se pudo guardar la configuración.', 'err');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunCheck = async () => {
    setRunningCheck(true);
    try {
      const result = await apiService.runSmsReminderCheck();
      await loadOverview();
      if (!result.providerConfigured) {
        onNotify?.('Configura las credenciales SMS en el servidor para activar el envío automático.', 'err');
      } else if (result.sent === 0 && result.failed === 0) {
        onNotify?.('No hay retiros pendientes de aviso dentro de la ventana configurada.', 'ok');
      } else {
        onNotify?.(
          `Revisión completada: ${result.sent} enviado(s)${
            result.failed > 0 ? `, ${result.failed} con error` : ''
          }.`,
          result.failed > 0 && result.sent === 0 ? 'err' : 'ok'
        );
      }
    } catch (err: any) {
      onNotify?.(err?.message || 'Error ejecutando la revisión de SMS.', 'err');
    } finally {
      setRunningCheck(false);
    }
  };

  const handleSendOne = async (reservationId: string, clientName: string) => {
    setSendingId(reservationId);
    try {
      await apiService.sendSmsReminder(reservationId);
      await loadOverview();
      onNotify?.(`Recordatorio SMS enviado a ${clientName}.`, 'ok');
    } catch (err: any) {
      await loadOverview();
      onNotify?.(err?.message || 'No se pudo enviar el recordatorio SMS.', 'err');
    } finally {
      setSendingId(null);
    }
  };

  const insertToken = (token: string) => {
    setTemplate((prev) => {
      const needsSpace = prev.length > 0 && !prev.endsWith(' ');
      return `${prev}${needsSpace ? ' ' : ''}${token}`.slice(0, 480);
    });
  };

  const inWindowPendingCount = overview
    ? overview.upcoming.filter((item) => item.inWindow && !item.reminderSent).length
    : 0;
  const sentTotalCount = overview
    ? overview.logs.filter((entry) => entry.status === 'sent').length
    : 0;
  const segmentCount = Math.max(1, Math.ceil(template.length / 160));

  if (loading && !overview) {
    return (
      <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-10 text-center text-sm text-neutral-500 dark:text-[#A99EA1]">
        Cargando programación de recordatorios SMS...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold luxury-title text-[#181214] dark:text-[#F7F2EB]">
            Recordatorios Automáticos por SMS
          </h2>
          <p className="text-xs text-neutral-500 dark:text-[#A99EA1] mt-1">
            Envío automático {hoursBefore} horas antes de la fecha y hora de retiro (horario de Paraguay).
            {overview?.fromNumberMasked ? ` Remitente activo: ${overview.fromNumberMasked}.` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#1A1416] text-xs font-semibold text-neutral-700 dark:text-[#E5DCD9] hover:bg-[#F6F3EE] dark:hover:bg-[#241B1E] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={handleRunCheck}
            disabled={runningCheck || !overview?.providerConfigured}
            className="px-4 py-2.5 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] hover:bg-[#42000B] dark:hover:bg-[#E2C258] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Send size={14} />
            {runningCheck ? 'Revisando...' : `Enviar pendientes (${hoursBefore}h)`}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Honest Server Secret Requirement Notice */}
      {overview && !overview.providerConfigured && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-[#231B10] border border-amber-200 dark:border-[#D4AF37]/40 text-xs text-amber-950 dark:text-[#F4E1A6] space-y-1.5 leading-relaxed">
          <p className="font-semibold flex items-center gap-2">
            <AlertTriangle size={15} className="text-amber-700 dark:text-[#D4AF37] shrink-0" />
            El despacho automático aún requiere configurar Twilio en el servidor
          </p>
          <p className="text-amber-900/90 dark:text-[#DECFA0]">
            Para activar el envío automático en segundo plano y los botones de disparo directo, define{' '}
            <code className="font-mono font-semibold">TWILIO_ACCOUNT_SID</code>,{' '}
            <code className="font-mono font-semibold">TWILIO_AUTH_TOKEN</code> y{' '}
            <code className="font-mono font-semibold">TWILIO_FROM_NUMBER</code> en las variables seguras
            del servidor. Por seguridad, estas credenciales nunca se solicitan ni guardan desde el navegador.
            Mientras tanto puedes personalizar tu plantilla y usar <strong>SMS manual</strong> desde tu teléfono.
          </p>
        </div>
      )}

      {/* Clean KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
          <p className="text-xs text-neutral-500 dark:text-[#A99EA1]">Próximos retiros (14 días)</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB] mt-1">
            {overview?.upcoming.length ?? 0}
          </p>
        </div>
        <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
          <p className="text-xs text-neutral-500 dark:text-[#A99EA1]">
            Pendientes en ventana ({overview?.settings.hoursBefore ?? 24}h)
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#600010] dark:text-[#D4AF37] mt-1">
            {inWindowPendingCount}
          </p>
        </div>
        <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-5">
          <p className="text-xs text-neutral-500 dark:text-[#A99EA1]">SMS enviados registrados</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {sentTotalCount}
          </p>
        </div>
      </div>

      {/* Main Split: Configuration + Upcoming Pickups */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Settings Form */}
        <form
          onSubmit={handleSaveSettings}
          className="xl:col-span-5 bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4 border-b border-[#EBE4E0] dark:border-[#2B2124] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F6F3EE] dark:bg-[#22191C] text-[#600010] dark:text-[#D4AF37] flex items-center justify-center">
                <Bell size={17} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                  Regla de envío automático
                </h3>
                <p className="text-[11px] text-neutral-500 dark:text-[#9A8E91]">
                  Revisión automática cada 15 minutos sin duplicados
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label="Activar recordatorios automáticos por SMS"
              onClick={() => setEnabled((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                enabled
                  ? 'bg-[#600010] dark:bg-[#D4AF37]'
                  : 'bg-neutral-300 dark:bg-[#3A2E32]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[#140F10] transition-transform ${
                  enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3.5 text-xs">
            <div>
              <label
                htmlFor="sms-hours-before"
                className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1.5"
              >
                Anticipación (horas)
              </label>
              <input
                id="sms-hours-before"
                type="number"
                min={1}
                max={72}
                value={hoursBefore}
                onChange={(e) => setHoursBefore(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] font-mono tabular-nums focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label
                htmlFor="sms-country-code"
                className="block font-semibold text-neutral-700 dark:text-[#D9CFD2] mb-1.5"
              >
                Prefijo por defecto
              </label>
              <input
                id="sms-country-code"
                type="text"
                value={defaultCountryCode}
                onChange={(e) => setDefaultCountryCode(e.target.value)}
                placeholder="+595"
                maxLength={5}
                className="w-full px-3 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] font-mono focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sms-template"
                className="font-semibold text-neutral-700 dark:text-[#D9CFD2]"
              >
                Plantilla del mensaje
              </label>
              <span className="font-mono text-[11px] text-neutral-500 dark:text-[#9A8E91] tabular-nums">
                {template.length}/480 · ~{segmentCount} SMS
              </span>
            </div>

            <textarea
              id="sms-template"
              rows={4}
              maxLength={480}
              required
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD6D0] dark:border-[#362B2E] bg-white dark:bg-[#120D0F] text-[#181214] dark:text-[#F7F2EB] leading-relaxed focus:outline-none focus:border-[#600010] dark:focus:border-[#D4AF37]"
            />

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-neutral-500 dark:text-[#9A8E91] mr-1">Insertar:</span>
              {TEMPLATE_TOKENS.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => insertToken(item.token)}
                  className="px-2 py-1 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] bg-[#FAF8F6] dark:bg-[#1C1518] text-[11px] font-mono text-neutral-700 dark:text-[#E5DCD9] hover:border-[#600010] dark:hover:border-[#D4AF37] transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full py-2.5 px-4 rounded-xl bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] hover:bg-[#42000B] dark:hover:bg-[#E2C258] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <Save size={14} />
            {savingSettings ? 'Guardando...' : 'Guardar configuración'}
          </button>
        </form>

        {/* Upcoming Pickups Queue */}
        <div className="xl:col-span-7 bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EBE4E0] dark:border-[#2B2124] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                Próximos retiros programados
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-[#9A8E91]">
                Reservas activas (confirmadas o pendientes) para los próximos 14 días.
              </p>
            </div>
          </div>

          {!overview || overview.upcoming.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <MessageSquare
                size={24}
                className="mx-auto text-neutral-400 dark:text-[#786D70]"
              />
              <p className="text-sm font-semibold text-neutral-700 dark:text-[#D9CFD2]">
                No hay retiros próximos en los siguientes 14 días.
              </p>
              <p className="text-xs text-neutral-500 dark:text-[#9A8E91]">
                Cuando se registren nuevas reservas, aparecerán aquí para aviso automático 24h antes.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EBE4E0] dark:divide-[#261D20]">
              {overview.upcoming.map((item) => {
                const smsHref = buildDeviceSmsHref(item.phoneE164, item.previewMessage);
                const isSending = sendingId === item.reservationId;
                const isExpanded = expandedPreviewId === item.reservationId;

                return (
                  <div key={item.reservationId} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
                            {item.cliente}
                          </span>
                          <span className="text-xs font-mono text-neutral-500 dark:text-[#A99EA1]">
                            {item.phoneE164 || item.phoneRaw || 'Sin teléfono'}
                          </span>
                          {!item.phoneE164 && (
                            <span className="text-[11px] font-semibold text-red-700 dark:text-red-400 inline-flex items-center gap-1">
                              <AlertTriangle size={12} /> Número inválido
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-[#C7BCB8]">
                          {item.auto} <span className="font-mono">({item.placa})</span> · Retiro{' '}
                          <strong className="font-mono tabular-nums text-[#181214] dark:text-[#F7F2EB]">
                            {formatDisplayDate(item.inicio)} {item.horaInicio} hs
                          </strong>
                        </p>
                      </div>

                      <div className="flex sm:flex-col sm:items-end items-center justify-between gap-1 shrink-0 text-xs">
                        {item.reminderSent ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            <CheckCircle2 size={14} /> Enviado
                          </span>
                        ) : item.inWindow ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#600010] dark:text-[#D4AF37] whitespace-nowrap">
                            <Clock size={14} /> {formatCountdown(item.hoursUntilPickup)} · En ventana
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-neutral-500 dark:text-[#A99EA1] whitespace-nowrap">
                            <Clock size={14} /> {formatCountdown(item.hoursUntilPickup)}
                          </span>
                        )}
                        <span className="text-[11px] text-neutral-500 dark:text-[#9A8E91]">
                          Reserva {item.status.toLowerCase()}
                        </span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-3 rounded-xl bg-[#FAF8F6] dark:bg-[#120D0F] border border-[#E8E1DC] dark:border-[#2D2326] text-xs text-neutral-700 dark:text-[#D9CFD2] leading-relaxed">
                        {item.previewMessage}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPreviewId(isExpanded ? null : item.reservationId)
                        }
                        className="text-xs font-semibold text-[#600010] dark:text-[#D4AF37] hover:underline"
                      >
                        {isExpanded ? 'Ocultar mensaje' : 'Ver vista previa'}
                      </button>

                      <div className="flex items-center gap-2">
                        {smsHref && (
                          <a
                            href={smsHref}
                            className="px-3 py-1.5 rounded-lg border border-[#DFD6D0] dark:border-[#362B2E] bg-[#FAF8F6] dark:bg-[#1C1518] text-xs font-semibold text-neutral-700 dark:text-[#E5DCD9] hover:border-[#600010] dark:hover:border-[#D4AF37] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Smartphone size={13} /> SMS manual
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSendOne(item.reservationId, item.cliente)}
                          disabled={isSending || !overview.providerConfigured || !item.phoneE164}
                          className="px-3 py-1.5 rounded-lg bg-[#600010] dark:bg-[#D4AF37] text-white dark:text-[#140F10] hover:bg-[#42000B] dark:hover:bg-[#E2C258] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          <Send size={13} />
                          {isSending
                            ? 'Enviando...'
                            : item.reminderSent
                            ? 'Reenviar SMS'
                            : 'Enviar SMS'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Dispatch History Table */}
      <div className="bg-white dark:bg-[#151012] border border-[#E5DDD8] dark:border-[#2D2326] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EBE4E0] dark:border-[#2B2124]">
          <h3 className="text-sm font-bold text-[#181214] dark:text-[#F7F2EB]">
            Historial de envíos SMS
          </h3>
        </div>

        {!overview || overview.logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500 dark:text-[#9A8E91]">
            Todavía no se han registrado envíos de recordatorios por SMS.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F6] dark:bg-[#1B1417] text-neutral-500 dark:text-[#A99EA1] border-b border-[#EBE4E0] dark:border-[#2B2124]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Fecha de envío</th>
                  <th className="py-3 px-4 font-semibold">Cliente / Destino</th>
                  <th className="py-3 px-4 font-semibold">Vehículo y retiro</th>
                  <th className="py-3 px-4 font-semibold">Origen</th>
                  <th className="py-3 px-4 font-semibold">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE4E0] dark:divide-[#261D20]">
                {overview.logs.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-[#FAF8F6]/70 dark:hover:bg-[#1C1518]/70 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 dark:text-[#C7BCB8] whitespace-nowrap">
                      {formatSentTimestamp(entry.sentAt)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#181214] dark:text-[#F7F2EB]">
                        {entry.cliente}
                      </p>
                      <p className="font-mono text-[11px] text-neutral-500 dark:text-[#9A8E91]">
                        {entry.phone}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-neutral-800 dark:text-[#E5DCD9]">{entry.auto}</p>
                      <p className="font-mono text-[11px] text-neutral-500 dark:text-[#9A8E91] tabular-nums">
                        {formatDisplayDate(entry.inicio)} · {entry.horaInicio} hs
                      </p>
                    </td>
                    <td className="py-3 px-4 text-neutral-600 dark:text-[#C7BCB8] whitespace-nowrap">
                      {entry.trigger === 'auto' ? 'Automático' : 'Manual'}
                    </td>
                    <td className="py-3 px-4">
                      {entry.status === 'sent' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          <CheckCircle2 size={13} /> Enviado
                        </span>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
                            <AlertTriangle size={13} /> Error
                          </span>
                          {entry.errorMessage && (
                            <p className="text-[11px] text-red-600/90 dark:text-red-300/80 max-w-xs">
                              {entry.errorMessage}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
