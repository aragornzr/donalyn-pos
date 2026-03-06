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

const STORAGE_KEYS = {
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
    queryKey: ['init'],
    queryFn: async () => {
      const [cats, items, ords, biz, pConf] = await Promise.all([
        loadFromStorage<Category[]>(STORAGE_KEYS.CATEGORIES, defaultCategories),
        loadFromStorage<MenuItem[]>(STORAGE_KEYS.MENU_ITEMS, defaultMenuItems),
        loadFromStorage<Order[]>(STORAGE_KEYS.ORDERS, []),
        loadFromStorage<BusinessInfo>(STORAGE_KEYS.BUSINESS_INFO, defaultBusinessInfo),
        loadFromStorage<PrinterConfig>(STORAGE_KEYS.PRINTER_CONFIG, defaultPrinterConfig),
      ]);
      return { categories: cats, menuItems: items, orders: ords, businessInfo: biz, printerConfig: pConf };
    },
    staleTime: Infinity,
  });

  useEffect(() => {
    if (initQuery.data && !isInitialized) {
      setCategories(initQuery.data.categories);
      setMenuItems(initQuery.data.menuItems);
      setOrders(initQuery.data.orders);
      setBusinessInfo(initQuery.data.businessInfo);
      setPrinterConfig(initQuery.data.printerConfig);
      setIsInitialized(true);
    }
  }, [initQuery.data, isInitialized]);

  const { mutate: saveCategories } = useMutation({
    mutationFn: (cats: Category[]) => saveToStorage(STORAGE_KEYS.CATEGORIES, cats),
  });

  const { mutate: saveMenuItems } = useMutation({
    mutationFn: (items: MenuItem[]) => saveToStorage(STORAGE_KEYS.MENU_ITEMS, items),
  });

  const { mutate: saveOrders } = useMutation({
    mutationFn: (ords: Order[]) => saveToStorage(STORAGE_KEYS.ORDERS, ords),
  });

  const { mutate: saveBusinessInfo } = useMutation({
    mutationFn: (biz: BusinessInfo) => saveToStorage(STORAGE_KEYS.BUSINESS_INFO, biz),
  });

  const { mutate: savePrinterConfig } = useMutation({
    mutationFn: (conf: PrinterConfig) => saveToStorage(STORAGE_KEYS.PRINTER_CONFIG, conf),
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
            saveToStorage(STORAGE_KEYS.ORDERS, next);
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
    const updated = [...adminActions, newAction];
    setAdminActions(updated);
    // Ideally we persist this array through AsyncStorage or AWS directly.
    // For this implementation, we will push it when sales sync.
  }, [adminActions]);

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
    adminActions,
    logAdminAction,
  };
});
