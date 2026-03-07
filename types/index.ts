export interface AddOn {
  id: string;
  name: string;
  price: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  imageUrl?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  categoryId: string;
  description?: string;
  imageUrl?: string;
  addOns?: AddOn[];
}

export interface SelectedAddOn {
  addOn: AddOn;
  quantity: number;
}

export interface OrderItem {
  menuItem: MenuItem;
  quantity: number;
  selectedAddOns?: SelectedAddOn[];
  addOnsTotal?: number;
}

export interface Order {
  id: string;
  items: OrderItem[];
  total: number;
  date: string;
  time?: string;
  paymentMethod: string;
  invoiceNumber: string;
  status: 'completed' | 'voided' | 'corrected' | 'deleted';
  correctedFrom?: string;
  correctionNote?: string;
  userEmail?: string;
  isSynced?: boolean;
  adminLogs?: AdminActionLog[];
}

export interface BusinessInfo {
  name: string;
  tin: string;
  address: string;
  phone: string;
  invoicePrefix: string;
  invoiceRangeStart: number;
  invoiceRangeEnd: number;
  currentInvoice: number;
  logoUri: string | null;
  email: string;
  adminActionPasswords?: string[];
}

export interface AdminActionLog {
  id: string;
  orderId: string;
  invoiceNumber: string;
  action: 'void' | 'delete' | 'correction';
  adminUsername: string;
  reason?: string;
  timestamp: string;
}

export interface PendingSyncRecord {
  id: string;
  record: SalesSyncRecord;
  createdAt: string;
}

export interface DailySales {
  date: string;
  orders: Order[];
  total: number;
  itemCount: number;
}

export type PrinterConnectionType = 'bluetooth' | 'usb' | 'wifi' | 'airprint' | 'none';

export type PrinterPaperWidth = '58mm' | '80mm';

export interface PrinterInfo {
  id: string;
  name: string;
  connectionType: PrinterConnectionType;
  isConnected: boolean;
  lastSeen?: string;
  address?: string;
  macAddress?: string;
  port?: number;
  paperWidth: PrinterPaperWidth;
  isManual: boolean;
  isDefault: boolean;
}

export interface PrinterConfig {
  savedPrinters: PrinterInfo[];
  defaultPrinterId: string | null;
  autoPrint: boolean;
  paperWidth: PrinterPaperWidth;
}

export interface SalesSyncRecord {
  transaction_id: string; // DynamoDB Sort Key (Invoice Number + ID hash)
  store_id: string;      // DynamoDB Partition Key (User Email)
  product: string;
  price: number;
  date: string;
  time: string;
  admin_input: string;
  syncedAt: string;
  status: string;
  paymentMethod: string;
}

export type SalesPeriod = 'daily' | 'weekly' | 'monthly';

export interface SalesSummary {
  period: SalesPeriod;
  startDate: string;
  endDate: string;
  totalSales: number;
  totalOrders: number;
  totalItems: number;
  averageOrderValue: number;
}

export interface UserAccount {
  email: string;
  isSubscribed: boolean;
  isEmailVerified: boolean;
  subscribedAt?: string;
  createdAt: string;
  lastLogin: string;
}

export interface AuthState {
  user: UserAccount | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}
