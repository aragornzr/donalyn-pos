import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useApp } from '@/contexts/AppContext';
import Colors from '@/constants/colors';

interface LogoHeaderProps {
  size?: number;
  showName?: boolean;
}

export default function LogoHeader({ size = 38, showName = true }: LogoHeaderProps) {
  const { businessInfo } = useApp();

  return (
    <View style={styles.container}>
      {businessInfo.logoUri ? (
        <Image
          source={{ uri: businessInfo.logoUri }}
          style={[styles.logo, { width: size, height: size, borderRadius: size / 2 }]}
          contentFit="cover"
        />
      ) : (
        <View style={[styles.logoPlaceholder, { width: size, height: size, borderRadius: size / 2 }]}>
          <Text style={[styles.logoInitial, { fontSize: size * 0.4 }]}>
            {businessInfo.name.charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      {showName && (
        <View>
          <Text style={styles.businessName} numberOfLines={1}>{businessInfo.name}</Text>
          <Text style={styles.businessTagline}>Point of Sale</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    backgroundColor: Colors.surfaceAlt,
  },
  logoPlaceholder: {
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoInitial: {
    color: Colors.white,
    fontWeight: '700' as const,
  },
  businessName: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.primary,
    maxWidth: 180,
  },
  businessTagline: {
    fontSize: 11,
    color: Colors.textLight,
    fontWeight: '500' as const,
  },
});
