import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useMutation } from '@tanstack/react-query';
import createContextHook from '@nkzw/create-context-hook';
import { Category, MenuItem, Order, OrderItem, BusinessInfo, SelectedAddOn, PrinterConfig, PrinterInfo, AdminActionLog } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { defaultCategories, defaultMenuItems } from '@/mocks/menu';
import { generateId, padInvoice, formatTime } from '@/utils/helpers';
import { startAutoSync, stopAutoSync, getLastSyncTime, getPendingCount } from '@/utils/autoSync';
import { startConnectivityMonitor, stopConnectivityMonitor } from '@/utils/connectivityCheck';

const getStorageKey = (baseKey: string, email?: string | null) => {
  if (!email) return baseKey; // Fallback to global if strictly offline/anonymous
  // Sanitize email for storage key to avoid weird character issues
  const safeEmail = email.toLowerCase().replace(/[^a-z0-9@.-]/g, '');
  return `${baseKey}_${safeEmail}`;
};

const BASE_STORAGE_KEYS = {
  CATEGORIES: 'zeepos_categories',
  MENU_ITEMS: 'zeepos_menu_items',
  ORDERS: 'zeepos_orders',
  BUSINESS_INFO: 'zeepos_business_info',
  PRINTER_CONFIG: 'zeepos_printer_config',
};

const defaultPrinterConfig: PrinterConfig = {
  savedPrinters: [],
  defaultPrinterId: null,
  autoPrint: false,
  paperWidth: '80mm',
};

const defaultBusinessInfo: BusinessInfo = {
  name: 'ZeePOs Cafe',
  tin: '',
  address: '',
  phone: '',
  invoicePrefix: 'ZP',
  invoiceRangeStart: 1,
  invoiceRangeEnd: 999999,
  currentInvoice: 1,
  logoUri: null,
  email: '',
  adminActionPasswords: [],
};

async function loadFromStorage<T>(key: string, fallback: T): Promise<T> {
  try {
    const stored = await AsyncStorage.getItem(key);
    if (stored) {
      return JSON.parse(stored) as T;
    }
    return fallback;
  } catch (e) {
    console.log('Error loading from storage:', key, e);
    return fallback;
  }
}

async function saveToStorage<T>(key: string, data: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.log('Error saving to storage:', key, e);
  }
}

function computeOrderItemTotal(item: OrderItem): number {
  const addOnsPrice = item.selectedAddOns?.reduce((sum, sa) => sum + sa.addOn.price * sa.quantity, 0) ?? 0;
  return (item.menuItem.price + addOnsPrice) * item.quantity;
}

