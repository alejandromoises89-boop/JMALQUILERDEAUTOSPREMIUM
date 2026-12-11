import type { Vehicle } from './types.ts';

export const APP_BORDO = '#600010';
export const APP_GOLD = '#D4AF37';
export const CORPORATE_WA = '595991681191';
export const FEE_WASHING_BRL = 100.0;
export const EXCESS_KM_LIMIT_PER_DAY = 200;
export const EXCESS_KM_FEE_BRL = 2.5;
export const DEFAULT_DEPOSIT_GS = 5000000;

export const BUSINESS_HOURS = {
  WEEKDAY: { start: 8, end: 17 }, // 08:00 - 17:00
  WEEKEND: { start: 8, end: 12 }, // 08:00 - 12:00
};

export const getContractText = (
  arrendador: { nombre: string; ci: string; direccion: string; tel: string },
  arrendatario: { nombre: string; ci: string; direccion: string; tel: string },
  vehiculo: Vehicle,
  inicio: string,
  fin: string,
  total: number,
  dias: number,
  descuentoPorcentaje = 0,
  depositExempt = false
) => `
CONTRATO DE ALQUILER DE VEHÍCULO Y AUTORIZACIÓN PARA CONDUCIR

Entre:
ARRENDADOR:
Nombre:                 ${arrendador.nombre}
Cédula de Identidad:    ${arrendador.ci}
Domicilio:              ${arrendador.direccion}
Teléfono:               ${arrendador.tel}

Y, ARRENDATARIO:
Nombre:                 ${arrendatario.nombre.toUpperCase()}
Cédula de Identidad:    ${arrendatario.ci}
Domicilio:              ${arrendatario.direccion}
Teléfono:               ${arrendatario.tel}

Se acuerda lo siguiente:

PRIMERA - Objeto del Contrato.
El arrendador otorga en alquiler al arrendatario el siguiente vehículo:
* Marca/Modelo:         ${vehiculo.nombre.toUpperCase()}
* Color:                ${vehiculo.color.toUpperCase()}
* Placa/Patente:        ${vehiculo.placa.toUpperCase()}
* Odómetro de Salida:   ${vehiculo.kilometrajeActual.toLocaleString('es-PY')} km
El vehículo se encuentra en buen estado mecánico, acorde a su año y kilometraje, y libre de cargas o gravámenes. Las fotografías marcadas como referenciales en el catálogo digital ilustran marca, modelo, año aproximado, tipo y color; la unidad entregada corresponde exactamente a los datos y placa arriba indicados, y su estado estético, tapizado, accesorios y nivel de combustible se verifican y aceptan conjuntamente mediante inspección visual y técnica documentada al momento del retiro. El ARRENDADOR AUTORIZA AL ARRENDATARIO A CONDUCIR EL VEHÍCULO EN TODO EL TERRITORIO PARAGUAYO Y EL MERCOSUR.

SEGUNDA - Duración del Contrato.
El presente contrato tendrá una duración de ${dias} día(s), comenzando el ${inicio} y finalizando el ${fin}. Salvo acuerdo expreso de extensión o terminación anticipada previa verificación de disponibilidad sin cruce con otras reservas.

TERCERA - Precio y Forma de Pago.
El arrendatario pagará la suma total de R$ ${total.toLocaleString('es-PY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} BRL (o su equivalente en Guaraníes al tipo de cambio vigente)${descuentoPorcentaje > 0 ? ` con beneficio Cliente Fijo aplicado (${descuentoPorcentaje}% de descuento)` : ''}.
La reserva exige una seña equivalente a 1 día de alquiler y el saldo se abona al retiro mediante PIX, Efectivo, Transferencia SIPAP o Tarjeta.

CUARTA - Depósito de Seguridad (Caución).
${depositExempt
  ? 'Por su categoría de Cliente Fijo Verificado, el arrendatario queda EXONERADO del depósito previo en garantía, manteniendo plena responsabilidad civil y contractual ante siniestros o daños imputables.'
  : 'El arrendatario constituye una garantía de cinco millones de guaraníes (Gs. 5.000.000) o su equivalente en moneda extranjera, reembolsable íntegramente al momento de la devolución tras verificar el estado mecánico, estético y kilometraje.'}

QUINTA - Condiciones de Uso del Vehículo.
1. Uso exclusivamente particular o corporativo lícito.
2. El ARRENDATARIO es responsable PENAL y CIVIL de todo lo ocurrido dentro del vehículo durante la vigencia del alquiler.
3. Queda prohibido subarrendar o ceder la conducción a terceros no autorizados.
4. La circulación transfronteriza en el MERCOSUR requiere notificación previa para habilitación de Carta Verde.

SEXTA - Kilometraje, Combustible y Limpieza.
El alquiler incluye un límite de ${EXCESS_KM_LIMIT_PER_DAY} km por día (${(EXCESS_KM_LIMIT_PER_DAY * dias).toLocaleString('es-PY')} km totales). El excedente se liquidará a R$ ${EXCESS_KM_FEE_BRL.toFixed(2)} por km. La unidad debe devolverse con el mismo nivel de combustible y condiciones de higiene; en caso contrario se aplicará una tasa de lavado de R$ ${FEE_WASHING_BRL.toFixed(2)} y reposición de combustible.

SÉPTIMA - Seguro y Rastreo Satelital.
El vehículo cuenta con seguro contra terceros y rastreo satelital GPS 24/7. Daños por negligencia, conducción temeraria o incumplimiento contractual no cubiertos por la póliza serán cubiertos por el arrendatario.

OCTAVA - Mantenimiento y Reporte de Fallas.
El arrendatario debe vigilar niveles básicos (agua, combustible, presión de neumáticos) y notificar de inmediato cualquier testigo en el tablero o ruido anormal. El desgaste natural es asumido por el arrendador.

NOVENA - Devolución y Mora.
Si el vehículo no se devuelve en la fecha y hora acordadas dentro del horario comercial, se aplicará penalidad de media diaria o diaria completa por cada día adicional, sujeto a disponibilidad.

DÉCIMA - Incumplimiento.
El incumplimiento de cualquier cláusula faculta al arrendador a rescindir el contrato de forma inmediata y recuperar la unidad.

UNDÉCIMA - Jurisdicción y Ley Aplicable.
Las partes se someten a los tribunales del Alto Paraná, República del Paraguay.

DÉCIMA SEGUNDA - Firma Digital de Conformidad.
Ambas partes suscriben el presente contrato en Ciudad del Este en la fecha de registro digital de la operación.
`;

