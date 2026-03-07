import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
  Modal,

} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import {
  Camera, Building2, FileText, Mail, Save, LogOut, User, Shield,
  Printer, Bluetooth, Wifi, RefreshCw, CheckCircle2,
  Plus, Trash2, Star, ChevronRight, ExternalLink, Info,
  X, CircleDot, Database, AlertTriangle, Lock
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useApp } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { PrinterInfo, PrinterConnectionType, PrinterPaperWidth } from '@/types';
import {
  detectPrinters,
  getConnectionLabel,
  createManualPrinter,
  openBluetoothSettings,
  COMMON_BLUETOOTH_PRINTERS,
} from '@/utils/printerDetect';

function PrinterConnectionIcon({ type, size, color }: { type: string; size: number; color: string }) {
  switch (type) {
    case 'bluetooth': return <Bluetooth size={size} color={color} />;
    case 'wifi': return <Wifi size={size} color={color} />;
    case 'airprint': return <Wifi size={size} color={color} />;
    default: return <Printer size={size} color={color} />;
  }
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const {
    businessInfo, updateBusinessInfo,
    printerConfig, addSavedPrinter, removeSavedPrinter,
    setDefaultPrinter, updatePrinterConfig, bulkDeleteOrders
  } = useApp();
  const { user, logout } = useAuth();

  const [name, setName] = useState<string>(businessInfo.name);
  const [tin, setTin] = useState<string>(businessInfo.tin);
  const [address, setAddress] = useState<string>(businessInfo.address);
  const [phone, setPhone] = useState<string>(businessInfo.phone);
  const [invoicePrefix, setInvoicePrefix] = useState<string>(businessInfo.invoicePrefix);
  const [invoiceStart, setInvoiceStart] = useState<string>(businessInfo.invoiceRangeStart.toString());
  const [invoiceEnd, setInvoiceEnd] = useState<string>(businessInfo.invoiceRangeEnd.toString());
  const [email, setEmail] = useState<string>(businessInfo.email);
  const [actionPasswords, setActionPasswords] = useState<string[]>(businessInfo.adminActionPasswords || []);
  const [newActionPassword, setNewActionPassword] = useState<string>('');

  const [showAdminPrompt, setShowAdminPrompt] = useState<boolean>(false);
  const [adminPassword, setAdminPassword] = useState<string>('');
  const [pendingDeleteAction, setPendingDeleteAction] = useState<number | null>(null); // holds days parameter

  const [detectedPrinters, setDetectedPrinters] = useState<PrinterInfo[]>([]);
  const [isDetecting, setIsDetecting] = useState<boolean>(false);

  const [showAddPrinter, setShowAddPrinter] = useState<boolean>(false);
  const [showPresetPicker, setShowPresetPicker] = useState<boolean>(false);
  const [addPrinterName, setAddPrinterName] = useState<string>('');
  const [addPrinterType, setAddPrinterType] = useState<PrinterConnectionType>('bluetooth');
  const [addPrinterMac, setAddPrinterMac] = useState<string>('');
  const [addPrinterIp, setAddPrinterIp] = useState<string>('');
  const [addPrinterPort, setAddPrinterPort] = useState<string>('9100');
  const [addPrinterPaper, setAddPrinterPaper] = useState<PrinterPaperWidth>('80mm');

  useEffect(() => {
    handleDetectPrinters();
  }, []);

  const handleDetectPrinters = useCallback(async () => {
    setIsDetecting(true);
    try {
      console.log('[Settings] Detecting printers...');
      const found = await detectPrinters();
      setDetectedPrinters(found);
      console.log('[Settings] Found printers:', found.length);
    } catch (e) {
      console.log('[Settings] Printer detection error:', e);
    } finally {
      setIsDetecting(false);
    }
  }, []);

  const handlePickLogo = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        updateBusinessInfo({ logoUri: result.assets[0].uri });
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (e) {
      console.log('Image picker error:', e);
      Alert.alert('Error', 'Could not pick image');
    }
  }, [updateBusinessInfo]);

  const handleRemoveLogo = useCallback(() => {
    updateBusinessInfo({ logoUri: null });
  }, [updateBusinessInfo]);

  const handleSave = useCallback(() => {
    const startNum = parseInt(invoiceStart, 10);
    const endNum = parseInt(invoiceEnd, 10);

    if (isNaN(startNum) || isNaN(endNum) || startNum >= endNum) {
      Alert.alert('Error', 'Invoice range is invalid. Start must be less than End.');
      return;
    }

    updateBusinessInfo({
      name: name.trim() || 'ZeePOs Cafe',
      tin: tin.trim(),
      address: address.trim(),
      phone: phone.trim(),
      invoicePrefix: invoicePrefix.trim() || 'ZP',
      invoiceRangeStart: startNum,
      invoiceRangeEnd: endNum,
      email: email.trim(),
      adminActionPasswords: actionPasswords,
    });

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Saved', 'Settings updated successfully');
  }, [name, tin, address, phone, invoicePrefix, invoiceStart, invoiceEnd, email, actionPasswords, updateBusinessInfo]);

  const handleOpenAddPrinter = useCallback(() => {
    setAddPrinterName('');
    setAddPrinterType('bluetooth');
    setAddPrinterMac('');
    setAddPrinterIp('');
    setAddPrinterPort('9100');
    setAddPrinterPaper('80mm');
    setShowAddPrinter(true);
  }, []);

  const handleSelectPreset = useCallback((preset: typeof COMMON_BLUETOOTH_PRINTERS[0]) => {
    setAddPrinterName(preset.name);
    setAddPrinterPaper(preset.paperWidths[0]);
    setAddPrinterType('bluetooth');
    setShowPresetPicker(false);
  }, []);

  const handleSavePrinter = useCallback(() => {
    if (!addPrinterName.trim()) {
      Alert.alert('Error', 'Please enter a printer name');
      return;
    }

    if (addPrinterType === 'bluetooth' && !addPrinterMac.trim()) {
      Alert.alert('Error', 'Please enter the Bluetooth MAC address.\n\nYou can find this in your device Bluetooth settings after pairing the printer.');
      return;
    }

    if (addPrinterType === 'wifi' && !addPrinterIp.trim()) {
      Alert.alert('Error', 'Please enter the printer IP address');
      return;
    }

    const printer = createManualPrinter({
      name: addPrinterName.trim(),
      connectionType: addPrinterType,
      address: addPrinterType === 'wifi' ? addPrinterIp.trim() : undefined,
      macAddress: addPrinterType === 'bluetooth' ? addPrinterMac.trim().toUpperCase() : undefined,
      port: addPrinterType === 'wifi' ? parseInt(addPrinterPort, 10) || 9100 : undefined,
      paperWidth: addPrinterPaper,
    });

    addSavedPrinter(printer);
    setShowAddPrinter(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Printer Added', `${printer.name} has been saved. Make sure it's paired in your device Bluetooth settings.`);
  }, [addPrinterName, addPrinterType, addPrinterMac, addPrinterIp, addPrinterPort, addPrinterPaper, addSavedPrinter]);

  const handleRemovePrinter = useCallback((printer: PrinterInfo) => {
    Alert.alert(
      'Remove Printer',
      `Remove "${printer.name}" from saved printers?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            removeSavedPrinter(printer.id);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        },
      ]
    );
  }, [removeSavedPrinter]);

  const handleAddActionPassword = useCallback(() => {
    if (!newActionPassword.trim()) return;
    if (actionPasswords.includes(newActionPassword.trim())) {
      Alert.alert('Duplicate', 'This password already exists.');
      return;
    }
    setActionPasswords(prev => [...prev, newActionPassword.trim()]);
    setNewActionPassword('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [newActionPassword, actionPasswords]);

  const handleRemoveActionPassword = useCallback((pw: string) => {
    setActionPasswords(prev => prev.filter(p => p !== pw));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handleSetDefault = useCallback((printerId: string) => {
    setDefaultPrinter(printerId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [setDefaultPrinter]);

  const handleOpenBluetooth = useCallback(() => {
    if (Platform.OS === 'web') {
      Alert.alert('Bluetooth', 'Open your device Bluetooth settings to pair your printer.');
      return;
    }
    openBluetoothSettings();
  }, []);

  const requestBulkDelete = useCallback((days: number) => {
    setPendingDeleteAction(days);
    setAdminPassword('');
    setShowAdminPrompt(true);
  }, []);

  const verifyAdminPassword = useCallback(() => {
    const validPasswords = businessInfo.adminActionPasswords || [];
    const trimmedInput = adminPassword.trim();
    const isValid = validPasswords.includes(trimmedInput) || (validPasswords.length === 0 && trimmedInput === 'admin123');

    if (isValid) {
      setShowAdminPrompt(false);
      if (pendingDeleteAction !== null) {

        const periodLabels: Record<number, string> = {
          1: '1 Day',
          7: '1 Week',
          30: '1 Month'
        };
        const periodStr = periodLabels[pendingDeleteAction] || `${pendingDeleteAction} days`;

        Alert.alert(
          'Confirm Bulk Delete',
          `Are you absolutely sure you want to delete all transactions older than ${periodStr}?\n\n(The logic will strictly preserve all sales from the most recent 7 days).`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Purge Sales',
              style: 'destructive',
              onPress: () => {
                bulkDeleteOrders(pendingDeleteAction, `Admin requested delete past ${periodStr}`);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert('Success', 'Old sales have been cleaned up.');
              }
            }
          ]
        );
      }
      setPendingDeleteAction(null);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Access Denied', 'Incorrect admin password.');
    }
  }, [adminPassword, businessInfo.adminActionPasswords, pendingDeleteAction]);

  const allPrinters = [...detectedPrinters, ...printerConfig.savedPrinters];

  const connectionTypes: { type: PrinterConnectionType; label: string }[] = [
    { type: 'bluetooth', label: 'Bluetooth' },
    { type: 'wifi', label: 'Wi-Fi/Network' },
  ];

  const paperWidths: PrinterPaperWidth[] = ['58mm', '80mm'];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Text style={styles.screenTitle}>Settings</Text>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
      >
        <View style={styles.logoSection}>
          <TouchableOpacity style={styles.logoContainer} onPress={handlePickLogo} activeOpacity={0.7}>
            {businessInfo.logoUri ? (
              <Image source={{ uri: businessInfo.logoUri }} style={styles.logoImage} contentFit="cover" />
            ) : (
              <View style={styles.logoPlaceholder}>
                <Text style={styles.logoInitial}>{businessInfo.name.charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.cameraIcon}>
              <Camera size={14} color={Colors.white} />
            </View>
          </TouchableOpacity>
          <Text style={styles.logoHint}>Tap to upload/change logo</Text>
          <Text style={styles.logoSubHint}>This logo appears on your receipts</Text>
          {businessInfo.logoUri && (
            <TouchableOpacity onPress={handleRemoveLogo}>
              <Text style={styles.removeLogo}>Remove logo</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIconWrap}>
              <Building2 size={16} color={Colors.primary} />
            </View>
            <Text style={styles.sectionTitle}>Business Information</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Business Name</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Your cafe name" placeholderTextColor={Colors.textLight} />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>TIN (Tax Identification Number)</Text>
            <TextInput style={styles.input} value={tin} onChangeText={setTin} placeholder="000-000-000-000" placeholderTextColor={Colors.textLight} keyboardType="default" />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Address</Text>
            <TextInput style={[styles.input, styles.textArea]} value={address} onChangeText={setAddress} placeholder="Business address" placeholderTextColor={Colors.textLight} multiline numberOfLines={2} />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Phone Number</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="Contact number" placeholderTextColor={Colors.textLight} keyboardType="phone-pad" />
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: Colors.accent + '15' }]}>
              <FileText size={16} color={Colors.accent} />
            </View>
            <Text style={styles.sectionTitle}>Invoice Configuration</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Invoice Prefix</Text>
            <TextInput style={styles.input} value={invoicePrefix} onChangeText={setInvoicePrefix} placeholder="ZP" placeholderTextColor={Colors.textLight} />
          </View>

          <View style={styles.row}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Range Start</Text>
              <TextInput style={styles.input} value={invoiceStart} onChangeText={setInvoiceStart} placeholder="1" placeholderTextColor={Colors.textLight} keyboardType="number-pad" />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Range End</Text>
              <TextInput style={styles.input} value={invoiceEnd} onChangeText={setInvoiceEnd} placeholder="999999" placeholderTextColor={Colors.textLight} keyboardType="number-pad" />
            </View>
          </View>

          <View style={styles.invoiceInfo}>
            <Text style={styles.invoiceInfoText}>
              Current: {businessInfo.invoicePrefix}-{String(businessInfo.currentInvoice).padStart(6, '0')}
            </Text>
          </View>
        </View>

        {/* PRINTER SETUP SECTION */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: '#0D47A1' + '15' }]}>
              <Printer size={16} color="#0D47A1" />
            </View>
            <View style={styles.sectionHeaderTextWrap}>
              <Text style={styles.sectionTitle}>Printer Setup</Text>
              <Text style={styles.sectionSubtitle}>Configure & manage your receipt printers</Text>
            </View>
          </View>

          {/* Quick Actions Row */}
          <View style={styles.printerActionsRow}>
            <TouchableOpacity
              style={styles.printerActionBtn}
              onPress={handleDetectPrinters}
              disabled={isDetecting}
              activeOpacity={0.8}
            >
              {isDetecting ? (
                <ActivityIndicator size="small" color="#0D47A1" />
              ) : (
                <RefreshCw size={16} color="#0D47A1" />
              )}
              <Text style={styles.printerActionText}>
                {isDetecting ? 'Scanning...' : 'Auto Detect'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.printerActionBtn, styles.printerActionBtnAccent]}
              onPress={handleOpenAddPrinter}
              activeOpacity={0.8}
            >
              <Plus size={16} color={Colors.white} />
              <Text style={[styles.printerActionText, { color: Colors.white }]}>Add Manually</Text>
            </TouchableOpacity>
          </View>

          {/* Bluetooth Quick Setup */}
          {Platform.OS !== 'web' && (
            <TouchableOpacity
              style={styles.bluetoothQuickSetup}
              onPress={handleOpenBluetooth}
              activeOpacity={0.8}
            >
              <View style={styles.bluetoothQuickIcon}>
                <Bluetooth size={18} color="#1565C0" />
              </View>
              <View style={styles.bluetoothQuickContent}>
                <Text style={styles.bluetoothQuickTitle}>Open Bluetooth Settings</Text>
                <Text style={styles.bluetoothQuickDesc}>Pair your thermal printer first, then add it here</Text>
              </View>
              <ExternalLink size={16} color="#1565C0" />
            </TouchableOpacity>
          )}

          {/* Paper Width Setting */}
          <View style={styles.paperWidthRow}>
            <Text style={styles.paperWidthLabel}>Default Paper Width</Text>
            <View style={styles.paperWidthOptions}>
              {paperWidths.map((pw) => (
                <TouchableOpacity
                  key={pw}
                  style={[
                    styles.paperWidthOption,
                    printerConfig.paperWidth === pw && styles.paperWidthOptionActive,
                  ]}
                  onPress={() => updatePrinterConfig({ paperWidth: pw })}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    styles.paperWidthOptionText,
                    printerConfig.paperWidth === pw && styles.paperWidthOptionTextActive,
                  ]}>{pw}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Saved Printers */}
          {printerConfig.savedPrinters.length > 0 && (
            <View style={styles.savedPrintersSection}>
              <Text style={styles.printerSubSectionTitle}>Saved Printers</Text>
              <View style={styles.printerList}>
                {printerConfig.savedPrinters.map((printer) => {
                  const isDefault = printerConfig.defaultPrinterId === printer.id;
                  return (
                    <View key={printer.id} style={[styles.printerCard, isDefault && styles.printerCardDefault]}>
                      <View style={[styles.printerIconWrap, isDefault ? styles.printerIconDefault : styles.printerIconSaved]}>
                        <PrinterConnectionIcon type={printer.connectionType} size={18} color={isDefault ? Colors.white : '#0D47A1'} />
                      </View>
                      <View style={styles.printerInfo}>
                        <View style={styles.printerNameRow}>
                          <Text style={styles.printerName}>{printer.name}</Text>
                          {isDefault && (
                            <View style={styles.defaultBadge}>
                              <Star size={10} color={Colors.white} />
                              <Text style={styles.defaultBadgeText}>Default</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.printerType}>{getConnectionLabel(printer.connectionType)}</Text>
                        {printer.macAddress && (
                          <Text style={styles.printerAddress}>MAC: {printer.macAddress}</Text>
                        )}
                        {printer.address && (
                          <Text style={styles.printerAddress}>IP: {printer.address}{printer.port ? `:${printer.port}` : ''}</Text>
                        )}
                        <Text style={styles.printerPaper}>Paper: {printer.paperWidth}</Text>
                      </View>
                      <View style={styles.printerActions}>
                        {!isDefault && (
                          <TouchableOpacity
                            style={styles.printerSmallBtn}
                            onPress={() => handleSetDefault(printer.id)}
                            activeOpacity={0.7}
                          >
                            <Star size={14} color="#0D47A1" />
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={[styles.printerSmallBtn, styles.printerSmallBtnDanger]}
                          onPress={() => handleRemovePrinter(printer)}
                          activeOpacity={0.7}
                        >
                          <Trash2 size={14} color={Colors.error} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Detected System Printers */}
          {detectedPrinters.length > 0 && (
            <View style={styles.detectedPrintersSection}>
              <Text style={styles.printerSubSectionTitle}>System Printers</Text>
              <View style={styles.printerList}>
                {detectedPrinters.map((printer) => (
                  <View key={printer.id} style={[styles.printerCard, styles.printerCardSystem]}>
                    <View style={[styles.printerIconWrap, styles.printerIconConnected]}>
                      <PrinterConnectionIcon type={printer.connectionType} size={18} color={Colors.white} />
                    </View>
                    <View style={styles.printerInfo}>
                      <Text style={styles.printerName}>{printer.name}</Text>
                      <Text style={styles.printerType}>{getConnectionLabel(printer.connectionType)}</Text>
                      {printer.address && (
                        <Text style={styles.printerAddress}>{printer.address}</Text>
                      )}
                    </View>
                    <View style={styles.statusConnected}>
                      <CheckCircle2 size={14} color={Colors.success} />
                      <Text style={styles.statusConnectedText}>Ready</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {allPrinters.length === 0 && (
            <View style={styles.noPrinters}>
              <Printer size={28} color={Colors.textLight} />
              <Text style={styles.noPrintersText}>No printers configured</Text>
              <Text style={styles.noPrintersSubtext}>{'Tap "Add Manually" to configure your Bluetooth printer, or "Auto Detect" to find system printers'}</Text>
            </View>
          )}

          {/* Bluetooth Setup Guide */}
          <View style={styles.setupGuide}>
            <View style={styles.setupGuideHeader}>
              <Info size={14} color="#0D47A1" />
              <Text style={styles.setupGuideTitle}>Bluetooth Printer Setup Guide</Text>
            </View>
            <View style={styles.setupGuideSteps}>
              <Text style={styles.setupGuideStep}>1. Turn on your Bluetooth thermal printer</Text>
              <Text style={styles.setupGuideStep}>{'2. Open your device\u2019s Bluetooth settings'}</Text>
              <Text style={styles.setupGuideStep}>3. Pair the printer (PIN is usually 0000 or 1234)</Text>
              <Text style={styles.setupGuideStep}>4. Note the MAC address from Bluetooth settings</Text>
              <Text style={styles.setupGuideStep}>{'5. Come back here and tap "Add Manually"'}</Text>
              <Text style={styles.setupGuideStep}>6. Enter the printer name and MAC address</Text>
              <Text style={styles.setupGuideStep}>7. Select the correct paper width (58mm or 80mm)</Text>
            </View>
            <View style={styles.setupGuideNote}>
              <Text style={styles.setupGuideNoteText}>
                {'Receipts print via the system print dialog. For direct Bluetooth printing, ensure your printer is paired and appears in your device\u2019s Bluetooth settings as "Connected".'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: Colors.warning + '15' }]}>
              <Mail size={16} color={Colors.warning} />
            </View>
            <Text style={styles.sectionTitle}>Email for Records</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Email Address</Text>
            <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={Colors.textLight} keyboardType="email-address" autoCapitalize="none" />
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: Colors.error + '15' }]}>
              <Shield size={16} color={Colors.error} />
            </View>
            <Text style={styles.sectionTitle}>Security Configuration</Text>
          </View>

          <Text style={styles.fieldHint}>Add Action Passwords that staff can use to approve voids, deletes, and corrections.</Text>

          <View style={styles.passwordList}>
            {actionPasswords.map((pw, index) => (
              <View key={index} style={styles.passwordListItem}>
                <Text style={styles.passwordText}>{'\u2022'.repeat(pw.length)}</Text>
                <TouchableOpacity onPress={() => handleRemoveActionPassword(pw)}>
                  <Trash2 size={16} color={Colors.error} />
                </TouchableOpacity>
              </View>
            ))}
            {actionPasswords.length === 0 && (
              <Text style={styles.emptyText}>No Action Passwords configured.</Text>
            )}
          </View>

          <View style={styles.addPasswordRow}>
            <TextInput
              style={[styles.input, styles.addPasswordInput]}
              value={newActionPassword}
              onChangeText={setNewActionPassword}
              placeholder="New admin password"
              placeholderTextColor={Colors.textLight}
              secureTextEntry
              onSubmitEditing={handleAddActionPassword}
            />
            <TouchableOpacity
              style={styles.addPasswordBtn}
              onPress={handleAddActionPassword}
              disabled={!newActionPassword.trim()}
            >
              <Text style={styles.addPasswordBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: Colors.error + '15' }]}>
              <Database size={16} color={Colors.error} />
            </View>
            <Text style={styles.sectionTitle}>Data Management</Text>
          </View>

          <View style={styles.warningCard}>
            <AlertTriangle size={20} color={Colors.error} style={{ marginRight: 8 }} />
            <Text style={styles.warningText}>
              Purging sales will permanently delete transaction data from the device and signal AWS to drop those records. The application will ALWAYS protect the most recent 7 days of sales.
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.menuActionBtn, { borderColor: Colors.border, borderWidth: 1, marginTop: 12 }]}
            onPress={() => requestBulkDelete(30)}
            activeOpacity={0.7}
          >
            <Trash2 size={16} color={Colors.error} />
            <Text style={[styles.menuActionText, { color: Colors.error }]}>Delete Older Than 1 Month</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuActionBtn, { borderColor: Colors.border, borderWidth: 1, marginTop: 12 }]}
            onPress={() => requestBulkDelete(7)}
            activeOpacity={0.7}
          >
            <Trash2 size={16} color={Colors.error} />
            <Text style={[styles.menuActionText, { color: Colors.error }]}>Delete Older Than 1 Week</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuActionBtn, { borderColor: Colors.border, borderWidth: 1, marginTop: 12 }]}
            onPress={() => requestBulkDelete(1)}
            activeOpacity={0.7}
          >
            <Trash2 size={16} color={Colors.error} />
            <Text style={[styles.menuActionText, { color: Colors.error }]}>Delete Older Than 1 Day (Keeps Last 7 Days)</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={handleSave} activeOpacity={0.85} testID="save-settings">
          <Save size={18} color={Colors.white} />
          <Text style={styles.saveButtonText}>Save Settings</Text>
        </TouchableOpacity>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: Colors.secondary + '15' }]}>
              <User size={16} color={Colors.secondary} />
            </View>
            <Text style={styles.sectionTitle}>Account</Text>
          </View>

          <View style={styles.accountCard}>
            <View style={styles.accountRow}>
              <Mail size={16} color={Colors.textSecondary} />
              <Text style={styles.accountEmail}>{user?.email ?? 'Not logged in'}</Text>
            </View>
            <View style={styles.accountRow}>
              <Shield size={16} color={user?.isSubscribed ? Colors.success : Colors.textLight} />
              <Text style={[styles.accountStatus, user?.isSubscribed && styles.accountStatusActive]}>
                {user?.isSubscribed ? 'Subscribed' : 'Not Subscribed'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => {
              Alert.alert('Logout', 'Are you sure you want to log out?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Logout', style: 'destructive', onPress: logout },
              ]);
            }}
            activeOpacity={0.8}
            testID="logout-button"
          >
            <LogOut size={18} color={Colors.error} />
            <Text style={styles.logoutButtonText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Add Printer Modal */}
      <Modal
        visible={showAddPrinter}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowAddPrinter(false)}
      >
        <View style={[styles.modalContainer, { paddingTop: Platform.OS === 'ios' ? 20 : insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowAddPrinter(false)} activeOpacity={0.7}>
              <X size={24} color={Colors.text} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Add Printer</Text>
            <TouchableOpacity onPress={handleSavePrinter} activeOpacity={0.7}>
              <Text style={styles.modalSaveBtn}>Save</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} contentContainerStyle={styles.modalBodyContent} showsVerticalScrollIndicator={false}>
            {/* Preset Picker */}
            <TouchableOpacity
              style={styles.presetButton}
              onPress={() => setShowPresetPicker(!showPresetPicker)}
              activeOpacity={0.8}
            >
              <Printer size={16} color="#0D47A1" />
              <Text style={styles.presetButtonText}>Choose from common printers</Text>
              <ChevronRight size={16} color="#0D47A1" />
            </TouchableOpacity>

            {showPresetPicker && (
              <View style={styles.presetList}>
                {COMMON_BLUETOOTH_PRINTERS.map((preset, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.presetItem}
                    onPress={() => handleSelectPreset(preset)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.presetItemContent}>
                      <Text style={styles.presetItemName}>{preset.name}</Text>
                      <Text style={styles.presetItemBrand}>{preset.brand} · {preset.paperWidths.join(', ')}</Text>
                    </View>
                    <ChevronRight size={14} color={Colors.textLight} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Printer Name */}
            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Printer Name</Text>
              <TextInput
                style={styles.modalInput}
                value={addPrinterName}
                onChangeText={setAddPrinterName}
                placeholder="e.g. Kitchen Printer"
                placeholderTextColor={Colors.textLight}
              />
            </View>

            {/* Connection Type */}
            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Connection Type</Text>
              <View style={styles.connectionTypePicker}>
                {connectionTypes.map((ct) => (
                  <TouchableOpacity
                    key={ct.type}
                    style={[
                      styles.connectionTypeOption,
                      addPrinterType === ct.type && styles.connectionTypeOptionActive,
                    ]}
                    onPress={() => setAddPrinterType(ct.type)}
                    activeOpacity={0.7}
                  >
                    <PrinterConnectionIcon
                      type={ct.type}
                      size={16}
                      color={addPrinterType === ct.type ? Colors.white : '#0D47A1'}
                    />
                    <Text style={[
                      styles.connectionTypeText,
                      addPrinterType === ct.type && styles.connectionTypeTextActive,
                    ]}>{ct.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Bluetooth-specific fields */}
            {addPrinterType === 'bluetooth' && (
              <>
                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>Bluetooth MAC Address</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={addPrinterMac}
                    onChangeText={setAddPrinterMac}
                    placeholder="e.g. 00:11:22:33:44:55"
                    placeholderTextColor={Colors.textLight}
                    autoCapitalize="characters"
                  />
                  <Text style={styles.fieldHint}>
                    {'Find this in your device\u2019s Bluetooth settings after pairing the printer. Go to paired devices and look for the MAC address.'}
                  </Text>
                </View>

                <View style={styles.bluetoothTipCard}>
                  <View style={styles.bluetoothTipHeader}>
                    <Bluetooth size={14} color="#1565C0" />
                    <Text style={styles.bluetoothTipTitle}>How to find MAC address</Text>
                  </View>
                  <Text style={styles.bluetoothTipText}>
                    <Text style={styles.bluetoothTipBold}>Android: </Text>
                    Settings → Connected devices → Previously connected → Tap printer → Device details
                  </Text>
                  <Text style={styles.bluetoothTipText}>
                    <Text style={styles.bluetoothTipBold}>iOS: </Text>
                    Some printers print a self-test page with the MAC address when powered on. Check printer documentation.
                  </Text>
                  <Text style={styles.bluetoothTipText}>
                    <Text style={styles.bluetoothTipBold}>Common PINs: </Text>
                    0000, 1234, or 1111
                  </Text>
                </View>

                {Platform.OS !== 'web' && (
                  <TouchableOpacity
                    style={styles.openBluetoothBtn}
                    onPress={handleOpenBluetooth}
                    activeOpacity={0.8}
                  >
                    <ExternalLink size={16} color="#1565C0" />
                    <Text style={styles.openBluetoothText}>Open Bluetooth Settings to Pair</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {/* Wi-Fi specific fields */}
            {addPrinterType === 'wifi' && (
              <>
                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>IP Address</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={addPrinterIp}
                    onChangeText={setAddPrinterIp}
                    placeholder="e.g. 192.168.1.100"
                    placeholderTextColor={Colors.textLight}
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>Port</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={addPrinterPort}
                    onChangeText={setAddPrinterPort}
                    placeholder="9100"
                    placeholderTextColor={Colors.textLight}
                    keyboardType="number-pad"
                  />
                  <Text style={styles.fieldHint}>Default port is 9100 for most network printers</Text>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Admin Action Authorizer Modal */}
      <Modal
        visible={showAdminPrompt}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAdminPrompt(false)}
      >
        <View style={styles.adminModalOverlay}>
          <View style={styles.adminModalContainer}>
            <View style={styles.adminModalHeader}>
              <Lock size={20} color={Colors.error} />
              <Text style={styles.adminModalTitle}>Admin Access Required</Text>
            </View>

            <Text style={styles.adminModalDesc}>
              Please enter an admin password to authorize the data purge.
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
                style={[styles.adminModalBtn, styles.adminModalBtnCancel]}
                onPress={() => setShowAdminPrompt(false)}
              >
                <Text style={styles.adminModalBtnTextCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.adminModalBtn, styles.adminModalBtnConfirm]}
                onPress={verifyAdminPassword}
              >
                <Text style={styles.adminModalBtnTextConfirm}>Verify & Purge</Text>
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
  screenTitle: {
    fontSize: 28,
    fontWeight: '800' as const,
    color: Colors.primary,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  content: {
    paddingHorizontal: 20,
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoContainer: {
    position: 'relative' as const,
  },
  logoImage: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.surfaceAlt,
  },
  logoPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.primary,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  logoInitial: {
    fontSize: 34,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  cameraIcon: {
    position: 'absolute' as const,
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.accent,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    borderWidth: 2,
    borderColor: Colors.surface,
  },
  logoHint: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 8,
    fontWeight: '500' as const,
  },
  logoSubHint: {
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 2,
  },
  removeLogo: {
    fontSize: 13,
    color: Colors.error,
    marginTop: 4,
    fontWeight: '500' as const,
  },
  section: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  sectionHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    marginBottom: 16,
  },
  sectionHeaderTextWrap: {
    flex: 1,
  },
  sectionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.primary + '12',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 1,
  },
  field: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  textArea: {
    minHeight: 60,
    textAlignVertical: 'top' as const,
  },
  row: {
    flexDirection: 'row' as const,
    gap: 12,
  },
  invoiceInfo: {
    backgroundColor: Colors.primary + '08',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center' as const,
    borderWidth: 1,
    borderColor: Colors.primary + '15',
  },
  invoiceInfoText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  printerActionsRow: {
    flexDirection: 'row' as const,
    gap: 10,
    marginBottom: 14,
  },
  printerActionBtn: {
    flex: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    backgroundColor: '#0D47A1' + '10',
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#0D47A1' + '20',
  },
  printerActionBtnAccent: {
    backgroundColor: '#0D47A1',
    borderColor: '#0D47A1',
  },
  printerActionText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: '#0D47A1',
  },
  bluetoothQuickSetup: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 14,
    gap: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#BBDEFB',
  },
  bluetoothQuickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#BBDEFB',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  bluetoothQuickContent: {
    flex: 1,
  },
  bluetoothQuickTitle: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: '#0D47A1',
  },
  bluetoothQuickDesc: {
    fontSize: 11,
    color: '#1565C0',
    marginTop: 2,
  },
  paperWidthRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  paperWidthLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  paperWidthOptions: {
    flexDirection: 'row' as const,
    gap: 8,
  },
  paperWidthOption: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  paperWidthOptionActive: {
    backgroundColor: '#0D47A1',
    borderColor: '#0D47A1',
  },
  paperWidthOptionText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  paperWidthOptionTextActive: {
    color: Colors.white,
  },
  savedPrintersSection: {
    marginBottom: 14,
  },
  detectedPrintersSection: {
    marginBottom: 14,
  },
  printerSubSectionTitle: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.textSecondary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  printerList: {
    gap: 8,
  },
  printerCard: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    padding: 12,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  printerCardDefault: {
    backgroundColor: '#E3F2FD',
    borderColor: '#90CAF9',
  },
  printerCardSystem: {
    backgroundColor: Colors.successLight,
    borderColor: Colors.success + '30',
  },
  printerIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  printerIconDefault: {
    backgroundColor: '#0D47A1',
  },
  printerIconSaved: {
    backgroundColor: '#BBDEFB',
  },
  printerIconConnected: {
    backgroundColor: Colors.success,
  },
  printerInfo: {
    flex: 1,
  },
  printerNameRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  printerName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  defaultBadge: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 3,
    backgroundColor: '#0D47A1',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  defaultBadgeText: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  printerType: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500' as const,
    marginTop: 1,
  },
  printerAddress: {
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 1,
  },
  printerPaper: {
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 1,
  },
  printerActions: {
    flexDirection: 'row' as const,
    gap: 6,
  },
  printerSmallBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  printerSmallBtnDanger: {
    borderColor: Colors.error + '30',
    backgroundColor: Colors.errorLight,
  },
  statusConnected: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
  },
  statusConnectedText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.success,
  },
  noPrinters: {
    alignItems: 'center' as const,
    paddingVertical: 24,
    gap: 6,
  },
  noPrintersText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  noPrintersSubtext: {
    fontSize: 12,
    color: Colors.textLight,
    textAlign: 'center' as const,
    paddingHorizontal: 20,
    lineHeight: 18,
  },
  setupGuide: {
    backgroundColor: '#E8F4FD',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#B3D9F2',
  },
  setupGuideHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    marginBottom: 10,
  },
  setupGuideTitle: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: '#0D47A1',
  },
  setupGuideSteps: {
    gap: 4,
    marginBottom: 10,
  },
  setupGuideStep: {
    fontSize: 12,
    color: '#1565C0',
    lineHeight: 18,
  },
  setupGuideNote: {
    backgroundColor: '#BBDEFB' + '50',
    borderRadius: 8,
    padding: 10,
  },
  setupGuideNoteText: {
    fontSize: 11,
    color: '#1565C0',
    lineHeight: 16,
  },
  awsNote: {
    backgroundColor: '#1565C0' + '08',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1565C0' + '15',
  },
  awsNoteText: {
    fontSize: 12,
    color: '#1565C0',
    lineHeight: 18,
  },
  saveButton: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 8,
    marginBottom: 20,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  accountCard: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    padding: 14,
    gap: 10,
    marginBottom: 14,
  },
  accountRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
  },
  accountEmail: {
    fontSize: 15,
    color: Colors.text,
    fontWeight: '500' as const,
  },
  accountStatus: {
    fontSize: 14,
    color: Colors.textLight,
    fontWeight: '500' as const,
  },
  accountStatusActive: {
    color: Colors.success,
  },
  logoutButton: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    backgroundColor: Colors.errorLight,
    borderRadius: 12,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.error + '20',
  },
  logoutButtonText: {
    color: Colors.error,
    fontSize: 15,
    fontWeight: '600' as const,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    backgroundColor: Colors.surface,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  modalSaveBtn: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: '#0D47A1',
  },
  modalBody: {
    flex: 1,
  },
  modalBodyContent: {
    padding: 20,
    paddingBottom: 40,
  },
  presetButton: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BBDEFB',
  },
  presetButtonText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600' as const,
    color: '#0D47A1',
  },
  presetList: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: 16,
    overflow: 'hidden' as const,
  },
  presetItem: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  presetItemContent: {
    flex: 1,
  },
  presetItemName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  presetItemBrand: {
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  modalField: {
    marginBottom: 18,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.textSecondary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  modalInput: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  fieldHint: {
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 6,
    lineHeight: 16,
  },
  connectionTypePicker: {
    flexDirection: 'row' as const,
    gap: 8,
  },
  passwordList: {
    marginTop: 12,
    gap: 8,
  },
  passwordListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  passwordText: {
    fontSize: 16,
    color: Colors.text,
    letterSpacing: 2,
  },
  emptyText: {
    fontSize: 14,
    color: Colors.textLight,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  addPasswordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
  },
  addPasswordInput: {
    flex: 1,
    marginBottom: 0,
  },
  addPasswordBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPasswordBtnText: {
    color: Colors.white,
    fontWeight: '600',
  },
  connectionTypeOption: {
    flex: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#E3F2FD',
    borderWidth: 1,
    borderColor: '#BBDEFB',
  },
  connectionTypeOptionActive: {
    backgroundColor: '#0D47A1',
    borderColor: '#0D47A1',
  },
  connectionTypeText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: '#0D47A1',
  },
  connectionTypeTextActive: {
    color: Colors.white,
  },
  bluetoothTipCard: {
    backgroundColor: '#FFF8E1',
    borderRadius: 12,
    padding: 14,
    gap: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  bluetoothTipHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  bluetoothTipTitle: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: '#F57F17',
  },
  bluetoothTipText: {
    fontSize: 12,
    color: '#795548',
    lineHeight: 18,
  },
  bluetoothTipBold: {
    fontWeight: '700' as const,
    color: '#4E342E',
  },
  openBluetoothBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BBDEFB',
  },
  openBluetoothText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: '#1565C0',
  },
  usbInfoCard: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: 10,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  usbInfoText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  paperWidthPicker: {
    gap: 8,
  },
  paperWidthPickerOption: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  paperWidthPickerOptionActive: {
    borderColor: '#0D47A1',
    backgroundColor: '#E3F2FD',
  },
  paperWidthPickerText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  paperWidthPickerTextActive: {
    color: '#0D47A1',
  },
  paperWidthPickerDesc: {
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 2,
  },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.error + '15',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: Colors.error,
    lineHeight: 16,
  },
  menuActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  menuActionText: {
    fontSize: 15,
    fontWeight: '600',
  },
  adminModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  adminModalContainer: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  adminModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  adminModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.text,
  },
  adminModalDesc: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 20,
    lineHeight: 20,
  },
  adminModalInput: {
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    color: Colors.text,
    marginBottom: 24,
  },
  adminModalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  adminModalBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminModalBtnCancel: {
    backgroundColor: Colors.surfaceAlt,
  },
  adminModalBtnConfirm: {
    backgroundColor: Colors.error,
  },
  adminModalBtnTextCancel: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  adminModalBtnTextConfirm: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.white,
  },
});
