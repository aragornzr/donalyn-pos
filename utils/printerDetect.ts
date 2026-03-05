import { Platform, Linking } from 'react-native';
import { PrinterInfo, PrinterConnectionType, PrinterPaperWidth } from '@/types';
import { generateId } from '@/utils/helpers';

export async function detectPrinters(): Promise<PrinterInfo[]> {
  console.log('[PrinterDetect] Starting printer detection on platform:', Platform.OS);
  const printers: PrinterInfo[] = [];

  if (Platform.OS === 'web') {
    console.log('[PrinterDetect] Web platform - system print dialog will be used');
    printers.push({
      id: 'web-system',
      name: 'System Printer (Browser)',
      connectionType: 'wifi',
      isConnected: true,
      lastSeen: new Date().toISOString(),
      paperWidth: '80mm',
      isManual: false,
      isDefault: false,
    });
    return printers;
  }

  if (Platform.OS === 'ios') {
    console.log('[PrinterDetect] iOS - AirPrint printers available via system dialog');
    printers.push({
      id: 'ios-airprint',
      name: 'AirPrint (System)',
      connectionType: 'airprint',
      isConnected: true,
      lastSeen: new Date().toISOString(),
      address: 'Detected via iOS Print Service',
      paperWidth: '80mm',
      isManual: false,
      isDefault: false,
    });
  }

  if (Platform.OS === 'android') {
    console.log('[PrinterDetect] Android - checking available print services');
    printers.push({
      id: 'android-system',
      name: 'Android Print Service',
      connectionType: 'wifi',
      isConnected: true,
      lastSeen: new Date().toISOString(),
      address: 'Detected via Android Print Framework',
      paperWidth: '80mm',
      isManual: false,
      isDefault: false,
    });
  }

  console.log('[PrinterDetect] Found', printers.length, 'system printer entries');
  return printers;
}

export function createManualPrinter(params: {
  name: string;
  connectionType: PrinterConnectionType;
  address?: string;
  macAddress?: string;
  port?: number;
  paperWidth: PrinterPaperWidth;
}): PrinterInfo {
  return {
    id: generateId(),
    name: params.name,
    connectionType: params.connectionType,
    isConnected: false,
    lastSeen: new Date().toISOString(),
    address: params.address,
    macAddress: params.macAddress,
    port: params.port ?? (params.connectionType === 'wifi' ? 9100 : undefined),
    paperWidth: params.paperWidth,
    isManual: true,
    isDefault: false,
  };
}

export function openBluetoothSettings(): void {
  if (Platform.OS === 'android') {
    Linking.openSettings();
  } else if (Platform.OS === 'ios') {
    Linking.openURL('App-Prefs:Bluetooth');
  }
}

export function getConnectionIcon(type: PrinterConnectionType): string {
  switch (type) {
    case 'bluetooth': return 'Bluetooth';
    case 'usb': return 'Wifi';
    case 'wifi': return 'Wifi';
    case 'airprint': return 'Airplay';
    case 'none': return 'PrinterX';
  }
}

export function getConnectionLabel(type: PrinterConnectionType): string {
  switch (type) {
    case 'bluetooth': return 'Bluetooth';
    case 'usb': return 'USB';
    case 'wifi': return 'Wi-Fi / Network';
    case 'airprint': return 'AirPrint';
    case 'none': return 'Not Connected';
  }
}

export const COMMON_BLUETOOTH_PRINTERS = [
  { name: 'Generic Bluetooth Thermal', brand: 'Generic', paperWidths: ['58mm', '80mm'] as PrinterPaperWidth[] },
  { name: 'Epson TM-T20', brand: 'Epson', paperWidths: ['80mm'] as PrinterPaperWidth[] },
  { name: 'Epson TM-T88', brand: 'Epson', paperWidths: ['80mm'] as PrinterPaperWidth[] },
  { name: 'Epson TM-P20', brand: 'Epson', paperWidths: ['58mm'] as PrinterPaperWidth[] },
  { name: 'Star SM-L200', brand: 'Star', paperWidths: ['58mm'] as PrinterPaperWidth[] },
  { name: 'Star TSP143', brand: 'Star', paperWidths: ['80mm'] as PrinterPaperWidth[] },
  { name: 'Bixolon SPP-R200', brand: 'Bixolon', paperWidths: ['58mm'] as PrinterPaperWidth[] },
  { name: 'Bixolon SPP-R310', brand: 'Bixolon', paperWidths: ['80mm'] as PrinterPaperWidth[] },
  { name: 'Xprinter XP-58', brand: 'Xprinter', paperWidths: ['58mm'] as PrinterPaperWidth[] },
  { name: 'Xprinter XP-80', brand: 'Xprinter', paperWidths: ['80mm'] as PrinterPaperWidth[] },
  { name: 'HOIN HOP-E200', brand: 'HOIN', paperWidths: ['58mm'] as PrinterPaperWidth[] },
  { name: 'POS-5805', brand: 'Generic', paperWidths: ['58mm'] as PrinterPaperWidth[] },
  { name: 'MTP-2 Bluetooth', brand: 'Generic', paperWidths: ['58mm'] as PrinterPaperWidth[] },
  { name: 'Custom Bluetooth Printer', brand: 'Custom', paperWidths: ['58mm', '80mm'] as PrinterPaperWidth[] },
];
