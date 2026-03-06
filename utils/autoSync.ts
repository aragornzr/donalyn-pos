import AsyncStorage from '@react-native-async-storage/async-storage';
import { Order, PendingSyncRecord } from '@/types';
import { buildSyncRecord, uploadSalesToAws } from '@/utils/salesSync';
import { getTodayKey } from '@/utils/helpers';
import { checkConnectivity, addConnectivityListener } from '@/utils/connectivityCheck';

const PENDING_SYNC_KEY = 'zeepos_pending_sync';
const LAST_SYNC_KEY = 'zeepos_last_sync_time';
const SYNC_INTERVAL = 5 * 60 * 1000;
const RETRY_DELAY = 10000;

let syncIntervalId: ReturnType<typeof setInterval> | null = null;
let connectivityUnsubscribe: (() => void) | null = null;
let isSyncing = false;

async function loadPendingRecords(): Promise<PendingSyncRecord[]> {
  try {
    const stored = await AsyncStorage.getItem(PENDING_SYNC_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (e) {
    console.log('[AutoSync] Error loading pending records:', e);
    return [];
  }
}

async function savePendingRecords(records: PendingSyncRecord[]): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(records));
  } catch (e) {
    console.log('[AutoSync] Error saving pending records:', e);
  }
}

export async function queueSalesForSync(orders: Order[], userEmail: string, adminActions?: import('@/types').AdminActionLog[]): Promise<void> {
  if (orders.length === 0) return;

  const pending = await loadPendingRecords();

  for (const o of orders) {
    const actionsForOrder = adminActions?.filter(a => a.orderId === o.id);
    const record = buildSyncRecord(o, userEmail, actionsForOrder && actionsForOrder.length > 0 ? actionsForOrder : undefined);

    const existingIdx = pending.findIndex(p => p.record.transaction_id === o.id);
    const entry: PendingSyncRecord = {
      id: record.transaction_id,
      record,
      createdAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      pending[existingIdx] = entry;
    } else {
      pending.push(entry);
    }
  }

  await savePendingRecords(pending);
  console.log('[AutoSync] Queued', orders.length, 'receipt(s) for sync. Total pending:', pending.length);
}

export async function processPendingSync(onSynced?: (ids: string[]) => void): Promise<{ synced: number; failed: number; pending: number; lastSyncTime: string | null }> {
  if (isSyncing) {
    console.log('[AutoSync] Already syncing, skipping');
    const count = await getPendingCount();
    return { synced: 0, failed: 0, pending: count, lastSyncTime: null };
  }

  isSyncing = true;

  try {
    console.log('[AutoSync] Checking connectivity before sync...');
    const online = await checkConnectivity();
    if (!online) {
      console.log('[AutoSync] Offline, will retry when connection is available');
      const count = await getPendingCount();
      return { synced: 0, failed: 0, pending: count, lastSyncTime: null };
    }

    const pending = await loadPendingRecords();
    if (pending.length === 0) {
      console.log('[AutoSync] No pending records to sync');
      return { synced: 0, failed: 0, pending: 0, lastSyncTime: null };
    }

    console.log('[AutoSync] Online! Processing', pending.length, 'pending record(s)');
    let synced = 0;
    let failed = 0;
    const remaining: PendingSyncRecord[] = [];
    const freshlySyncedIds: string[] = [];

    for (const entry of pending) {
      try {
        console.log('[AutoSync] Uploading record for receipt:', entry.record.transaction_id, 'with product string:', entry.record.product);
        const result = await uploadSalesToAws(entry.record);
        if (result.success) {
          synced++;
          freshlySyncedIds.push(entry.record.transaction_id);
          console.log('[AutoSync] Synced record for order:', entry.record.transaction_id);
        } else {
          failed++;
          remaining.push(entry);
          console.log('[AutoSync] Failed to sync date:', entry.record.date, '- Reason:', result.message);
        }
      } catch (uploadError) {
        failed++;
        remaining.push(entry);
        console.log('[AutoSync] Upload exception for date:', entry.record.date, uploadError);
      }
    }

    await savePendingRecords(remaining);

    const lastSyncTime = synced > 0 ? new Date().toISOString() : null;
    if (lastSyncTime) {
      await AsyncStorage.setItem(LAST_SYNC_KEY, lastSyncTime);
    }

    if (freshlySyncedIds.length > 0 && onSynced) {
      onSynced(freshlySyncedIds);
    }

    console.log('[AutoSync] Sync complete - synced:', synced, 'failed:', failed, 'remaining:', remaining.length);

    if (remaining.length > 0) {
      console.log('[AutoSync] Will retry failed records in', RETRY_DELAY / 1000, 'seconds');
      setTimeout(() => {
        processPendingSyncWithCallback(null);
      }, RETRY_DELAY);
    }

    return { synced, failed, pending: remaining.length, lastSyncTime };
  } finally {
    isSyncing = false;
  }
}

