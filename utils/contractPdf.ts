import { jsPDF } from 'jspdf';
import { CORPORATE_WA, DEFAULT_DEPOSIT_GS, getContractText } from '../constants';
import { ExchangeRates, FixedClient, Reservation, Vehicle } from '../types';
import { formatDisplayDate } from './dateUtils';

interface DownloadContractParams {
  reservation: Reservation;
  vehicle?: Vehicle | null;
  fixedClient?: FixedClient | null;
  rates: ExchangeRates;
}

const FALLBACK_VEHICLE: Vehicle = {
  id: '0',
  nombre: 'Vehículo JM Alquiler',
  precio: 200,
  img: '',
  estado: 'Disponible',
  placa: 'S/D',
  color: 'S/D',
  transmision: 'Automática',
  pasajeros: 5,
  consumo: 'N/D',
  motor: 'N/D',
  combustible: 'Nafta',
  traccion: 'Delantera',
  kilometrajeActual: 0,
  proximoServiceKm: 0,
};

export function downloadRentalContractPdf({
  reservation,
  vehicle,
  fixedClient,
  rates,
}: DownloadContractParams): void {
  const veh: Vehicle = vehicle || {
    ...FALLBACK_VEHICLE,
    nombre: reservation.auto || FALLBACK_VEHICLE.nombre,
    precio: reservation.tarifaDiariaBrl || FALLBACK_VEHICLE.precio,
  };

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const contractCode = reservation.id.slice(0, 8).toUpperCase();

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // --- BRAND LETTERHEAD ---
  doc.setFillColor(96, 0, 16); // #600010 Bordó
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setFillColor(212, 175, 55); // #D4AF37 Gold accent rule
  doc.rect(0, 30, pageWidth, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('JM ALQUILER · J&M ASOCIADOS', marginX, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(235, 212, 148);
  doc.text('CONTRATO OFICIAL DE ALQUILER DE VEHÍCULO Y AUTORIZACIÓN MERCOSUR', marginX, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(`CONTRATO #${contractCode}`, pageWidth - marginX, 13, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Estado: ${reservation.status.toUpperCase()}`, pageWidth - marginX, 19.5, { align: 'right' });
  doc.text(
    `Emisión: ${new Date(reservation.fechaRegistro || Date.now()).toLocaleDateString('es-PY')}`,
    pageWidth - marginX,
    25,
    { align: 'right' }
  );

  y = 39;

  // --- PARTIES GRID (ARRENDADOR & ARRENDATARIO) ---
  const boxGap = 6;
  const halfBoxW = (contentWidth - boxGap) / 2;

  doc.setFillColor(250, 248, 246);
  doc.setDrawColor(224, 216, 210);
  doc.roundedRect(marginX, y, halfBoxW, 33, 2, 2, 'FD');
  doc.roundedRect(marginX + halfBoxW + boxGap, y, halfBoxW, 33, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(96, 0, 16);
  doc.text('ARRENDADOR (PROPIETARIO)', marginX + 3.5, y + 6);
  doc.text('ARRENDATARIO (CONDUCTOR TITULAR)', marginX + halfBoxW + boxGap + 3.5, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(35, 30, 32);

  const lessorLines = [
    'J&M Asociados · División Movilidad',
    'C.I.: 1.702.076-0',
    'Av. Aviadores del Chaco c/ Mons. Rodríguez, CDE',
    `Tel / WhatsApp: +${CORPORATE_WA}`,
  ];
  lessorLines.forEach((line, idx) => {
    doc.text(line, marginX + 3.5, y + 12 + idx * 5);
  });

  const rightX = marginX + halfBoxW + boxGap + 3.5;
  const lesseeLines = [
    `Nombre: ${reservation.cliente}`,
    `C.I. / Doc.: ${reservation.ci}${fixedClient ? ` (${fixedClient.tier})` : ''}`,
    `WhatsApp: ${reservation.celular}`,
    `Domicilio: ${(reservation.direccion || 'Ciudad del Este / Triple Frontera').slice(0, 44)}`,
  ];
  lesseeLines.forEach((line, idx) => {
    doc.text(line, rightX, y + 12 + idx * 5);
  });

  y += 38;

  // --- VEHICLE & FINANCIAL SUMMARY STRIP ---
  doc.setFillColor(246, 243, 238);
  doc.setDrawColor(218, 208, 200);
  doc.roundedRect(marginX, y, contentWidth, 34, 2, 2, 'FD');

  doc.setFillColor(96, 0, 16);
  doc.rect(marginX, y, 2.2, 34, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(96, 0, 16);
  doc.text('DATOS DEL VEHÍCULO Y ENTREGA', marginX + 5, y + 6);
  doc.text('PERÍODO Y LIQUIDACIÓN FINANCIERA', marginX + halfBoxW + boxGap + 2, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(35, 30, 32);

  const startKm = reservation.kmSalida ?? veh.kilometrajeActual ?? 0;
  const kmLine =
    reservation.kmRetorno && reservation.kmRetorno > 0
      ? `Odómetro: ${startKm.toLocaleString('es-PY')} km -> ${reservation.kmRetorno.toLocaleString('es-PY')} km`
      : `Odómetro salida: ${startKm.toLocaleString('es-PY')} km`;

  const vehLines = [
    `Unidad: ${veh.nombre} (${veh.pasajeros} plazas)`,
    `Placa: ${veh.placa}  |  Color: ${veh.color}`,
    `Motor: ${veh.motor}  |  ${veh.combustible}`,
    kmLine,
  ];
  vehLines.forEach((line, idx) => {
    doc.text(line.slice(0, 56), marginX + 5, y + 12 + idx * 5);
  });

  const saldo = Math.max(0, Number(reservation.total || 0) - Number(reservation.pagado || 0));
  const totalGs = Math.round(Number(reservation.total || 0) * rates.PYG);
  const finLines = [
    `Retiro: ${formatDisplayDate(reservation.inicio)} (${reservation.horaInicio || '09:00'} hs) · Dev.: ${formatDisplayDate(reservation.fin)} (${reservation.horaFin || '09:00'} hs)`,
    `Duración: ${reservation.dias} día(s) · Tarifa: R$ ${Number(reservation.tarifaDiariaBrl || veh.precio).toFixed(2)}/día${
      reservation.descuentoPorcentaje > 0 ? ` (-${reservation.descuentoPorcentaje}%)` : ''
    }`,
    `Total: R$ ${Number(reservation.total || 0).toFixed(2)} BRL (aprox. Gs. ${totalGs.toLocaleString('es-PY')})`,
    `Pagado: R$ ${Number(reservation.pagado || 0).toFixed(2)} | Saldo: R$ ${saldo.toFixed(2)} | Caución: ${reservation.depositoEstado}`,
  ];
  finLines.forEach((line, idx) => {
    doc.text(line, marginX + halfBoxW + boxGap + 2, y + 12 + idx * 5);
  });

  y += 40;

  // --- INSPECTION CHECKLIST / NOTES SUMMARY IF PRESENT ---
  if (reservation.checklistEntrega || reservation.notas) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(96, 0, 16);
    doc.text('ACTA DE INSPECCIÓN Y OBSERVACIONES:', marginX, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(65, 58, 60);

    const checkParts: string[] = [];
    if (reservation.checklistEntrega) {
      const c = reservation.checklistEntrega;
      checkParts.push(`Carrocería: ${c.carroceriaOk ? 'OK' : 'Obs.'}`);
      checkParts.push(`Neumáticos: ${c.neumaticosOk ? 'OK' : 'Obs.'}`);
      checkParts.push(`Luces: ${c.lucesOk ? 'OK' : 'Obs.'}`);
      checkParts.push(`Auxilio/Gato: ${c.auxilioGatoOk ? 'OK' : 'Obs.'}`);
      checkParts.push(`Documentos: ${c.documentosOk ? 'OK' : 'Obs.'}`);
      if (c.observaciones) checkParts.push(`Nota entrega: ${c.observaciones}`);
    }
    if (reservation.notas) {
      checkParts.push(`Obs. reserva: ${reservation.notas}`);
    }
    const checkSummary = checkParts.join(' · ') || `Garantía estándar: Gs. ${DEFAULT_DEPOSIT_GS.toLocaleString('es-PY')}`;
    const wrappedCheck = doc.splitTextToSize(checkSummary, contentWidth);
    doc.text(wrappedCheck, marginX, y);
    y += wrappedCheck.length * 4 + 4;
  }

  // --- CONTRACT CLAUSES BODY ---
  doc.setDrawColor(212, 175, 55);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 5;

  const contractText = getContractText(
    {
      nombre: 'J&M ASOCIADOS',
      ci: '1.702.076-0',
      direccion: 'Av. Aviadores del Chaco c/ Av. Monseñor Rodríguez, CDE',
      tel: `+${CORPORATE_WA}`,
    },
    {
      nombre: reservation.cliente,
      ci: reservation.ci,
      direccion: reservation.direccion || 'Ciudad del Este / Triple Frontera',
      tel: reservation.celular,
    },
    { ...veh, kilometrajeActual: startKm },
    formatDisplayDate(reservation.inicio),
    formatDisplayDate(reservation.fin),
    reservation.total,
    reservation.dias,
    reservation.descuentoPorcentaje,
    Boolean(fixedClient?.depositExempt || reservation.depositoEstado === 'Exonerado')
  );

  // Skip the repeated top preamble lines so PDF clauses start cleanly at "PRIMERA -"
  const clausesStart = contractText.indexOf('PRIMERA -');
  const clausesText = clausesStart >= 0 ? contractText.slice(clausesStart) : contractText;
  const paragraphs = clausesText.split('\n');

  doc.setFontSize(8.4);
  for (const rawLine of paragraphs) {
    const line = rawLine.trim();
    if (!line) {
      y += 2.2;
      continue;
    }

    const isClauseTitle = /^(PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|SEXTA|SÉPTIMA|OCTAVA|NOVENA|DÉCIMA|UNDÉCIMA|DÉCIMA SEGUNDA)\b/i.test(
      line
    );

    if (isClauseTitle) {
      ensureSpace(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(96, 0, 16);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(40, 36, 38);
    }

    const wrapped = doc.splitTextToSize(line, contentWidth);
    ensureSpace(wrapped.length * 4 + 2);
    doc.text(wrapped, marginX, y);
    y += wrapped.length * 4 + (isClauseTitle ? 1.2 : 0.8);
  }

  // --- SIGNATURES BLOCK ---
  ensureSpace(42);
  y += 6;

  doc.setDrawColor(215, 206, 200);
  doc.setFillColor(250, 248, 246);
  doc.roundedRect(marginX, y, contentWidth, 34, 2, 2, 'FD');

  const sigLeftX = marginX + 8;
  const sigRightX = marginX + contentWidth / 2 + 8;

  if (reservation.signature && reservation.signature.startsWith('data:image/')) {
    try {
      const format = reservation.signature.includes('image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(reservation.signature, format, sigLeftX + 6, y + 2.5, 48, 17);
    } catch {
      // Fallback cleanly if signature image cannot be decoded
    }
  }

  doc.setDrawColor(110, 100, 103);
  doc.line(sigLeftX, y + 21, sigLeftX + 66, y + 21);
  doc.line(sigRightX, y + 21, sigRightX + 66, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 25, 27);
  doc.text(reservation.cliente.toUpperCase().slice(0, 32), sigLeftX + 33, y + 25.5, { align: 'center' });
  doc.text('J&M ASOCIADOS · JM ALQUILER', sigRightX + 33, y + 25.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 92, 95);
  doc.text(`Arrendatario · C.I. ${reservation.ci}`, sigLeftX + 33, y + 30, { align: 'center' });
  doc.text('Arrendador · Ciudad del Este, Paraguay', sigRightX + 33, y + 30, { align: 'center' });

  // --- PAGE NUMBERS FOOTER ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(130, 122, 125);
    doc.text(
      `JM Alquiler · Contrato #${contractCode} · Ciudad del Este, Alto Paraná`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  const safeClient = reservation.cliente
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const safePlate = veh.placa.replace(/[^a-zA-Z0-9_-]+/g, '');
  doc.save(`Contrato_JM_${safeClient || 'Cliente'}_${safePlate || contractCode}.pdf`);
}
