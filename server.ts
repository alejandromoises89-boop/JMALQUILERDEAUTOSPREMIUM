import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  claimInitialAdminPassword,
  getAuthMode,
  requireAdmin,
  verifyAdminLogin,
} from './server/auth.ts';
import { SmsActionError, smsService } from './server/smsService.ts';
import { ConflictError, dbStore } from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGIN || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );

  app.use('/api', (req, res, next) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const normalizedOrigin = originHeader.replace(/\/+$/, '');
    const isProtectedRoute = req.path.startsWith('/admin') || req.path.startsWith('/ai');

    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    let isSameHostOrigin = false;
    if (normalizedOrigin && reqHost) {
      try {
        isSameHostOrigin = new URL(normalizedOrigin).host.toLowerCase() === reqHost;
      } catch {
        isSameHostOrigin = false;
      }
    }

    if (isProtectedRoute) {
      if (normalizedOrigin) {
        if (isSameHostOrigin || allowedOrigins.has(normalizedOrigin)) {
          res.setHeader('Access-Control-Allow-Origin', originHeader);
          res.setHeader('Vary', 'Origin');
        } else if (req.method === 'OPTIONS') {
          return res.sendStatus(403);
        }
      }
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  // --- HEALTH CHECK ---
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storageBackend: dbStore.isSupabaseEnabled() ? 'supabase' : 'local',
    });
  });

  // --- AUTH ENDPOINTS ---
  app.get('/api/auth/status', async (_req, res) => {
    try {
      const mode = await getAuthMode();
      res.json({ mode, configured: mode !== 'unclaimed' });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error verificando autenticación.' });
    }
  });

  app.post('/api/auth/claim', async (req, res) => {
    try {
      const { passcode } = req.body || {};
      const token = await claimInitialAdminPassword(String(passcode || ''));
      res.json({ token });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'No se pudo configurar la clave.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { passcode } = req.body || {};
      const token = await verifyAdminLogin(String(passcode || ''));
      if (!token) {
        return res.status(401).json({ error: 'Credencial incorrecta.' });
      }
      res.json({ token });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error iniciando sesión.' });
    }
  });

  // --- PUBLIC CATALOG & BOOKING ENDPOINTS ---
  app.get('/api/public/catalog', async (_req, res) => {
    try {
      const data = await dbStore.getPublicCatalog();
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error cargando catálogo.' });
    }
  });

  app.get('/api/public/client-benefit', async (req, res) => {
    try {
      const ci = String(req.query.ci || '');
      const result = await dbStore.lookupFixedClientBenefit(ci);
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error verificando cliente.' });
    }
  });

  app.post('/api/reservations', async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.vehicleId || !body.cliente || !body.ci || !body.celular || !body.inicio || !body.fin) {
        return res.status(400).json({ error: 'Faltan campos obligatorios para procesar la reserva.' });
      }
      const created = await dbStore.createReservation(
        {
          vehicleId: String(body.vehicleId),
          cliente: String(body.cliente),
          ci: String(body.ci),
          celular: String(body.celular),
          direccion: body.direccion ? String(body.direccion) : undefined,
          inicio: String(body.inicio),
          fin: String(body.fin),
          horaInicio: body.horaInicio ? String(body.horaInicio) : '09:00',
          horaFin: body.horaFin ? String(body.horaFin) : '09:00',
          metodoPago: body.metodoPago || 'PIX',
          signature: body.signature ? String(body.signature) : undefined,
          comprobante: body.comprobante ? String(body.comprobante) : undefined,
          notas: body.notas ? String(body.notas) : undefined,
        },
        false
      );
      res.status(201).json(created);
    } catch (error: any) {
      if (error instanceof ConflictError) {
        return res.status(409).json({ error: error.message, conflict: error.conflict });
      }
      res.status(400).json({ error: error.message || 'No se pudo registrar la reserva.' });
    }
  });

  // --- PROTECTED ADMIN ENDPOINTS ---
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const data = await dbStore.getAdminData();
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error cargando datos administrativos.' });
    }
  });

  app.post('/api/admin/reservations', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.vehicleId || !body.cliente || !body.inicio || !body.fin) {
        return res.status(400).json({ error: 'Complete vehículo, cliente y rango de fechas.' });
      }
      const created = await dbStore.createReservation(
        {
          vehicleId: String(body.vehicleId),
          clientId: body.clientId ? String(body.clientId) : undefined,
          cliente: String(body.cliente),
          ci: String(body.ci || 'S/D'),
          celular: String(body.celular || 'S/D'),
          direccion: body.direccion ? String(body.direccion) : undefined,
          inicio: String(body.inicio),
          fin: String(body.fin),
          horaInicio: body.horaInicio || '09:00',
          horaFin: body.horaFin || '09:00',
          metodoPago: body.metodoPago || 'Efectivo',
          status: body.status || 'Confirmada',
          pagado: Number(body.pagado ?? 0),
          depositoBrl: Number(body.depositoBrl ?? 0),
          depositoEstado: body.depositoEstado || 'Pendiente',
          overrideTotalBrl: body.overrideTotalBrl !== undefined ? Number(body.overrideTotalBrl) : undefined,
          notas: body.notas ? String(body.notas) : undefined,
        },
        true
      );
      res.status(201).json(created);
    } catch (error: any) {
      if (error instanceof ConflictError) {
        return res.status(409).json({ error: error.message, conflict: error.conflict });
      }
      res.status(400).json({ error: error.message || 'Error creando reserva.' });
    }
  });

  app.patch('/api/admin/reservations/:id', requireAdmin, async (req, res) => {
    try {
      const updated = await dbStore.updateReservation(String(req.params.id), req.body || {});
      res.json(updated);
    } catch (error: any) {
      if (error instanceof ConflictError) {
        return res.status(409).json({ error: error.message, conflict: error.conflict });
      }
      res.status(400).json({ error: error.message || 'Error actualizando reserva.' });
    }
  });

  app.delete('/api/admin/reservations/:id', requireAdmin, async (req, res) => {
    try {
      await dbStore.deleteReservation(String(req.params.id));
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error eliminando reserva.' });
    }
  });

  app.post('/api/admin/vehicles', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      const created = await dbStore.upsertVehicle({
        ...body,
        id: body.id ? String(body.id) : crypto.randomUUID(),
      });
      res.status(201).json(created);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error creando unidad.' });
    }
  });

  app.put('/api/admin/vehicles/:id', requireAdmin, async (req, res) => {
    try {
      const updated = await dbStore.upsertVehicle({ ...req.body, id: String(req.params.id) });
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando unidad.' });
    }
  });

  app.patch('/api/admin/vehicles/:id/status', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      const estado =
        body.estado === 'En Taller'
          ? 'En Taller'
          : body.estado === 'Alquilado'
          ? 'Alquilado'
          : 'Disponible';
      const mode = body.mode === 'auto' ? 'auto' : 'manual';
      const updated = await dbStore.setVehicleStatus(String(req.params.id), estado, mode);
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando estado de la unidad.' });
    }
  });

  app.delete('/api/admin/vehicles/:id', requireAdmin, async (req, res) => {
    try {
      await dbStore.deleteVehicle(String(req.params.id));
      res.json({ ok: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error eliminando unidad.' });
    }
  });

  app.post('/api/admin/clients', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.fullName || !body.documentId || !body.phone) {
        return res.status(400).json({ error: 'Nombre, documento y teléfono son obligatorios.' });
      }
      const saved = await dbStore.createOrUpdateFixedClient(body);
      res.status(201).json(saved);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error guardando cliente fijo.' });
    }
  });

  app.delete('/api/admin/clients/:id', requireAdmin, async (req, res) => {
    try {
      await dbStore.deleteFixedClient(String(req.params.id));
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error eliminando cliente.' });
    }
  });

  app.post('/api/admin/expenses', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.descripcion || body.monto === undefined) {
        return res.status(400).json({ error: 'Descripción y monto son obligatorios.' });
      }
      const created = await dbStore.addExpense(body);
      res.status(201).json(created);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error registrando gasto.' });
    }
  });

  app.patch('/api/admin/expenses/:id', requireAdmin, async (req, res) => {
    try {
      const updated = await dbStore.updateExpense(String(req.params.id), req.body || {});
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando gasto.' });
    }
  });

  app.delete('/api/admin/expenses/:id', requireAdmin, async (req, res) => {
    try {
      await dbStore.deleteExpense(String(req.params.id));
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error eliminando gasto.' });
    }
  });

  app.post('/api/admin/maintenance', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.vehicleId || !body.descripcion || !body.tipo) {
        return res.status(400).json({ error: 'Vehículo, tipo y descripción del servicio son obligatorios.' });
      }
      const created = await dbStore.addMaintenanceLog(body);
      res.status(201).json(created);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error registrando servicio mecánico.' });
    }
  });

  app.patch('/api/admin/maintenance/:id', requireAdmin, async (req, res) => {
    try {
      const updated = await dbStore.updateMaintenanceLog(String(req.params.id), req.body || {});
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando registro mecánico.' });
    }
  });

  app.delete('/api/admin/maintenance/:id', requireAdmin, async (req, res) => {
    try {
      await dbStore.deleteMaintenanceLog(String(req.params.id));
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error eliminando registro mecánico.' });
    }
  });

  // --- AUTOMATED 24H SMS REMINDERS (ADMIN) ---
  app.get('/api/admin/sms', requireAdmin, async (_req, res) => {
    try {
      const overview = await smsService.getOverview();
      res.json(overview);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error cargando módulo de recordatorios SMS.' });
    }
  });

  app.put('/api/admin/sms/settings', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      const updated = await smsService.saveSettings({
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        hoursBefore: body.hoursBefore !== undefined ? Number(body.hoursBefore) : undefined,
        defaultCountryCode:
          typeof body.defaultCountryCode === 'string' ? body.defaultCountryCode : undefined,
        template: typeof body.template === 'string' ? body.template : undefined,
      });
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'No se pudo guardar la configuración SMS.' });
    }
  });

  app.post('/api/admin/sms/send/:reservationId', requireAdmin, async (req, res) => {
    try {
      const customMessage =
        typeof req.body?.message === 'string' ? req.body.message : undefined;
      const logEntry = await smsService.sendReminderForReservation(
        String(req.params.reservationId),
        customMessage,
        'manual'
      );
      res.json(logEntry);
    } catch (error: any) {
      const status = error instanceof SmsActionError ? error.statusCode : 500;
      res.status(status).json({ error: error.message || 'No se pudo enviar el SMS.' });
    }
  });

  app.post('/api/admin/sms/run-check', requireAdmin, async (_req, res) => {
    try {
      const summary = await smsService.runDueRemindersCheck(true);
      res.json(summary);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error ejecutando verificación de SMS.' });
    }
  });

  // --- SERVER-SIDE GEMINI BUSINESS INTELLIGENCE ---
  app.post('/api/ai/analyze', requireAdmin, async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: 'La clave GEMINI_API_KEY aún no está configurada en Settings > Secrets.',
        });
      }

      const data = await dbStore.getAdminData();
      const { rates } = req.body || { rates: { PYG: 1450, USD: 0.18 } };
      const pygRate = Number(rates?.PYG || 1450);

      const activeReservations = data.reservations.filter((r) => r.status !== 'Cancelada');
      const totalRevenue = activeReservations.reduce((acc, r) => acc + r.total, 0);
      const totalCollected = activeReservations.reduce((acc, r) => acc + r.pagado, 0);
      const totalExpensesBrl = data.expenses.reduce(
        (acc, e) => acc + (e.moneda === 'PYG' ? e.monto / pygRate : e.monto),
        0
      );

      const fleetBreakdown = data.fleet
        .map((v) => {
          const rev = activeReservations
            .filter((r) => r.vehicleId === v.id)
            .reduce((acc, r) => acc + r.total, 0);
          const exp = data.expenses
            .filter((e) => e.vehicleId === v.id)
            .reduce((acc, e) => acc + (e.moneda === 'PYG' ? e.monto / pygRate : e.monto), 0);
          return `- ${v.nombre} (${v.placa}): estado=${v.estado}, km=${v.kilometrajeActual}, proxServiceKm=${v.proximoServiceKm}, proxMant=${v.proximoMantenimiento || 'N/D'}, seguro=${v.vencimientoSeguro || 'N/D'}, ingresos=R$${rev.toFixed(0)}, gastos=R$${exp.toFixed(0)}`;
        })
        .join('\n');

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Eres un director financiero y de operaciones automotrices asesorando a JM Alquiler (Ciudad del Este / Triple Frontera).
Analiza estos indicadores reales y entrega un informe ejecutivo breve en español con:
1. Diagnóstico financiero (margen neto, cobranza pendiente y unidad más rentable).
2. Prioridades mecánicas y documentales urgentes (odómetro, service, seguros, cuotas).
3. Estrategia comercial para clientes fijos (${data.fixedClients.length} registrados) y optimización de tarifa/ocupación.

Resumen Operativo:
- Reservas activas/históricas: ${activeReservations.length}
- Ingresos facturados: R$ ${totalRevenue.toFixed(2)} | Cobrado: R$ ${totalCollected.toFixed(2)}
- Gastos operativos totales: R$ ${totalExpensesBrl.toFixed(2)}
- Utilidad neta estimada: R$ ${(totalRevenue - totalExpensesBrl).toFixed(2)}
- Clientes fijos registrados: ${data.fixedClients.length}
- Flota:
${fleetBreakdown}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
      });

      res.json({ analysis: response.text || 'Sin análisis disponible.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error consultando el servicio de análisis.' });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint no encontrado.' });
  });

  // --- VITE DEV / STATIC SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      if (!fs.existsSync(indexHtmlPath)) {
        return res.status(503).send('Build estático no encontrado.');
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JM Alquiler server running on http://0.0.0.0:${PORT}`);
    try {
      smsService.startScheduler();
    } catch (err) {
      console.error('Failed to start SMS scheduler:', err);
    }
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
