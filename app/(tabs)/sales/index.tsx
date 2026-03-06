import React, { useMemo, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  ScrollView,
  TextInput,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CalendarDays, TrendingUp, Package, ChevronDown, ChevronUp, Trash2, Receipt,
  X, AlertTriangle, Edit3, Ban, Plus, Minus, FileWarning, Upload,
  BarChart3, Clock,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Colors from '@/constants/colors';
import { useApp } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { Order, OrderItem, DailySales, SalesPeriod } from '@/types';
import { formatCurrency, formatDate, formatTime, getTodayKey } from '@/utils/helpers';
import { buildSyncRecord, uploadSalesToAws, computeSalesSummary } from '@/utils/salesSync';
import { queueSalesForSync, processPendingSync, getPendingCount } from '@/utils/autoSync';
import { checkConnectivity } from '@/utils/connectivityCheck';

export default function SalesScreen() {
  const insets = useSafeAreaInsets();
  const {
    orders, deleteOrder, voidOrder, correctOrder,
    lastSyncTime, syncStatus, pendingSyncCount,
    setSyncStatus, setLastSyncTime, setPendingSyncCount,
    businessInfo, logAdminAction, adminActions
  } = useApp();
  const { user } = useAuth();
  const [expandedDate, setExpandedDate] = useState<string | null>(getTodayKey());
  const [correctionOrder, setCorrectionOrder] = useState<Order | null>(null);
  const [correctionItems, setCorrectionItems] = useState<OrderItem[]>([]);
  const [correctionNote, setCorrectionNote] = useState<string>('');
  const [showCorrection, setShowCorrection] = useState<boolean>(false);
  const [selectedPeriod, setSelectedPeriod] = useState<SalesPeriod>('daily');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [adminPromptVisible, setAdminPromptVisible] = useState<boolean>(false);
  const [adminPassword, setAdminPassword] = useState<string>('');
  const [pendingAdminAction, setPendingAdminAction] = useState<{ type: 'void' | 'delete' | 'correction', order: Order } | null>(null);

  useEffect(() => {
    checkConnectivity().then(online => setIsOffline(!online));
  }, []);

  const formattedSyncTime = useMemo(() => {
    if (!lastSyncTime) return null;
    try {
      return new Date(lastSyncTime).toLocaleTimeString();
    } catch {
      return null;
    }
  }, [lastSyncTime]);

  const activeOrders = useMemo(() => {
    return orders.filter(o => o.status !== 'voided' && o.status !== 'deleted');
  }, [orders]);

  const dailySales = useMemo(() => {
    const map = new Map<string, Order[]>();
    orders.forEach(order => {
      const dateKey = order.date.split('T')[0];
      const existing = map.get(dateKey) ?? [];
      map.set(dateKey, [...existing, order]);
    });

    const result: DailySales[] = [];
    map.forEach((dayOrders, date) => {
      const activeDay = dayOrders.filter(o => o.status !== 'voided' && o.status !== 'deleted');
      result.push({
        date,
        orders: dayOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
        total: activeDay.reduce((s, o) => s + o.total, 0),
        itemCount: activeDay.reduce((s, o) => s + o.items.reduce((si, i) => si + i.quantity, 0), 0),
      });
    });

    return result.sort((a, b) => b.date.localeCompare(a.date));
  }, [orders]);

  const dailySummary = useMemo(() => computeSalesSummary(orders, 'daily'), [orders]);
  const weeklySummary = useMemo(() => computeSalesSummary(orders, 'weekly'), [orders]);
  const monthlySummary = useMemo(() => computeSalesSummary(orders, 'monthly'), [orders]);

  const currentSummary = useMemo(() => {
    switch (selectedPeriod) {
      case 'daily': return dailySummary;
      case 'weekly': return weeklySummary;
      case 'monthly': return monthlySummary;
    }
  }, [selectedPeriod, dailySummary, weeklySummary, monthlySummary]);

  const handleUploadSales = useCallback(async () => {
    if (!user?.email) {
      Alert.alert('Error', 'You must be logged in to upload sales');
      return;
    }

    const todayOrders = orders.filter(o => o.date.split('T')[0] === getTodayKey() && !o.isSynced);
    if (todayOrders.length === 0) {
      Alert.alert('Up to Date', 'All sales data for today is already uploaded.');
      return;
    }

    setIsUploading(true);
    setSyncStatus('syncing');
    try {
      const online = await checkConnectivity();
      setIsOffline(!online);

      if (!online) {
        await queueSalesForSync(todayOrders, user.email, adminActions);
        const count = await getPendingCount();
        setPendingSyncCount(count);
        setSyncStatus('idle');
        Alert.alert('Queued', 'Sales data has been queued and will upload when internet is available.');
      } else {
        let successCount = 0;
        let failCount = 0;
        let lastErrorMsg = '';

        for (const o of todayOrders) {
          const actionsForOrder = adminActions?.filter(a => a.orderId === o.id);
          const record = buildSyncRecord(o, user.email, actionsForOrder && actionsForOrder.length > 0 ? actionsForOrder : undefined);
          const result = await uploadSalesToAws(record);
          if (result.success) successCount++;
          else {
            failCount++;
            lastErrorMsg = result.message;
            await queueSalesForSync([o], user.email, adminActions);
          }
        }

        if (failCount === 0) {
          const now = new Date().toISOString();
          setLastSyncTime(now);
          setSyncStatus('success');
          setPendingSyncCount(await getPendingCount());
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          Alert.alert('Upload Complete', `${successCount} order(s) uploaded successfully.`);
        } else {
          setPendingSyncCount(await getPendingCount());
          setSyncStatus('error');
          Alert.alert('Queued', `Upload failed for ${failCount} orders: ${lastErrorMsg}\n\nData has been queued for automatic retry.`);
        }
      }
    } catch (e) {
      console.log('[Sales] Upload error:', e);
      setSyncStatus('error');
      Alert.alert('Error', 'Failed to upload sales data');
    } finally {
      setIsUploading(false);
    }
  }, [orders, user?.email, setSyncStatus, setLastSyncTime, setPendingSyncCount]);

  const handleUploadAll = useCallback(async () => {
    if (!user?.email) {
      Alert.alert('Error', 'You must be logged in to upload sales');
      return;
    }
    const unsyncedOrders = orders.filter(o => !o.isSynced);

    if (unsyncedOrders.length === 0) {
      Alert.alert('Up to Date', 'All sales data is already uploaded.');
      return;
    }

    Alert.alert(
      'Upload All Sales',
      `Upload ${unsyncedOrders.length} order(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Upload',
          onPress: async () => {
            setIsUploading(true);
            setSyncStatus('syncing');
            try {
              const online = await checkConnectivity();
              setIsOffline(!online);

              if (!online) {
                await queueSalesForSync(unsyncedOrders, user.email, adminActions);
                const count = await getPendingCount();
                setPendingSyncCount(count);
                setSyncStatus('idle');
                Alert.alert('Queued', 'All sales data has been queued and will upload when internet is available.');
              } else {
                let successCount = 0;
                let failCount = 0;

                for (const o of unsyncedOrders) {
                  const actionsForOrder = adminActions?.filter(a => a.orderId === o.id);
                  const record = buildSyncRecord(o, user.email, actionsForOrder && actionsForOrder.length > 0 ? actionsForOrder : undefined);
                  console.log('[Sales] Uploading order:', o.id);
                  const result = await uploadSalesToAws(record);
                  if (result.success) {
                    successCount++;
                  } else {
                    failCount++;
                    await queueSalesForSync([o], user.email, adminActions);
                    console.log('[Sales] Upload failed for order:', o.id, result.message);
                  }
                }

                const now = new Date().toISOString();
                setLastSyncTime(now);
                setSyncStatus(failCount === 0 ? 'success' : 'error');
                const count = await getPendingCount();
                setPendingSyncCount(count);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert(
                  'Upload Complete',
                  `${successCount} order(s) uploaded successfully${failCount > 0 ? `, ${failCount} queued for retry` : ''}`
                );
              }
            } catch (e) {
              console.log('[Sales] Bulk upload error:', e);
              setSyncStatus('error');
              Alert.alert('Error', 'Failed to upload sales data');
            } finally {
              setIsUploading(false);
            }
          },
        },
      ]
    );
  }, [orders, user?.email, setSyncStatus, setLastSyncTime, setPendingSyncCount]);

  const handleSyncPending = useCallback(async () => {
    if (pendingSyncCount === 0) {
      Alert.alert('No Pending', 'All sales data is up to date.');
      return;
    }
    setIsUploading(true);
    setSyncStatus('syncing');
    try {
      const online = await checkConnectivity();
      setIsOffline(!online);

      if (!online) {
        setSyncStatus('idle');
        Alert.alert(
          'No Internet',
          `${pendingSyncCount} record(s) are queued and will automatically upload when internet connection is restored.`
        );
        return;
      }

      const result = await processPendingSync();
      if (result.synced > 0) {
        setLastSyncTime(result.lastSyncTime);
        setSyncStatus('success');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (result.failed > 0) {
        setSyncStatus('error');
      } else {
        setSyncStatus('idle');
      }
      setPendingSyncCount(result.pending);

      if (result.synced > 0 && result.pending === 0) {
        Alert.alert('Sync Complete', `${result.synced} record(s) uploaded successfully.`);
      } else if (result.synced > 0 && result.pending > 0) {
        Alert.alert('Partial Sync', `${result.synced} synced, ${result.pending} still pending. Will retry automatically.`);
      } else if (result.pending > 0) {
        Alert.alert('Sync Failed', `Could not upload ${result.pending} record(s). Will retry automatically when connection is stable.`);
      } else {
        Alert.alert('Up to Date', 'All sales data has been synced.');
      }
    } catch (e) {
      console.log('[Sales] Sync pending error:', e);
      setSyncStatus('error');
      Alert.alert('Error', 'Failed to process pending sync. Will retry automatically.');
    } finally {
      setIsUploading(false);
    }
  }, [pendingSyncCount, setSyncStatus, setLastSyncTime, setPendingSyncCount]);

  const handleDeleteOrder = useCallback((orderId: string) => {
    Alert.alert('Delete Order', 'Are you sure you want to permanently delete this order record?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteOrder(orderId) },
    ]);
  }, [deleteOrder]);

  const handleVoidOrder = useCallback((order: Order) => {
    Alert.alert(
      'Void Order',
      `Void order ${order.invoiceNumber}? This marks it as cancelled but keeps the record.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Void',
          style: 'destructive',
          onPress: () => {
            Alert.alert('Void Reason', 'Please provide a reason:', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Customer Request',
                onPress: () => {
                  voidOrder(order.id, 'Customer Request');
                  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                },
              },
              {
                text: 'Wrong Order',
                onPress: () => {
                  voidOrder(order.id, 'Wrong Order');
                  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                },
              },
              {
                text: 'Other',
                onPress: () => {
                  voidOrder(order.id, 'Other');
                  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                },
              },
            ]);
          },
        },
      ],
    );
  }, [voidOrder]);

  const requestAdminAction = useCallback((type: 'void' | 'delete' | 'correction', order: Order) => {
    setPendingAdminAction({ type, order });
    setAdminPassword('');
    setAdminPromptVisible(true);
  }, []);

  const openCorrection = useCallback((order: Order) => {
    setCorrectionOrder(order);
    setCorrectionItems(order.items.map(i => ({ ...i })));
    setCorrectionNote('');
    setShowCorrection(true);
  }, []);

  const verifyAdminPassword = useCallback(() => {
    const validPasswords = businessInfo.adminActionPasswords || [];
    const isValid = validPasswords.includes(adminPassword) || (validPasswords.length === 0 && adminPassword === 'admin123');

    if (isValid) {
      setAdminPromptVisible(false);
      setAdminPassword('');
      if (pendingAdminAction) {
        let reasonStr;
        switch (pendingAdminAction.type) {
          case 'delete':
            handleDeleteOrder(pendingAdminAction.order.id);
            reasonStr = 'Deleted by Admin';
            break;
          case 'void':
            handleVoidOrder(pendingAdminAction.order);
            reasonStr = 'Voided by Admin';
            break;
          case 'correction':
            openCorrection(pendingAdminAction.order);
            reasonStr = 'Corrected by Admin';
            break;
        }

        const effectiveName = user?.email || 'Admin Delegate';
        logAdminAction(pendingAdminAction.order, pendingAdminAction.type, effectiveName, reasonStr);
      }
      setPendingAdminAction(null);
    } else {
      Alert.alert('Unauthorized', 'Incorrect admin password.');
    }
  }, [adminPassword, businessInfo.adminActionPasswords, pendingAdminAction, handleDeleteOrder, handleVoidOrder, openCorrection, logAdminAction, user?.email]);

  const updateCorrectionQty = useCallback((idx: number, qty: number) => {
    setCorrectionItems(prev => {
      if (qty <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((item, i) => i === idx ? { ...item, quantity: qty } : item);
    });
  }, []);

  const removeCorrectionItem = useCallback((idx: number) => {
    setCorrectionItems(prev => prev.filter((_, i) => i !== idx));
  }, []);

  const handleCorrection = useCallback(() => {
    if (!correctionOrder) return;
    if (correctionItems.length === 0) {
      Alert.alert('Error', 'Corrected order must have at least one item');
      return;
    }
    if (!correctionNote.trim()) {
      Alert.alert('Error', 'Please provide a correction note');
      return;
    }

    const result = correctOrder(correctionOrder.id, correctionItems, correctionNote.trim());
    if (result) {
      setShowCorrection(false);
      setCorrectionOrder(null);
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Corrected', `New invoice: ${result.invoiceNumber}`);
    }
  }, [correctionOrder, correctionItems, correctionNote, correctOrder]);

  const correctionTotal = useMemo(() => {
    return correctionItems.reduce((sum, ci) => {
      const addOnsPrice = ci.selectedAddOns?.reduce((s, sa) => s + sa.addOn.price * sa.quantity, 0) ?? 0;
      return sum + (ci.menuItem.price + addOnsPrice) * ci.quantity;
    }, 0);
  }, [correctionItems]);

  const getStatusColor = useCallback((status: string) => {
    switch (status) {
      case 'voided': return Colors.error;
      case 'corrected': return Colors.warning;
      case 'deleted': return Colors.textLight;
      default: return Colors.success;
    }
  }, []);

  const getStatusLabel = useCallback((status: string) => {
    switch (status) {
      case 'voided': return 'VOIDED';
      case 'corrected': return 'CORRECTED';
      case 'deleted': return 'DELETED';
      default: return 'COMPLETED';
    }
  }, []);

  const periodLabels: Record<SalesPeriod, string> = { daily: 'Today', weekly: 'This Week', monthly: 'This Month' };

  const renderDaySection = useCallback(({ item }: { item: DailySales }) => {
    const isExpanded = expandedDate === item.date;
    const isToday = item.date === getTodayKey();
    const voidedCount = item.orders.filter(o => o.status === 'voided').length;
    const deletedCount = item.orders.filter(o => o.status === 'deleted').length;

    return (
      <View style={styles.daySection}>
        <TouchableOpacity
          style={[styles.dayHeader, isToday && styles.dayHeaderToday]}
          onPress={() => setExpandedDate(isExpanded ? null : item.date)}
          activeOpacity={0.7}
        >
          <View style={styles.dayHeaderLeft}>
            <View style={[styles.dayIconWrap, isToday && styles.dayIconWrapToday]}>
              <CalendarDays size={16} color={isToday ? Colors.white : Colors.primary} />
            </View>
            <View>
              <Text style={styles.dayDate}>
                {isToday ? 'Today' : formatDate(item.date)}
              </Text>
              <Text style={styles.dayMeta}>
                {item.orders.length} orders · {item.itemCount} items
                {voidedCount > 0 ? ` · ${voidedCount} voided` : ''}
                {deletedCount > 0 ? ` · ${deletedCount} deleted` : ''}
              </Text>
            </View>
          </View>
          <View style={styles.dayHeaderRight}>
            <Text style={[styles.dayTotal, isToday && styles.dayTotalToday]}>{formatCurrency(item.total)}</Text>
            {isExpanded ? (
              <ChevronUp size={18} color={Colors.textLight} />
            ) : (
              <ChevronDown size={18} color={Colors.textLight} />
            )}
          </View>
        </TouchableOpacity>

        {isExpanded && (
          <View style={styles.dayOrders}>
            {item.orders.map(order => {
              const isVoided = order.status === 'voided';
              const isDeleted = order.status === 'deleted';
              const isStrikethrough = isVoided || isDeleted;
              const statusColor = getStatusColor(order.status ?? 'completed');

              return (
                <View
                  key={order.id}
                  style={[styles.orderCard, isStrikethrough && styles.orderCardVoided]}
                >
                  <View style={styles.orderHeader}>
                    <View style={styles.orderHeaderLeft}>
                      <View style={styles.orderInvoiceRow}>
                        <View style={styles.orderInvoiceWrap}>
                          <Receipt size={12} color={isStrikethrough ? Colors.textLight : Colors.primary} />
                          <Text style={[styles.orderInvoice, isStrikethrough && styles.orderInvoiceVoided]}>
                            {order.invoiceNumber}
                          </Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: statusColor + '15' }]}>
                          <Text style={[styles.statusText, { color: statusColor }]}>
                            {getStatusLabel(order.status ?? 'completed')}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.orderTime}>
                        {formatTime(order.date)} · {order.paymentMethod}
                      </Text>
                      {order.correctedFrom && (
                        <Text style={styles.correctedFromText}>
                          Corrected from: {order.correctedFrom}
                        </Text>
                      )}
                      {order.correctionNote && (
                        <Text style={styles.correctionNoteText}>
                          Note: {order.correctionNote}
                        </Text>
                      )}
                    </View>
                    <View style={styles.orderRight}>
                      <Text style={[styles.orderTotal, isStrikethrough && styles.orderTotalVoided]}>
                        {formatCurrency(order.total)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.orderItems}>
                    {order.items.map((ci, idx) => (
                      <View key={idx} style={styles.orderItemChip}>
                        <Text style={[styles.orderItemText, isStrikethrough && styles.orderItemTextVoided]}>
                          {ci.quantity}x {ci.menuItem.name}
                          {ci.selectedAddOns && ci.selectedAddOns.length > 0
                            ? ` (${ci.selectedAddOns.map(sa => sa.addOn.name).join(', ')})`
                            : ''}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {!isStrikethrough && (
                    <View style={styles.orderActions}>
                      <TouchableOpacity
                        style={styles.orderActionBtn}
                        onPress={() => requestAdminAction('correction', order)}
                      >
                        <Edit3 size={14} color={Colors.warning} />
                        <Text style={styles.orderActionTextCorrect}>Correction</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.orderActionBtn}
                        onPress={() => requestAdminAction('void', order)}
                      >
                        <Ban size={14} color={Colors.error} />
                        <Text style={styles.orderActionTextVoid}>Void</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.orderActionBtn}
                        onPress={() => requestAdminAction('delete', order)}
                      >
                        <Trash2 size={14} color={Colors.textLight} />
                        <Text style={styles.orderActionTextDelete}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  }, [expandedDate, handleDeleteOrder, handleVoidOrder, openCorrection, getStatusColor, getStatusLabel]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.titleRow}>
        <Text style={styles.screenTitle}>Sales</Text>
        <View style={styles.uploadButtons}>
          <TouchableOpacity
            style={styles.uploadTodayBtn}
            onPress={handleUploadSales}
            disabled={isUploading}
            activeOpacity={0.8}
            testID="upload-today"
          >
            {isUploading ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Upload size={14} color={Colors.white} />
            )}
            <Text style={styles.uploadTodayBtnText}>Today</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.uploadAllBtn}
            onPress={handleUploadAll}
            disabled={isUploading}
            activeOpacity={0.8}
            testID="upload-all"
          >
            <Upload size={14} color={Colors.primary} />
            <Text style={styles.uploadAllBtnText}>All</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.syncBar}>
        {isOffline && (
          <View style={styles.offlineBadge}>
            <Text style={styles.offlineBadgeText}>OFFLINE</Text>
          </View>
        )}
        {syncStatus === 'syncing' && (
          <View style={styles.syncingBadge}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.syncingBadgeText}>Syncing...</Text>
          </View>
        )}
        {pendingSyncCount > 0 && syncStatus !== 'syncing' && (
          <TouchableOpacity style={styles.pendingBadge} onPress={handleSyncPending} activeOpacity={0.7}>
            <Upload size={10} color={Colors.warning} />
            <Text style={styles.pendingBadgeText}>{pendingSyncCount} pending</Text>
          </TouchableOpacity>
        )}
        {formattedSyncTime && (
          <>
            <Clock size={12} color={Colors.success} />
            <Text style={styles.syncBarText}>Synced {formattedSyncTime}</Text>
          </>
        )}
        {!formattedSyncTime && !isOffline && syncStatus !== 'syncing' && (
          <Text style={styles.syncBarText}>Auto-sync every 5 min</Text>
        )}
      </View>

      <View style={styles.periodTabs}>
        {(['daily', 'weekly', 'monthly'] as SalesPeriod[]).map(p => (
          <TouchableOpacity
            key={p}
            style={[styles.periodTab, selectedPeriod === p && styles.periodTabActive]}
            onPress={() => setSelectedPeriod(p)}
            activeOpacity={0.7}
          >
            <Text style={[styles.periodTabText, selectedPeriod === p && styles.periodTabTextActive]}>
              {periodLabels[p]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryHeader}>
          <View style={styles.summaryIconWrap}>
            <BarChart3 size={18} color={Colors.primary} />
          </View>
          <View>
            <Text style={styles.summaryPeriodLabel}>{periodLabels[selectedPeriod]}</Text>
            {selectedPeriod !== 'daily' && (
              <Text style={styles.summaryDateRange}>
                {formatDate(currentSummary.startDate)} - {formatDate(currentSummary.endDate)}
              </Text>
            )}
          </View>
        </View>
        <View style={styles.summaryStats}>
          <View style={styles.summaryStat}>
            <Text style={styles.summaryStatValue}>{formatCurrency(currentSummary.totalSales)}</Text>
            <Text style={styles.summaryStatLabel}>Total Sales</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStat}>
            <Text style={styles.summaryStatValue}>{currentSummary.totalOrders}</Text>
            <Text style={styles.summaryStatLabel}>Orders</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStat}>
            <Text style={styles.summaryStatValue}>{currentSummary.totalItems}</Text>
            <Text style={styles.summaryStatLabel}>Items</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStat}>
            <Text style={styles.summaryStatValue}>{formatCurrency(currentSummary.averageOrderValue)}</Text>
            <Text style={styles.summaryStatLabel}>Avg Order</Text>
          </View>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <View style={styles.statIconWrap}>
            <TrendingUp size={18} color={Colors.primary} />
          </View>
          <Text style={styles.statLabel}>Today</Text>
          <Text style={styles.statValue}>{formatCurrency(dailySummary.totalSales)}</Text>
          <Text style={styles.statSub}>{dailySummary.totalOrders} orders</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIconWrap, { backgroundColor: Colors.accent + '15' }]}>
            <Package size={18} color={Colors.accent} />
          </View>
          <Text style={styles.statLabel}>All Time</Text>
          <Text style={styles.statValue}>{formatCurrency(activeOrders.reduce((s, o) => s + o.total, 0))}</Text>
          <Text style={styles.statSub}>{activeOrders.length} orders</Text>
        </View>
      </View>

      <FlatList
        data={dailySales}
        renderItem={renderDaySection}
        keyExtractor={item => item.date}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <CalendarDays size={48} color={Colors.textLight} />
            <Text style={styles.emptyText}>No sales yet</Text>
            <Text style={styles.emptySubtext}>Start taking orders from the POS tab</Text>
          </View>
        }
      />

      <Modal visible={showCorrection} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.correctionSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.correctionHandle} />
            <View style={styles.correctionHeader}>
              <View>
                <Text style={styles.correctionTitle}>Correct Order</Text>
                {correctionOrder && (
                  <Text style={styles.correctionInvoice}>{correctionOrder.invoiceNumber}</Text>
                )}
              </View>
              <TouchableOpacity
                onPress={() => setShowCorrection(false)}
                style={styles.correctionCloseBtn}
              >
                <X size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.warningBanner}>
              <FileWarning size={16} color={Colors.warning} />
              <Text style={styles.warningText}>
                This will void the original order and create a new corrected one.
              </Text>
            </View>

            <ScrollView style={styles.correctionItems} showsVerticalScrollIndicator={false}>
              {correctionItems.map((ci, idx) => {
                const addOnsPrice = ci.selectedAddOns?.reduce((s, sa) => s + sa.addOn.price * sa.quantity, 0) ?? 0;
                const lineTotal = (ci.menuItem.price + addOnsPrice) * ci.quantity;
                return (
                  <View key={idx} style={styles.correctionItem}>
                    <View style={styles.correctionItemInfo}>
                      <Text style={styles.correctionItemName}>{ci.menuItem.name}</Text>
                      {ci.selectedAddOns && ci.selectedAddOns.length > 0 && (
                        <Text style={styles.correctionItemAddOns}>
                          {ci.selectedAddOns.map(sa => sa.addOn.name).join(', ')}
                        </Text>
                      )}
                      <Text style={styles.correctionItemPrice}>{formatCurrency(lineTotal)}</Text>
                    </View>
                    <View style={styles.correctionItemActions}>
                      <TouchableOpacity
                        style={styles.correctionQtyBtn}
                        onPress={() => updateCorrectionQty(idx, ci.quantity - 1)}
                      >
                        <Minus size={14} color={Colors.primary} />
                      </TouchableOpacity>
                      <Text style={styles.correctionQtyText}>{ci.quantity}</Text>
                      <TouchableOpacity
                        style={styles.correctionQtyBtn}
                        onPress={() => updateCorrectionQty(idx, ci.quantity + 1)}
                      >
                        <Plus size={14} color={Colors.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.correctionDeleteBtn}
                        onPress={() => removeCorrectionItem(idx)}
                      >
                        <Trash2 size={14} color={Colors.error} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}

              {correctionItems.length === 0 && (
                <View style={styles.correctionEmpty}>
                  <AlertTriangle size={24} color={Colors.warning} />
                  <Text style={styles.correctionEmptyText}>All items removed</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.correctionFooter}>
              <View style={styles.correctionTotalRow}>
                <Text style={styles.correctionTotalLabel}>Original</Text>
                <Text style={styles.correctionTotalOriginal}>
                  {formatCurrency(correctionOrder?.total ?? 0)}
                </Text>
              </View>
              <View style={styles.correctionTotalRow}>
                <Text style={styles.correctionTotalLabel}>Corrected</Text>
                <Text style={styles.correctionTotalNew}>{formatCurrency(correctionTotal)}</Text>
              </View>
              {correctionOrder && correctionTotal !== correctionOrder.total && (
                <View style={styles.correctionTotalRow}>
                  <Text style={styles.correctionDiffLabel}>Difference</Text>
                  <Text style={[
                    styles.correctionDiffValue,
                    { color: correctionTotal > correctionOrder.total ? Colors.error : Colors.success },
                  ]}>
                    {correctionTotal > correctionOrder.total ? '+' : ''}
                    {formatCurrency(correctionTotal - correctionOrder.total)}
                  </Text>
                </View>
              )}

              <View style={styles.correctionNoteField}>
                <Text style={styles.correctionNoteLabel}>Correction Reason *</Text>
                <TextInput
                  style={styles.correctionNoteInput}
                  value={correctionNote}
                  onChangeText={setCorrectionNote}
                  placeholder="e.g., Wrong item, price adjustment..."
                  placeholderTextColor={Colors.textLight}
                  multiline
                  numberOfLines={2}
                />
              </View>

              <TouchableOpacity style={styles.correctionSaveBtn} onPress={handleCorrection}>
                <Edit3 size={18} color={Colors.white} />
                <Text style={styles.correctionSaveBtnText}>Apply Correction</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={adminPromptVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.adminModal}>
            <View style={styles.adminModalHeader}>
              <Text style={styles.adminModalTitle}>Admin Access Required</Text>
              <TouchableOpacity
                onPress={() => {
                  setAdminPromptVisible(false);
                  setPendingAdminAction(null);
                  setAdminPassword('');
                }}
              >
                <X size={20} color={Colors.textLight} />
              </TouchableOpacity>
            </View>
            <Text style={styles.adminModalSubtitle}>
              Please enter the admin password to perform this action.
            </Text>
            <TextInput
              style={styles.adminModalInput}
              value={adminPassword}
              onChangeText={setAdminPassword}
              placeholder="Admin Password"
              placeholderTextColor={Colors.textLight}
              secureTextEntry
              autoFocus
              onSubmitEditing={verifyAdminPassword}
            />
            <View style={styles.adminModalActions}>
              <TouchableOpacity
                style={styles.adminModalCancelBtn}
                onPress={() => {
                  setAdminPromptVisible(false);
                  setPendingAdminAction(null);
                  setAdminPassword('');
                }}
              >
                <Text style={styles.adminModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.adminModalConfirmBtn}
                onPress={verifyAdminPassword}
              >
                <Text style={styles.adminModalConfirmText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
  },
  screenTitle: {
    fontSize: 28,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  uploadButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  uploadTodayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  uploadTodayBtnText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  uploadAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary + '12',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.primary + '25',
  },
  uploadAllBtnText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  syncBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  syncBarText: {
    fontSize: 11,
    color: Colors.success,
    fontWeight: '500' as const,
  },
  offlineBadge: {
    backgroundColor: Colors.error + '15',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  offlineBadgeText: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: Colors.error,
    letterSpacing: 0.5,
  },
  syncingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary + '12',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  syncingBadgeText: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.warning + '15',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pendingBadgeText: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: Colors.warning,
  },
  periodTabs: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 8,
    marginBottom: 12,
  },
  periodTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  periodTabActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  periodTabText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  periodTabTextActive: {
    color: Colors.white,
  },
  summaryCard: {
    marginHorizontal: 20,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  summaryIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.primary + '12',
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryPeriodLabel: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  summaryDateRange: {
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 1,
  },
  summaryStats: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryStat: {
    flex: 1,
    alignItems: 'center',
  },
  summaryStatValue: {
    fontSize: 15,
    fontWeight: '800' as const,
    color: Colors.text,
  },
  summaryStatLabel: {
    fontSize: 10,
    color: Colors.textLight,
    fontWeight: '500' as const,
    marginTop: 2,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.3,
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: Colors.borderLight,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.primary + '12',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.textLight,
    fontWeight: '500' as const,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: Colors.text,
    marginTop: 2,
  },
  statSub: {
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  daySection: {
    marginBottom: 12,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  dayHeaderToday: {
    borderColor: Colors.primary + '30',
    backgroundColor: Colors.primary + '06',
  },
  dayHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dayIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.primary + '12',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayIconWrapToday: {
    backgroundColor: Colors.primary,
  },
  dayDate: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  dayMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  dayHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayTotal: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  dayTotalToday: {
    color: Colors.primary,
  },
  dayOrders: {
    marginTop: 8,
    gap: 8,
    paddingLeft: 8,
  },
  orderCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  orderCardVoided: {
    backgroundColor: Colors.errorLight,
    borderColor: Colors.error + '20',
    opacity: 0.8,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderHeaderLeft: {
    flex: 1,
  },
  orderInvoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderInvoiceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  orderInvoice: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  orderInvoiceVoided: {
    color: Colors.textLight,
    textDecorationLine: 'line-through',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700' as const,
    letterSpacing: 0.5,
  },
  orderTime: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  correctedFromText: {
    fontSize: 11,
    color: Colors.warning,
    marginTop: 2,
  },
  correctionNoteText: {
    fontSize: 11,
    color: Colors.textLight,
    fontStyle: 'italic' as const,
    marginTop: 1,
  },
  orderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  orderTotal: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  orderTotalVoided: {
    color: Colors.textLight,
    textDecorationLine: 'line-through',
  },
  orderItems: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  orderItemChip: {
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  orderItemText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500' as const,
  },
  orderItemTextVoided: {
    textDecorationLine: 'line-through',
    color: Colors.textLight,
  },
  orderActions: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: 4,
  },
  orderActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.surfaceAlt,
  },
  orderActionTextCorrect: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.warning,
  },
  orderActionTextVoid: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.error,
  },
  orderActionTextDelete: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.textLight,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
    gap: 8,
  },
  emptyText: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  emptySubtext: {
    fontSize: 14,
    color: Colors.textLight,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  correctionSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
    paddingTop: 8,
  },
  correctionHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  correctionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  correctionTitle: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  correctionInvoice: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '600' as const,
    marginTop: 2,
  },
  correctionCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.warningLight,
    marginHorizontal: 20,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  warningText: {
    fontSize: 13,
    color: Colors.warning,
    flex: 1,
    lineHeight: 18,
  },
  correctionItems: {
    paddingHorizontal: 20,
    maxHeight: 240,
  },
  correctionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  correctionItemInfo: {
    flex: 1,
  },
  correctionItemName: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  correctionItemAddOns: {
    fontSize: 12,
    color: Colors.accent,
    marginTop: 2,
  },
  correctionItemPrice: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
    marginTop: 2,
  },
  correctionItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  correctionQtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  correctionQtyText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.text,
    minWidth: 18,
    textAlign: 'center' as const,
  },
  correctionDeleteBtn: {
    marginLeft: 4,
    padding: 4,
  },
  correctionEmpty: {
    alignItems: 'center',
    paddingVertical: 30,
    gap: 8,
  },
  correctionEmptyText: {
    fontSize: 14,
    color: Colors.warning,
  },
  correctionFooter: {
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  correctionTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  correctionTotalLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  correctionTotalOriginal: {
    fontSize: 14,
    color: Colors.textLight,
    textDecorationLine: 'line-through',
  },
  correctionTotalNew: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  correctionDiffLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  correctionDiffValue: {
    fontSize: 14,
    fontWeight: '600' as const,
  },
  correctionNoteField: {
    marginTop: 16,
    marginBottom: 16,
  },
  correctionNoteLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  correctionNoteInput: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    minHeight: 50,
    textAlignVertical: 'top' as const,
  },
  correctionSaveBtn: {
    flexDirection: 'row',
    backgroundColor: Colors.warning,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  correctionSaveBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  adminModal: {
    backgroundColor: Colors.surface,
    margin: 24,
    borderRadius: 20,
    padding: 24,
    alignSelf: 'center',
    width: '90%',
    maxWidth: 400,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  adminModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  adminModalTitle: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  adminModalSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 20,
    lineHeight: 20,
  },
  adminModalInput: {
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: Colors.text,
    marginBottom: 24,
  },
  adminModalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  adminModalCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
  },
  adminModalCancelText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  adminModalConfirmBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  adminModalConfirmText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.white,
  },
});