export const INITIAL_FLEET: Vehicle[] = [
  {
    id: '1',
    nombre: 'Hyundai Tucson 2012',
    precio: 260.0,
    img: '/vehicles/tucson-ext.jpg',
    estado: 'Disponible',
    placa: 'AAVI502',
    color: 'Blanco Marfil',
    transmision: 'Automática H-Matic 6 Vel.',
    pasajeros: 5,
    consumo: 'Ciudad: 10 km/l | Ruta: 14 km/l',
    motor: '2.0 CRDi VGT (Diesel)',
    combustible: 'Diesel',
    traccion: '4x2 Delantera (FWD)',
    potencia: '184 CV @ 4000 rpm / 392 Nm Torque',
    tanque: '58 Litros',
    maletero: '591 L (1436 L abatido)',
    seguridad: [
      '6 Airbags (Front/Lat/Cortina)',
      'Frenos ABS + EBD',
      'Control de Estabilidad (ESP)',
      'Asistente en Pendientes (HAC)',
      'Estructura de Acero AHSS',
    ],
    dimensiones: '4.41m (L) x 1.82m (A) x 1.65m (H)',
    kilometrajeActual: 118500,
    proximoServiceKm: 125000,
    proximoMantenimiento: '2026-12-30',
    vencimientoSeguro: '2027-03-20',
    vencimientoHabilitacion: '2027-06-30',
    vencimientoCartaVerde: '2027-03-20',
    vencimientoCuota: '2026-12-20',
    notasMecanicas: 'Servicio completo de filtros y pastillas delanteras al día.',
  },
  {
    id: '2',
    nombre: 'Toyota Vitz 2012',
    precio: 195.0,
    img: '/vehicles/vitz-ext.jpg',
    estado: 'Disponible',
    placa: 'AAVP719',
    color: 'Blanco Perla',
    transmision: 'Automática Super CVT-i',
    pasajeros: 5,
    consumo: 'Ciudad: 14 km/l | Ruta: 18 km/l',
    motor: '1.3 Dual VVT-i (1NR-FE)',
    combustible: 'Nafta',
    traccion: 'Delantera',
    potencia: '99 CV @ 6000 rpm',
    tanque: '42 Litros',
    maletero: '286 Litros',
    seguridad: [
      'Doble Airbag SRS',
      'Frenos ABS con BA',
      'Carrocería GOA (Absorción Impactos)',
      'Anclajes ISOFIX',
      'Cierre Centralizado',
    ],
    dimensiones: '3.88m (L) x 1.69m (A) x 1.50m (H)',
    kilometrajeActual: 94200,
    proximoServiceKm: 100000,
    proximoMantenimiento: '2027-01-15',
    vencimientoSeguro: '2027-04-10',
    vencimientoHabilitacion: '2027-06-30',
    vencimientoCartaVerde: '2027-04-10',
    vencimientoCuota: '2026-12-28',
    notasMecanicas: 'Alineación, balanceo y aceite CVT verificados.',
  },
  {
    id: '3',
    nombre: 'Toyota Vitz 2012',
    precio: 195.0,
    img: '/vehicles/vitz-black-ext.jpg',
    estado: 'Disponible',
    placa: 'AAOR725',
    color: 'Negro Obsidiana',
    transmision: 'Automática Super CVT-i',
    pasajeros: 5,
    consumo: 'Ciudad: 14 km/l | Ruta: 18 km/l',
    motor: '1.3 Dual VVT-i (1NR-FE)',
    combustible: 'Nafta',
    traccion: 'Delantera',
    potencia: '99 CV @ 6000 rpm',
    tanque: '42 Litros',
    maletero: '286 Litros',
    seguridad: [
      'Doble Airbag SRS',
      'Frenos ABS con BA',
      'Carrocería GOA (Absorción Impactos)',
      'Anclajes ISOFIX',
      'Cierre Centralizado',
    ],
    dimensiones: '3.88m (L) x 1.69m (A) x 1.50m (H)',
    kilometrajeActual: 88400,
    proximoServiceKm: 95000,
    proximoMantenimiento: '2027-01-20',
    vencimientoSeguro: '2027-05-15',
    vencimientoHabilitacion: '2027-06-30',
    vencimientoCartaVerde: '2027-05-15',
    vencimientoCuota: '2027-01-05',
    notasMecanicas: 'Cubiertas Bridgestone al 85%. Frenos y mantenimiento general al día.',
  },
  {
    id: '4',
    nombre: 'Toyota Voxy 2011',
    precio: 240.0,
    img: '/vehicles/voxy-ext.jpg',
    estado: 'Disponible',
    placa: 'AAUG465',
    color: 'Gris Platino',
    transmision: 'Automática CVT 7 Vel.',
    pasajeros: 7,
    consumo: 'Ciudad: 9 km/l | Ruta: 13 km/l',
    motor: '2.0 Valvematic (3ZR-FAE)',
    combustible: 'Nafta',
    traccion: 'Delantera',
    potencia: '158 CV @ 6200 rpm',
    tanque: '60 Litros',
    maletero: 'Modulable (3ra fila abatible)',
    seguridad: [
      'Puertas Laterales Eléctricas',
      'Cámara de Reversa HD',
      'Sensores de Estacionamiento',
      'Climatizador Dual-Zone',
      'Faros Antiniebla',
    ],
    dimensiones: '4.59m (L) x 1.69m (A) x 1.85m (H)',
    kilometrajeActual: 132000,
    proximoServiceKm: 138000,
    proximoMantenimiento: '2026-12-22',
    vencimientoSeguro: '2027-02-25',
    vencimientoHabilitacion: '2027-06-30',
    vencimientoCartaVerde: '2027-02-25',
    vencimientoCuota: '2026-12-18',
    notasMecanicas: 'Revisar mantenimiento preventivo próximo antes de viajes largos.',
  },
];