let currentOnSyncComplete: ((result: { synced: number; failed: number; pending: number; lastSyncTime: string | null }) => void) | null = null;
let currentOnOrdersSynced: ((syncedIds: string[]) => void) | null = null;

export function setOnOrdersSyncedCallback(callback: (syncedIds: string[]) => void) {
  currentOnOrdersSynced = callback;
}

async function processPendingSyncWithCallback(
  onComplete: ((result: { synced: number; failed: number; pending: number; lastSyncTime: string | null }) => void) | null
): Promise<void> {
  const callback = onComplete ?? currentOnSyncComplete;
  const result = await processPendingSync(currentOnOrdersSynced ?? undefined);
  if (callback) {
    callback(result);
  }
}

export async function getPendingCount(): Promise<number> {
  const pending = await loadPendingRecords();
  return pending.length;
}

export async function getLastSyncTime(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

export function startAutoSync(
  getOrdersRef: () => Order[],
  getUserEmail: () => string | undefined,
  onSyncComplete?: (result: { synced: number; failed: number; pending: number; lastSyncTime: string | null }) => void
): void {
  if (syncIntervalId) {
    console.log('[AutoSync] Already running');
    return;
  }

  console.log('[AutoSync] Starting auto-sync, interval:', SYNC_INTERVAL, 'ms');

  if (onSyncComplete) {
    currentOnSyncComplete = onSyncComplete;
  }

  const doSync = async () => {
    const email = getUserEmail();
    if (!email) {
      console.log('[AutoSync] No user email, skipping');
      return;
    }

    const currentOrders = getOrdersRef();
    console.log('[AutoSync] Current orders count:', currentOrders.length);
    const todayOrders = currentOrders.filter(o => o.date.split('T')[0] === getTodayKey());

    if (todayOrders.length > 0) {
      console.log('[AutoSync] Queuing', todayOrders.length, 'today orders for sync');
      await queueSalesForSync(todayOrders, email);
    }

    const result = await processPendingSync();
    if (onSyncComplete) {
      onSyncComplete(result);
    }
  };

  syncIntervalId = setInterval(doSync, SYNC_INTERVAL);

  connectivityUnsubscribe = addConnectivityListener(async (online) => {
    if (online) {
      console.log('[AutoSync] Connection restored! Triggering immediate sync...');
      const pendingCount = await getPendingCount();
      if (pendingCount > 0) {
        console.log('[AutoSync]', pendingCount, 'pending records found, syncing now...');
        await doSync();
      }
    } else {
      console.log('[AutoSync] Connection lost, will sync when back online');
    }
  });

  setTimeout(doSync, 3000);
}

export function stopAutoSync(): void {
  if (syncIntervalId) {
    clearInterval(syncIntervalId);
    syncIntervalId = null;
  }
  if (connectivityUnsubscribe) {
    connectivityUnsubscribe();
    connectivityUnsubscribe = null;
  }
  currentOnSyncComplete = null;
  console.log('[AutoSync] Stopped');
}
