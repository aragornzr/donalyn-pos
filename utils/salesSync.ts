import { Order, SalesSyncRecord, SalesSummary, SalesPeriod, AdminActionLog } from '@/types';
import { generateId, getTodayKey } from '@/utils/helpers';
import { loadSession } from '@/config/cognito';

export function buildSyncRecord(
  order: Order,
  userEmail: string
): SalesSyncRecord {
  const productString = order.items
    .map(i => `${i.quantity}x ${i.menuItem.name}`)
    .join(', ');

  const adminInputString = order.adminLogs && order.adminLogs.length > 0
    ? order.adminLogs.map(a => `[${a.action.toUpperCase()} at ${new Date(a.timestamp).toLocaleTimeString()}] ${a.reason ? `Reason: ${a.reason}` : ''}`).join('; ')
    : '';

  return {
    transaction_id: order.id,
    store_id: userEmail,
    product: productString,
    price: order.total,
    date: order.date,
    time: order.time ?? '',
    admin_input: adminInputString,
    syncedAt: new Date().toISOString(),
    status: order.status,
    paymentMethod: order.paymentMethod,
  };
}

export async function uploadSalesToAws(
  record: SalesSyncRecord
): Promise<{ success: boolean; message: string }> {
  const apiUrl = process.env.EXPO_PUBLIC_AWS_API_URL ?? '';

  if (!apiUrl) {
    console.log('[SalesSync] AWS API URL not configured (missing EXPO_PUBLIC_AWS_API_URL)');
    return { success: false, message: 'No API URL configured. Please set EXPO_PUBLIC_AWS_API_URL in your .env file.' };
  }

  console.log('[SalesSync] Uploading to AWS API:', record.transaction_id, 'date:', record.date);

  try {
    // Get the Cognito ID token for authentication
    let authHeader: Record<string, string> = {};
    try {
      const session = await loadSession();
      if (!session?.idToken) {
        console.log('[SalesSync] Missing auth token - aborting sync for security');
        return { success: false, message: 'Unauthorized. Could not retrieve authentication token. Please sign in again.' };
      }
      authHeader = { 'Authorization': session.idToken }; // AWS API Gateway REST Authorizers expect the raw token by default
    } catch (e) {
      console.log('[SalesSync] Could not load auth token - aborting:', e);
      return { success: false, message: 'Authentication error. Please sign in again.' };
    }

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader,
      },
      body: JSON.stringify(record),
    });

    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      console.log('[SalesSync] Upload success:', data.message ?? 'OK');
      return { success: true, message: data.message ?? 'Sales data uploaded successfully' };
    } else {
      const errorText = await response.text().catch(() => 'Unknown error');
      console.log('[SalesSync] Upload failed:', response.status, errorText);
      return { success: false, message: `Upload failed (${response.status}). ${errorText}` };
    }
  } catch (error) {
    console.log('[SalesSync] Upload error:', error);
    return { success: false, message: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

export function getWeekRange(date: Date): { start: string; end: string } {
  const d = new Date(date);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  return { start: fmt(monday), end: fmt(sunday) };
}

export function getMonthRange(date: Date): { start: string; end: string } {
  const y = date.getFullYear();
  const m = date.getMonth();
  const lastDay = new Date(y, m + 1, 0).getDate();
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  return { start: fmt(new Date(y, m, 1)), end: fmt(new Date(y, m, lastDay)) };
}

export function computeSalesSummary(
  orders: Order[],
  period: SalesPeriod,
  referenceDate?: Date
): SalesSummary {
  const ref = referenceDate ?? new Date();
  const activeOrders = orders.filter(o => o.status !== 'voided' && o.status !== 'deleted');

  let startDate: string;
  let endDate: string;
  let filtered: Order[];

  switch (period) {
    case 'daily': {
      const today = getTodayKey();
      startDate = today;
      endDate = today;
      filtered = activeOrders.filter(o => o.date.split('T')[0] === today);
      break;
    }
    case 'weekly': {
      const range = getWeekRange(ref);
      startDate = range.start;
      endDate = range.end;
      filtered = activeOrders.filter(o => {
        const d = o.date.split('T')[0];
        return d >= range.start && d <= range.end;
      });
      break;
    }
    case 'monthly': {
      const range = getMonthRange(ref);
      startDate = range.start;
      endDate = range.end;
      filtered = activeOrders.filter(o => {
        const d = o.date.split('T')[0];
        return d >= range.start && d <= range.end;
      });
      break;
    }
  }

  const totalSales = filtered.reduce((s, o) => s + o.total, 0);
  const totalOrders = filtered.length;
  const totalItems = filtered.reduce((s, o) => s + o.items.reduce((si, i) => si + i.quantity, 0), 0);
  const averageOrderValue = totalOrders > 0 ? totalSales / totalOrders : 0;

  return { period, startDate, endDate, totalSales, totalOrders, totalItems, averageOrderValue };
}
