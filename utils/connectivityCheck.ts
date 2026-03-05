import { Platform } from 'react-native';

let isOnline = true;
let listeners: ((online: boolean) => void)[] = [];
let consecutiveFailures = 0;
const MAX_FAILURES_BEFORE_OFFLINE = 2;

export function getIsOnline(): boolean {
  return isOnline;
}

export function addConnectivityListener(listener: (online: boolean) => void): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter(l => l !== listener);
  };
}

function notifyListeners(online: boolean) {
  if (isOnline !== online) {
    console.log('[Connectivity] Status changed:', online ? 'ONLINE' : 'OFFLINE');
    isOnline = online;
    listeners.forEach(l => l(online));
  }
}

async function tryFetch(url: string, timeoutMs: number): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    await fetch(url, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return true;
  } catch {
    return false;
  }
}

export async function checkConnectivity(): Promise<boolean> {
  if (Platform.OS === 'web') {
    const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!navOnline) {
      console.log('[Connectivity] navigator.onLine is false');
      notifyListeners(false);
      return false;
    }
  }

  const endpoints = [
    'https://clients3.google.com/generate_204',
    'https://www.gstatic.com/generate_204',
    'https://httpbin.org/status/200',
  ];

  for (const url of endpoints) {
    const result = await tryFetch(url, 5000);
    if (result) {
      consecutiveFailures = 0;
      notifyListeners(true);
      return true;
    }
  }

  consecutiveFailures++;
  console.log('[Connectivity] All endpoints failed, consecutive failures:', consecutiveFailures);

  if (consecutiveFailures >= MAX_FAILURES_BEFORE_OFFLINE) {
    notifyListeners(false);
    return false;
  }

  return isOnline;
}

let intervalId: ReturnType<typeof setInterval> | null = null;
let webListenersAttached = false;

export function startConnectivityMonitor(intervalMs: number = 30000): void {
  if (intervalId) return;
  console.log('[Connectivity] Starting monitor, interval:', intervalMs, 'ms');
  checkConnectivity();
  intervalId = setInterval(checkConnectivity, intervalMs);

  if (Platform.OS === 'web' && !webListenersAttached && typeof window !== 'undefined') {
    webListenersAttached = true;
    window.addEventListener('online', () => {
      console.log('[Connectivity] Browser online event');
      consecutiveFailures = 0;
      notifyListeners(true);
      listeners.forEach(l => l(true));
    });
    window.addEventListener('offline', () => {
      console.log('[Connectivity] Browser offline event');
      notifyListeners(false);
    });
  }
}

export function stopConnectivityMonitor(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    console.log('[Connectivity] Monitor stopped');
  }
}
