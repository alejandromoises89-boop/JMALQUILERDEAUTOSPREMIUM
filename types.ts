export type VehicleStatus = 'Disponible' | 'En Taller' | 'Alquilado';
export type VehicleStatusMode = 'auto' | 'manual';

export interface Vehicle {
  id: string;
  nombre: string;
  precio: number; // En BRL (R$)
  img: string;
  interiorImg?: string;
  rearImg?: string;
  trunkImg?: string;
  estado: VehicleStatus;
  statusMode?: VehicleStatusMode;
  placa: string;
  color: string;
  transmision: string;
  pasajeros: number;
  consumo: string;
  motor: string;
  combustible: string;
  traccion: string;
  potencia?: string;
  tanque?: string;
  maletero?: string;
  seguridad?: string[];
  dimensiones?: string;
  kilometrajeActual: number;
  proximoServiceKm: number;
  proximoMantenimiento?: string;
  vencimientoSeguro?: string;
  vencimientoHabilitacion?: string;
  vencimientoCartaVerde?: string;
  vencimientoCuota?: string;
  notasMecanicas?: string;
}

export type ClientTier = 'Frecuente' | 'Corporativo' | 'VIP';

export interface FixedClient {
  id: string;
  fullName: string;
  documentId: string;
  phone: string;
  email?: string;
  address: string;
  cityCountry: string;
  driverLicenseNumber?: string;
  driverLicenseExpiry?: string;
  tier: ClientTier;
  discountPercent: number;
  depositExempt: boolean;
  notes?: string;
  totalRentals: number;
  totalSpentBrl: number;
  createdAt: string;
}

export type ReservationStatus = 'Pendiente' | 'Confirmada' | 'En Curso' | 'Completada' | 'Cancelada';
export type PaymentMethod = 'PIX' | 'Efectivo' | 'Tarjeta' | 'Transferencia';
export type DepositStatus = 'Pendiente' | 'Retenido' | 'Devuelto' | 'Aplicado a Daños' | 'Exonerado';

export interface InspectionChecklist {
  carroceriaOk: boolean;
  neumaticosOk: boolean;
  lucesOk: boolean;
  vidriosOk: boolean;
  auxilioGatoOk: boolean;
  documentosOk: boolean;
  limpiezaOk: boolean;
  observaciones?: string;
}

export interface Reservation {
  id: string;
  vehicleId: string;
  auto: string;
  clientId?: string | null;
  cliente: string;
  ci: string;
  celular: string;
  direccion?: string;
  inicio: string;
  fin: string;
  horaInicio?: string;
  horaFin?: string;
  dias: number;
  tarifaDiariaBrl: number;
  descuentoPorcentaje: number;
  subtotalBrl: number;
  cargosExtraBrl: number;
  total: number;
  reservaMonto: number;
  pagado: number;
  depositoBrl: number;
  depositoEstado: DepositStatus;
  status: ReservationStatus;
  metodoPago: PaymentMethod;
  signature?: string;
  comprobante?: string;
  kmSalida?: number | null;
  kmRetorno?: number | null;
  combustibleSalida?: string;
  combustibleRetorno?: string;
  checklistEntrega?: InspectionChecklist | null;
  checklistRetorno?: InspectionChecklist | null;
  notas?: string;
  fechaRegistro: string;
}

export interface PublicBlockedRange {
  id: string;
  vehicleId: string;
  auto: string;
  inicio: string;
  fin: string;
  status: ReservationStatus;
}

export type ExpenseCategory =
  | 'Mantenimiento'
  | 'Lavado'
  | 'Seguro'
  | 'Cuota'
  | 'Neumáticos'
  | 'Combustible'
  | 'Habilitación'
  | 'Otro';

export interface Expense {
  id: string;
  vehicleId?: string | null;
  vehicleName?: string;
  descripcion: string;
  monto: number;
  moneda: 'BRL' | 'PYG';
  fecha: string;
  categoria: ExpenseCategory;
}

export type MaintenanceType =
  | 'Preventivo'
  | 'Correctivo'
  | 'Neumáticos'
  | 'Frenos'
  | 'Batería'
  | 'Chapa y Pintura'
  | 'Inspección';

export interface MaintenanceLog {
  id: string;
  vehicleId: string;
  vehicleName: string;
  tipo: MaintenanceType;
  fecha: string;
  kilometraje: number;
  proximoServiceKm?: number | null;
  proximaFecha?: string | null;
  taller?: string;
  descripcion: string;
  costoBrl: number;
  createdAt: string;
}

export interface AppData {
  fleet: Vehicle[];
  reservations: Reservation[];
  fixedClients: FixedClient[];
  expenses: Expense[];
  maintenanceLogs: MaintenanceLog[];
  storageBackend: 'supabase' | 'local';
}

export interface PublicCatalogData {
  fleet: Vehicle[];
  occupiedRanges: PublicBlockedRange[];
  storageBackend: 'supabase' | 'local';
}

export enum Tab {
  RESERVATIONS = 'RESERVATIONS',
  POLICIES = 'POLICIES',
  LOCATION = 'LOCATION',
  ADMIN = 'ADMIN',
}

export interface ExchangeRates {
  PYG: number;
  USD: number;
}

export interface SmsReminderSettings {
  enabled: boolean;
  hoursBefore: number;
  defaultCountryCode: string;
  template: string;
  updatedAt?: string;
}

export type SmsDeliveryStatus = 'sent' | 'failed';
export type SmsTriggerType = 'auto' | 'manual';

export interface SmsReminderLog {
  id: string;
  reservationId: string;
  pickupKey: string;
  cliente: string;
  phone: string;
  auto: string;
  inicio: string;
  horaInicio: string;
  message: string;
  status: SmsDeliveryStatus;
  trigger: SmsTriggerType;
  providerMessageId?: string;
  errorMessage?: string;
  sentAt: string;
}

export interface SmsUpcomingPickup {
  reservationId: string;
  cliente: string;
  phoneRaw: string;
  phoneE164: string | null;
  auto: string;
  placa: string;
  inicio: string;
  horaInicio: string;
  pickupKey: string;
  status: ReservationStatus;
  hoursUntilPickup: number;
  inWindow: boolean;
  previewMessage: string;
  reminderSent: boolean;
  lastLog?: SmsReminderLog | null;
}

export interface SmsOverviewResponse {
  providerConfigured: boolean;
  fromNumberMasked: string | null;
  settings: SmsReminderSettings;
  upcoming: SmsUpcomingPickup[];
  logs: SmsReminderLog[];
  lastCheckAt: string | null;
}