export const [AppProvider, useApp] = createContextHook(() => {
  const [categories, setCategories] = useState<Category[]>(defaultCategories);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(defaultMenuItems);
  const [orders, setOrders] = useState<Order[]>([]);
  const [businessInfo, setBusinessInfo] = useState<BusinessInfo>(defaultBusinessInfo);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [printerConfig, setPrinterConfig] = useState<PrinterConfig>(defaultPrinterConfig);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const { user } = useAuth();

  const initQuery = useQuery({
    queryKey: ['init', user?.email], // Refetch and swap data whenever the user logs in/out!
    queryFn: async () => {
      const email = user?.email; // Bind to current tenant

      const [cats, items, ords, biz, pConf] = await Promise.all([
        loadFromStorage<Category[]>(getStorageKey(BASE_STORAGE_KEYS.CATEGORIES, email), defaultCategories),
        loadFromStorage<MenuItem[]>(getStorageKey(BASE_STORAGE_KEYS.MENU_ITEMS, email), defaultMenuItems),
        loadFromStorage<Order[]>(getStorageKey(BASE_STORAGE_KEYS.ORDERS, email), []),
        loadFromStorage<BusinessInfo>(getStorageKey(BASE_STORAGE_KEYS.BUSINESS_INFO, email), defaultBusinessInfo),
        loadFromStorage<PrinterConfig>(getStorageKey(BASE_STORAGE_KEYS.PRINTER_CONFIG, email), defaultPrinterConfig),
      ]);
      return { categories: cats, menuItems: items, orders: ords, businessInfo: biz, printerConfig: pConf };
    },
    staleTime: Infinity,
  });

  useEffect(() => {
    if (initQuery.data) {
      setCategories(initQuery.data.categories);
      setMenuItems(initQuery.data.menuItems);
      setOrders(initQuery.data.orders);
      setBusinessInfo(initQuery.data.businessInfo);
      setPrinterConfig(initQuery.data.printerConfig);
      setIsInitialized(true);
    }
  }, [initQuery.data]);

  const { mutate: saveCategories } = useMutation({
    mutationFn: (cats: Category[]) => saveToStorage(getStorageKey(BASE_STORAGE_KEYS.CATEGORIES, user?.email), cats),
  });

  const { mutate: saveMenuItems } = useMutation({
    mutationFn: (items: MenuItem[]) => saveToStorage(getStorageKey(BASE_STORAGE_KEYS.MENU_ITEMS, user?.email), items),
  });

  const { mutate: saveOrders } = useMutation({
    mutationFn: (ords: Order[]) => saveToStorage(getStorageKey(BASE_STORAGE_KEYS.ORDERS, user?.email), ords),
  });

  const { mutate: saveBusinessInfo } = useMutation({
    mutationFn: (biz: BusinessInfo) => saveToStorage(getStorageKey(BASE_STORAGE_KEYS.BUSINESS_INFO, user?.email), biz),
  });

  const { mutate: savePrinterConfig } = useMutation({
    mutationFn: (conf: PrinterConfig) => saveToStorage(getStorageKey(BASE_STORAGE_KEYS.PRINTER_CONFIG, user?.email), conf),
  });

  const ordersRef = useRef<Order[]>(orders);
  const userRef = useRef(user);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [adminActions, setAdminActions] = useState<AdminActionLog[]>([]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (!isInitialized) return;

    startConnectivityMonitor(30000);

    startAutoSync(
      () => ordersRef.current,
      () => userRef.current?.email,
      (result) => {
        console.log('[AppContext] Auto-sync completed:', result.synced, 'synced,', result.failed, 'failed,', result.pending, 'pending');
        if (result.synced > 0) {
          setLastSyncTime(result.lastSyncTime);
          setSyncStatus('success');
        } else if (result.failed > 0) {
          setSyncStatus('error');
        }
        setPendingSyncCount(result.pending);
      }
    );

    import('@/utils/autoSync').then(({ setOnOrdersSyncedCallback }) => {
      setOnOrdersSyncedCallback((syncedIds) => {
        setOrders(prev => {
          let mutated = false;
          const next = prev.map(o => {
            if (syncedIds.includes(o.id) && !o.isSynced) {
              mutated = true;
              return { ...o, isSynced: true };
            }
            return o;
          });
          if (mutated) {
            saveToStorage(getStorageKey(BASE_STORAGE_KEYS.ORDERS, userRef.current?.email), next);
          }
          return next;
        });
      });
    });

    getPendingCount().then(setPendingSyncCount);
    getLastSyncTime().then(setLastSyncTime);

    return () => {
      stopAutoSync();
      stopConnectivityMonitor();
    };
  }, [isInitialized]);

  const addToCart = useCallback((item: MenuItem, selectedAddOns?: SelectedAddOn[]) => {
    const addOnsTotal = selectedAddOns?.reduce((sum, sa) => sum + sa.addOn.price * sa.quantity, 0) ?? 0;
    const addOnsKey = selectedAddOns?.map(sa => `${sa.addOn.id}:${sa.quantity}`).sort().join(',') ?? '';

    setCart(prev => {
      const existing = prev.find(ci => {
        if (ci.menuItem.id !== item.id) return false;
        const existingKey = ci.selectedAddOns?.map(sa => `${sa.addOn.id}:${sa.quantity}`).sort().join(',') ?? '';
        return existingKey === addOnsKey;
      });

      if (existing) {
        return prev.map(ci => {
          if (ci.menuItem.id !== item.id) return ci;
          const existingKey = ci.selectedAddOns?.map(sa => `${sa.addOn.id}:${sa.quantity}`).sort().join(',') ?? '';
          if (existingKey !== addOnsKey) return ci;
          return { ...ci, quantity: ci.quantity + 1 };
        });
      }

      return [...prev, {
        menuItem: item,
        quantity: 1,
        selectedAddOns: selectedAddOns && selectedAddOns.length > 0 ? selectedAddOns : undefined,
        addOnsTotal: addOnsTotal > 0 ? addOnsTotal : undefined,
      }];
    });
  }, []);

  const removeFromCart = useCallback((index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  }, []);

  const updateCartQuantity = useCallback((index: number, quantity: number) => {
    if (quantity <= 0) {
      setCart(prev => prev.filter((_, i) => i !== index));
    } else {
      setCart(prev =>
        prev.map((ci, i) => i === index ? { ...ci, quantity } : ci)
      );
    }
  }, []);

  const reorderCart = useCallback((fromIndex: number, toIndex: number) => {
    setCart(prev => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartTotal = useMemo(() => {
    return cart.reduce((sum, ci) => sum + computeOrderItemTotal(ci), 0);
  }, [cart]);

  const cartItemCount = useMemo(() => {
    return cart.reduce((sum, ci) => sum + ci.quantity, 0);
  }, [cart]);

  const checkout = useCallback((paymentMethod: string): Order | null => {
    if (cart.length === 0) return null;

    const invoiceNum = padInvoice(businessInfo.currentInvoice, businessInfo.invoicePrefix);
    const nowISO = new Date().toISOString();
    const order: Order = {
      id: generateId(),
      items: [...cart],
      total: cartTotal,
      date: nowISO,
      time: formatTime(nowISO),
      paymentMethod,
      invoiceNumber: invoiceNum,
      status: 'completed',
      userEmail: user?.email,
      isSynced: false,
    };

    const updatedOrders = [...orders, order];
    setOrders(updatedOrders);
    saveOrders(updatedOrders);

    const updatedBiz = {
      ...businessInfo,
      currentInvoice: businessInfo.currentInvoice + 1,
    };
    setBusinessInfo(updatedBiz);
    saveBusinessInfo(updatedBiz);

    setCart([]);
    return order;
  }, [cart, cartTotal, businessInfo, orders, saveOrders, saveBusinessInfo, user?.email]);

  const voidOrder = useCallback((orderId: string, reason: string) => {
    const updated = orders.map(o =>
      o.id === orderId ? { ...o, status: 'voided' as const, correctionNote: reason, isSynced: false } : o
    );
    setOrders(updated);
    saveOrders(updated);
  }, [orders, saveOrders]);

  const correctOrder = useCallback((orderId: string, correctedItems: OrderItem[], note: string): Order | null => {
    const original = orders.find(o => o.id === orderId);
    if (!original) return null;

    const voidedOrders = orders.map(o =>
      o.id === orderId ? { ...o, status: 'voided' as const, correctionNote: `Corrected: ${note}`, isSynced: false } : o
    );

    const invoiceNum = padInvoice(businessInfo.currentInvoice, businessInfo.invoicePrefix);
    const newTotal = correctedItems.reduce((sum, ci) => sum + computeOrderItemTotal(ci), 0);

    const correctedOrder: Order = {
      id: generateId(),
      items: correctedItems,
      total: newTotal,
      date: new Date().toISOString(),
      paymentMethod: original.paymentMethod,
      invoiceNumber: invoiceNum,
      status: 'corrected',
      correctedFrom: original.invoiceNumber,
      correctionNote: note,
      isSynced: false,
    };

    const updatedOrders = [...voidedOrders, correctedOrder];
    setOrders(updatedOrders);
    saveOrders(updatedOrders);

    const updatedBiz = {
      ...businessInfo,
      currentInvoice: businessInfo.currentInvoice + 1,
    };
    setBusinessInfo(updatedBiz);
    saveBusinessInfo(updatedBiz);

    return correctedOrder;
  }, [orders, businessInfo, saveOrders, saveBusinessInfo]);

  const addCategory = useCallback((category: Category) => {
    const updated = [...categories, category];
    setCategories(updated);
    saveCategories(updated);
  }, [categories, saveCategories]);

  const reorderCategories = useCallback((fromIndex: number, toIndex: number) => {
    setCategories(prev => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      saveCategories(updated);
      return updated;
    });
  }, [saveCategories]);

  const updateCategory = useCallback((category: Category) => {
    const updated = categories.map(c => c.id === category.id ? category : c);
    setCategories(updated);
    saveCategories(updated);
  }, [categories, saveCategories]);

  const deleteCategory = useCallback((id: string) => {
    const updated = categories.filter(c => c.id !== id);
    setCategories(updated);
    saveCategories(updated);
  }, [categories, saveCategories]);

  const addMenuItem = useCallback((item: MenuItem) => {
    const updated = [...menuItems, item];
    setMenuItems(updated);
    saveMenuItems(updated);
  }, [menuItems, saveMenuItems]);

  const updateMenuItem = useCallback((item: MenuItem) => {
    const updated = menuItems.map(m => m.id === item.id ? item : m);
    setMenuItems(updated);
    saveMenuItems(updated);
  }, [menuItems, saveMenuItems]);

  const deleteMenuItem = useCallback((id: string) => {
    const updated = menuItems.filter(m => m.id !== id);
    setMenuItems(updated);
    saveMenuItems(updated);
  }, [menuItems, saveMenuItems]);

  const updateBusinessInfoFn = useCallback((info: Partial<BusinessInfo>) => {
    const updated = { ...businessInfo, ...info };
    setBusinessInfo(updated);
    saveBusinessInfo(updated);
  }, [businessInfo, saveBusinessInfo]);

  const addSavedPrinter = useCallback((printer: PrinterInfo) => {
    const updated = { ...printerConfig, savedPrinters: [...printerConfig.savedPrinters, printer] };
    if (!updated.defaultPrinterId) {
      updated.defaultPrinterId = printer.id;
    }
    setPrinterConfig(updated);
    savePrinterConfig(updated);
  }, [printerConfig, savePrinterConfig]);

  const removeSavedPrinter = useCallback((printerId: string) => {
    const updated = {
      ...printerConfig,
      savedPrinters: printerConfig.savedPrinters.filter(p => p.id !== printerId),
      defaultPrinterId: printerConfig.defaultPrinterId === printerId ? null : printerConfig.defaultPrinterId,
    };
    setPrinterConfig(updated);
    savePrinterConfig(updated);
  }, [printerConfig, savePrinterConfig]);

  const updateSavedPrinter = useCallback((printer: PrinterInfo) => {
    const updated = {
      ...printerConfig,
      savedPrinters: printerConfig.savedPrinters.map(p => p.id === printer.id ? printer : p),
    };
    setPrinterConfig(updated);
    savePrinterConfig(updated);
  }, [printerConfig, savePrinterConfig]);

  const setDefaultPrinter = useCallback((printerId: string | null) => {
    const updated = { ...printerConfig, defaultPrinterId: printerId };
    setPrinterConfig(updated);
    savePrinterConfig(updated);
  }, [printerConfig, savePrinterConfig]);

  const updatePrinterConfig = useCallback((partial: Partial<PrinterConfig>) => {
    const updated = { ...printerConfig, ...partial };
    setPrinterConfig(updated);
    savePrinterConfig(updated);
  }, [printerConfig, savePrinterConfig]);

  const deleteOrder = useCallback((id: string) => {
    const updated = orders.map(o =>
      o.id === id ? { ...o, status: 'deleted' as const, isSynced: false } : o
    );
    setOrders(updated);
    saveOrders(updated);
  }, [orders, saveOrders]);

  const bulkDeleteOrders = useCallback((olderThanDays: number, reason: string) => {
    const now = new Date();
    // the cutoff date is X days ago
    const cutoffDate = new Date(now.getTime() - olderThanDays * 24 * 60 * 60 * 1000);

    // Safety check: ensure we never delete anything within the last 7 days!
    const minimumSafeDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const effectiveCutoff = new Date(Math.min(cutoffDate.getTime(), minimumSafeDate.getTime()));

    const updated = orders.map(o => {
      const orderDate = new Date(o.date);
      // Only delete completed, voided, or corrected orders older than the cutoff
      if (orderDate < effectiveCutoff && o.status !== 'deleted') {
        const newAction: AdminActionLog = {
          id: generateId(),
          orderId: o.id,
          invoiceNumber: o.invoiceNumber,
          action: 'delete' as const,
          adminUsername: 'Admin', // Bulk action
          reason: `Bulk delete: ${reason}`,
          timestamp: now.toISOString(),
        };

        return {
          ...o,
          status: 'deleted' as const,
          isSynced: false,
          adminLogs: o.adminLogs ? [...o.adminLogs, newAction] : [newAction]
        };
      }
      return o;
    });

    setOrders(updated);
    saveOrders(updated);
  }, [orders, saveOrders]);

  const logAdminAction = useCallback((order: Order, action: 'void' | 'delete' | 'correction', adminUsername: string, reason?: string) => {
    const newAction: AdminActionLog = {
      id: generateId(),
      orderId: order.id,
      invoiceNumber: order.invoiceNumber,
      action,
      adminUsername,
      reason,
      timestamp: new Date().toISOString(),
    };

    // Attach the action permanently to the Order object itself
    const updated = orders.map(o => {
      if (o.id === order.id) {
        return {
          ...o,
          adminLogs: o.adminLogs ? [...o.adminLogs, newAction] : [newAction],
          isSynced: false,
        };
      }
      return o;
    });

    setOrders(updated);
    saveOrders(updated);
  }, [orders, saveOrders]);

  return {
    categories,
    menuItems,
    orders,
    businessInfo,
    cart,
    cartTotal,
    cartItemCount,
    isInitialized,
    printerConfig,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    reorderCart,
    clearCart,
    checkout,
    voidOrder,
    correctOrder,
    addCategory,
    reorderCategories,
    updateCategory,
    deleteCategory,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    updateBusinessInfo: updateBusinessInfoFn,
    deleteOrder,
    bulkDeleteOrders,
    lastSyncTime,
    syncStatus,
    pendingSyncCount,
    setSyncStatus,
    setLastSyncTime,
    setPendingSyncCount,
    addSavedPrinter,
    removeSavedPrinter,
    updateSavedPrinter,
    setDefaultPrinter,
    updatePrinterConfig,
    logAdminAction,
  };
});
