import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Animated,
  Alert,
  Modal,
  Platform,
  TextInput,
  PanResponder,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Search, ShoppingCart, Plus, Minus, Trash2, CreditCard, Banknote, X, Receipt,
  Coffee, Leaf, UtensilsCrossed, GlassWater, GripVertical, Check, CirclePlus,
  Printer, Share2,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Colors from '@/constants/colors';
import { useApp } from '@/contexts/AppContext';
import LogoHeader from '@/components/LogoHeader';
import { MenuItem, Category, AddOn, SelectedAddOn, OrderItem } from '@/types';
import { formatCurrency } from '@/utils/helpers';
import { generateReceiptHtml } from '@/utils/receiptHtml';

const iconMap: Record<string, React.ComponentType<{ size: number; color: string }>> = {
  Coffee,
  Leaf,
  UtensilsCrossed,
  GlassWater,
};

function AddOnsModal({
  visible,
  item,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  item: MenuItem | null;
  onClose: () => void;
  onConfirm: (item: MenuItem, addOns: SelectedAddOn[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<Record<string, number>>({});

  const resetAndClose = useCallback(() => {
    setSelected({});
    onClose();
  }, [onClose]);

  const handleConfirm = useCallback(() => {
    if (!item) return;
    const addOns: SelectedAddOn[] = [];
    Object.entries(selected).forEach(([id, qty]) => {
      if (qty > 0) {
        const addOn = item.addOns?.find(a => a.id === id);
        if (addOn) {
          addOns.push({ addOn, quantity: qty });
        }
      }
    });
    onConfirm(item, addOns);
    setSelected({});
  }, [item, selected, onConfirm]);

  const handleSkip = useCallback(() => {
    if (!item) return;
    onConfirm(item, []);
    setSelected({});
  }, [item, onConfirm]);

  const toggleAddOn = useCallback((addOn: AddOn) => {
    setSelected(prev => {
      const current = prev[addOn.id] ?? 0;
      if (current > 0) {
        const next = { ...prev };
        delete next[addOn.id];
        return next;
      }
      return { ...prev, [addOn.id]: 1 };
    });
  }, []);

  const updateQty = useCallback((id: string, delta: number) => {
    setSelected(prev => {
      const current = prev[id] ?? 0;
      const next = current + delta;
      if (next <= 0) {
        const updated = { ...prev };
        delete updated[id];
        return updated;
      }
      return { ...prev, [id]: next };
    });
  }, []);

  const addOnsTotal = useMemo(() => {
    if (!item?.addOns) return 0;
    return Object.entries(selected).reduce((sum, [id, qty]) => {
      const addOn = item.addOns?.find(a => a.id === id);
      return sum + (addOn?.price ?? 0) * qty;
    }, 0);
  }, [selected, item]);

  if (!item) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={addOnStyles.overlay}>
        <View style={[addOnStyles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={addOnStyles.handle} />

          <View style={addOnStyles.header}>
            <View style={addOnStyles.headerLeft}>
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={addOnStyles.itemThumb} contentFit="cover" />
              ) : (
                <View style={[addOnStyles.itemThumb, addOnStyles.itemThumbPlaceholder]}>
                  <Coffee size={20} color={Colors.textLight} />
                </View>
              )}
              <View>
                <Text style={addOnStyles.itemName}>{item.name}</Text>
                <Text style={addOnStyles.itemPrice}>{formatCurrency(item.price)}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={resetAndClose} style={addOnStyles.closeBtn}>
              <X size={20} color={Colors.text} />
            </TouchableOpacity>
          </View>

          <Text style={addOnStyles.sectionTitle}>Customize your order</Text>

          <ScrollView style={addOnStyles.addOnsList} showsVerticalScrollIndicator={false}>
            {item.addOns?.map(addOn => {
              const qty = selected[addOn.id] ?? 0;
              const isSelected = qty > 0;

              return (
                <TouchableOpacity
                  key={addOn.id}
                  style={[addOnStyles.addOnRow, isSelected && addOnStyles.addOnRowSelected]}
                  onPress={() => toggleAddOn(addOn)}
                  activeOpacity={0.7}
                >
                  <View style={[addOnStyles.checkbox, isSelected && addOnStyles.checkboxSelected]}>
                    {isSelected && <Check size={14} color={Colors.white} />}
                  </View>
                  <View style={addOnStyles.addOnInfo}>
                    <Text style={[addOnStyles.addOnName, isSelected && addOnStyles.addOnNameSelected]}>
                      {addOn.name}
                    </Text>
                    <Text style={addOnStyles.addOnPrice}>
                      {addOn.price > 0 ? `+${formatCurrency(addOn.price)}` : 'Free'}
                    </Text>
                  </View>
                  {isSelected && (
                    <View style={addOnStyles.qtyControls}>
                      <TouchableOpacity
                        style={addOnStyles.qtyBtn}
                        onPress={() => updateQty(addOn.id, -1)}
                      >
                        <Minus size={12} color={Colors.primary} />
                      </TouchableOpacity>
                      <Text style={addOnStyles.qtyText}>{qty}</Text>
                      <TouchableOpacity
                        style={addOnStyles.qtyBtn}
                        onPress={() => updateQty(addOn.id, 1)}
                      >
                        <Plus size={12} color={Colors.primary} />
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={addOnStyles.footer}>
            {addOnsTotal > 0 && (
              <View style={addOnStyles.totalRow}>
                <Text style={addOnStyles.totalLabel}>Add-ons total</Text>
                <Text style={addOnStyles.totalValue}>+{formatCurrency(addOnsTotal)}</Text>
              </View>
            )}
            <View style={addOnStyles.totalRow}>
              <Text style={addOnStyles.grandLabel}>Item total</Text>
              <Text style={addOnStyles.grandValue}>{formatCurrency(item.price + addOnsTotal)}</Text>
            </View>

            <View style={addOnStyles.buttons}>
              <TouchableOpacity style={addOnStyles.skipBtn} onPress={handleSkip}>
                <Text style={addOnStyles.skipBtnText}>No Add-ons</Text>
              </TouchableOpacity>
              <TouchableOpacity style={addOnStyles.confirmBtn} onPress={handleConfirm}>
                <CirclePlus size={18} color={Colors.white} />
                <Text style={addOnStyles.confirmBtnText}>Add to Cart</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function DraggableCartItem({
  item,
  index,
  totalItems,
  onQuantityChange,
  onRemove,
  onDragStart,
  onDragEnd,
  isDragging,
  dragOffset,
}: {
  item: OrderItem;
  index: number;
  totalItems: number;
  onQuantityChange: (index: number, qty: number) => void;
  onRemove: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragEnd: (fromIndex: number, toIndex: number) => void;
  isDragging: boolean;
  dragOffset: Animated.Value;
}) {
  const pan = useRef(new Animated.ValueXY()).current;
  const rowHeight = 72;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dy) > 5;
      },
      onPanResponderGrant: () => {
        onDragStart(index);
        if (Platform.OS !== 'web') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      },
      onPanResponderMove: (_, gestureState) => {
        const maxUp = -index * rowHeight;
        const maxDown = (totalItems - 1 - index) * rowHeight;
        const clampedDy = Math.min(maxDown, Math.max(maxUp, gestureState.dy));
        pan.y.setValue(clampedDy);
      },
      onPanResponderRelease: (_, gestureState) => {
        const movedSlots = Math.round(gestureState.dy / rowHeight);
        const clampedSlots = Math.min(totalItems - 1 - index, Math.max(-index, movedSlots));
        Animated.spring(pan.y, {
          toValue: 0,
          useNativeDriver: true,
          speed: 50,
        }).start(() => {
          if (clampedSlots !== 0) {
            onDragEnd(index, index + clampedSlots);
          } else {
            onDragEnd(index, index);
          }
        });
      },
    })
  ).current;

  const addOnsLabel = item.selectedAddOns?.map(sa =>
    sa.quantity > 1 ? `${sa.quantity}x ${sa.addOn.name}` : sa.addOn.name
  ).join(', ');

  const itemTotal = (item.menuItem.price + (item.addOnsTotal ?? 0)) * item.quantity;

  return (
    <Animated.View
      style={[
        styles.cartItem,
        isDragging && styles.cartItemDragging,
        { transform: [{ translateY: pan.y }] },
      ]}
    >
      <View {...panResponder.panHandlers} style={styles.dragHandle}>
        <GripVertical size={16} color={Colors.textLight} />
      </View>
      {item.menuItem.imageUrl ? (
        <Image source={{ uri: item.menuItem.imageUrl }} style={styles.cartItemImage} contentFit="cover" />
      ) : (
        <View style={[styles.cartItemImage, styles.cartItemImagePlaceholder]}>
          <Coffee size={16} color={Colors.textLight} />
        </View>
      )}
      <View style={styles.cartItemInfo}>
        <Text style={styles.cartItemName} numberOfLines={1}>{item.menuItem.name}</Text>
        {addOnsLabel ? (
          <Text style={styles.cartItemAddOns} numberOfLines={1}>{addOnsLabel}</Text>
        ) : null}
        <Text style={styles.cartItemPrice}>{formatCurrency(itemTotal)}</Text>
      </View>
      <View style={styles.cartItemActions}>
        <TouchableOpacity
          style={styles.qtyBtn}
          onPress={() => onQuantityChange(index, item.quantity - 1)}
        >
          <Minus size={14} color={Colors.primary} />
        </TouchableOpacity>
        <Text style={styles.qtyText}>{item.quantity}</Text>
        <TouchableOpacity
          style={styles.qtyBtn}
          onPress={() => onQuantityChange(index, item.quantity + 1)}
        >
          <Plus size={14} color={Colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.deleteBtn}
          onPress={() => onRemove(index)}
        >
          <Trash2 size={14} color={Colors.error} />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

function DraggableCategory({
  cat,
  index,
  totalItems,
  isActive,
  count,
  onPress,
  onDragStart,
  onDragEnd,
  isDragging,
}: {
  cat: Category;
  index: number;
  totalItems: number;
  isActive: boolean;
  count: number;
  onPress: () => void;
  onDragStart: (index: number) => void;
  onDragEnd: (fromIndex: number, toIndex: number) => void;
  isDragging: boolean;
}) {
  const pan = useRef(new Animated.ValueXY()).current;
  const itemWidth = 112; // 100 width + 12 gap

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 10 || Math.abs(gestureState.dy) > 10;
      },
      onPanResponderGrant: () => {
        onDragStart(index);
        if (Platform.OS !== 'web') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      },
      onPanResponderMove: (_, gestureState) => {
        const maxLeft = -index * itemWidth;
        const maxRight = (totalItems - 1 - index) * itemWidth;
        const clampedDx = Math.min(maxRight, Math.max(maxLeft, gestureState.dx));
        pan.x.setValue(clampedDx);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (Math.abs(gestureState.dx) < 10 && Math.abs(gestureState.dy) < 10) {
          onDragEnd(index, index);
          onPress();
          return;
        }

        const movedSlots = Math.round(gestureState.dx / itemWidth);
        const clampedSlots = Math.min(totalItems - 1 - index, Math.max(-index, movedSlots));
        Animated.spring(pan.x, {
          toValue: 0,
          useNativeDriver: true,
          speed: 50,
        }).start(() => {
          if (clampedSlots !== 0) {
            onDragEnd(index, index + clampedSlots);
          } else {
            onDragEnd(index, index);
          }
        });
      },
    })
  ).current;

  const IconComponent = iconMap[cat.icon];

  return (
    <Animated.View
      style={[
        { width: 100 },
        isDragging && { zIndex: 999, elevation: 9, opacity: 0.9, shadowColor: Colors.black, shadowOffset: { height: 4, width: 0 }, shadowOpacity: 0.2, shadowRadius: 8 },
        { transform: [{ translateX: pan.x }] },
      ]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity
        style={[styles.categoryCard, isActive && styles.categoryCardActive, { width: '100%' }]}
        onPress={onPress}
        activeOpacity={0.7}
        testID={`category-${cat.id}`}
        disabled={true}
      >
        {cat.imageUrl ? (
          <Image source={{ uri: cat.imageUrl }} style={styles.categoryImage} contentFit="cover" />
        ) : IconComponent ? (
          <View style={[styles.categoryIconWrap, { backgroundColor: cat.color + '18' }]}>
            <IconComponent size={28} color={cat.color} />
          </View>
        ) : null}
        <Text style={[styles.categoryName, isActive && styles.categoryNameActive]} numberOfLines={1}>
          {cat.name}
        </Text>
        <Text style={[styles.categoryCount, isActive && styles.categoryCountActive]}>
          {count} items
        </Text>
        {isActive && <View style={styles.categoryActiveDot} />}
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function POSScreen() {
  const insets = useSafeAreaInsets();
  const {
    categories,
    menuItems,
    cart,
    cartTotal,
    cartItemCount,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    reorderCart,
    reorderCategories,
    clearCart,
    checkout,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>(categories[0]?.id ?? '');
  const [showCart, setShowCart] = useState<boolean>(false);
  const [lastOrder, setLastOrder] = useState<import('@/types').Order | null>(null);
  const [showReceipt, setShowReceipt] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [addOnItem, setAddOnItem] = useState<MenuItem | null>(null);
  const [showAddOns, setShowAddOns] = useState<boolean>(false);
  const [draggingIndex, setDraggingIndex] = useState<number>(-1);
  const [draggingCategoryIndex, setDraggingCategoryIndex] = useState<number>(-1);
  const cartBounce = useRef(new Animated.Value(1)).current;
  const dragOffset = useRef(new Animated.Value(0)).current;

  const filteredItems = useMemo(() => {
    let items = menuItems.filter(item => item.categoryId === selectedCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = menuItems.filter(item =>
        item.name.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      );
    }
    return items;
  }, [menuItems, selectedCategory, searchQuery]);

  const categoryItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    categories.forEach(cat => {
      counts[cat.id] = menuItems.filter(m => m.categoryId === cat.id).length;
    });
    return counts;
  }, [categories, menuItems]);

  const handleItemPress = useCallback((item: MenuItem) => {
    if (item.addOns && item.addOns.length > 0) {
      setAddOnItem(item);
      setShowAddOns(true);
    } else {
      addToCart(item);
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      Animated.sequence([
        Animated.spring(cartBounce, { toValue: 1.2, useNativeDriver: true, speed: 50 }),
        Animated.spring(cartBounce, { toValue: 1, useNativeDriver: true, speed: 50 }),
      ]).start();
    }
  }, [addToCart, cartBounce]);

  const handleAddOnConfirm = useCallback((item: MenuItem, addOns: SelectedAddOn[]) => {
    addToCart(item, addOns);
    setShowAddOns(false);
    setAddOnItem(null);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    Animated.sequence([
      Animated.spring(cartBounce, { toValue: 1.2, useNativeDriver: true, speed: 50 }),
      Animated.spring(cartBounce, { toValue: 1, useNativeDriver: true, speed: 50 }),
    ]).start();
  }, [addToCart, cartBounce]);

  const handleCheckout = useCallback((method: string) => {
    const order = checkout(method);
    if (order) {
      setLastOrder(order);
      setShowCart(false);
      setShowReceipt(true);
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
  }, [checkout]);

  const getCartItemQty = useCallback((itemId: string) => {
    return cart
      .filter(c => c.menuItem.id === itemId)
      .reduce((sum, c) => sum + c.quantity, 0);
  }, [cart]);

  const handleDragStart = useCallback((index: number) => {
    setDraggingIndex(index);
  }, []);

  const handleDragEnd = useCallback((fromIndex: number, toIndex: number) => {
    setDraggingIndex(-1);
    if (fromIndex !== toIndex) {
      reorderCart(fromIndex, toIndex);
    }
  }, [reorderCart]);

  const handleCategoryDragStart = useCallback((index: number) => {
    setDraggingCategoryIndex(index);
  }, []);

  const handleCategoryDragEnd = useCallback((fromIndex: number, toIndex: number) => {
    setDraggingCategoryIndex(-1);
    if (fromIndex !== toIndex) {
      reorderCategories(fromIndex, toIndex);
    }
  }, [reorderCategories]);

  const renderCategoryCard = useCallback((cat: Category, index: number) => {
    const isActive = cat.id === selectedCategory && !searchQuery.trim();
    const count = categoryItemCounts[cat.id] ?? 0;

    return (
      <DraggableCategory
        key={cat.id}
        cat={cat}
        index={index}
        totalItems={categories.length}
        isActive={isActive}
        count={count}
        onPress={() => {
          setSelectedCategory(cat.id);
          setSearchQuery('');
        }}
        onDragStart={handleCategoryDragStart}
        onDragEnd={handleCategoryDragEnd}
        isDragging={draggingCategoryIndex === index}
      />
    );
  }, [selectedCategory, searchQuery, categoryItemCounts, categories.length, draggingCategoryIndex, handleCategoryDragStart, handleCategoryDragEnd]);

  const renderMenuItem = useCallback(({ item }: { item: MenuItem }) => {
    const qty = getCartItemQty(item.id);
    const hasAddOns = (item.addOns?.length ?? 0) > 0;
    return (
      <TouchableOpacity
        style={styles.menuCard}
        onPress={() => handleItemPress(item)}
        activeOpacity={0.7}
        testID={`menu-item-${item.id}`}
      >
        {item.imageUrl ? (
          <Image
            source={{ uri: item.imageUrl }}
            style={styles.menuItemImage}
            contentFit="cover"
          />
        ) : (
          <View style={styles.menuItemImagePlaceholder}>
            <Coffee size={24} color={Colors.textLight} />
          </View>
        )}
        <View style={styles.menuCardBody}>
          <Text style={styles.menuItemName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.menuItemPrice}>{formatCurrency(item.price)}</Text>
          {hasAddOns && (
            <View style={styles.addOnsBadge}>
              <Text style={styles.addOnsBadgeText}>+ Add-ons</Text>
            </View>
          )}
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => handleItemPress(item)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Plus size={16} color={Colors.white} />
        </TouchableOpacity>
        {qty > 0 && (
          <View style={styles.qtyBadge}>
            <Text style={styles.qtyBadgeText}>{qty}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  }, [handleItemPress, getCartItemQty]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <LogoHeader />
        <Animated.View style={{ transform: [{ scale: cartBounce }] }}>
          <TouchableOpacity
            style={styles.cartButton}
            onPress={() => setShowCart(true)}
            testID="cart-button"
          >
            <ShoppingCart size={20} color={Colors.white} />
            {cartItemCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartItemCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </Animated.View>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Search size={18} color={Colors.textLight} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search menu items..."
            placeholderTextColor={Colors.textLight}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <X size={16} color={Colors.textLight} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {!searchQuery.trim() && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEnabled={draggingCategoryIndex === -1}
          style={styles.categoryScroll}
          contentContainerStyle={styles.categoryContent}
        >
          {categories.map((cat, idx) => renderCategoryCard(cat, idx))}
        </ScrollView>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          {searchQuery.trim() ? `Results for "${searchQuery}"` : categories.find(c => c.id === selectedCategory)?.name ?? 'Menu'}
        </Text>
        <Text style={styles.sectionCount}>{filteredItems.length} items</Text>
      </View>

      <FlatList
        data={filteredItems}
        renderItem={renderMenuItem}
        keyExtractor={item => item.id}
        numColumns={2}
        contentContainerStyle={styles.menuGrid}
        columnWrapperStyle={styles.menuRow}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Coffee size={40} color={Colors.textLight} />
            <Text style={styles.emptyText}>No items found</Text>
          </View>
        }
      />

      {cartItemCount > 0 && !showCart && (
        <TouchableOpacity
          style={[styles.checkoutBar, { marginBottom: 8 }]}
          onPress={() => setShowCart(true)}
          activeOpacity={0.85}
        >
          <View style={styles.checkoutBarLeft}>
            <View style={styles.checkoutCartIcon}>
              <ShoppingCart size={18} color={Colors.primary} />
            </View>
            <Text style={styles.checkoutBarCount}>{cartItemCount} items</Text>
          </View>
          <Text style={styles.checkoutBarTotal}>{formatCurrency(cartTotal)}</Text>
        </TouchableOpacity>
      )}

      <AddOnsModal
        visible={showAddOns}
        item={addOnItem}
        onClose={() => {
          setShowAddOns(false);
          setAddOnItem(null);
        }}
        onConfirm={handleAddOnConfirm}
      />

      <Modal visible={showCart} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.cartSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.cartHandle} />
            <View style={styles.cartHeader}>
              <Text style={styles.cartTitle}>Your Order</Text>
              <TouchableOpacity onPress={() => setShowCart(false)} style={styles.closeBtn} testID="close-cart">
                <X size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.dragHint}>Hold & drag to reorder items</Text>

            {cart.length === 0 ? (
              <View style={styles.emptyCart}>
                <ShoppingCart size={48} color={Colors.textLight} />
                <Text style={styles.emptyCartText}>Cart is empty</Text>
              </View>
            ) : (
              <>
                <ScrollView style={styles.cartItems} showsVerticalScrollIndicator={false}>
                  {cart.map((ci, idx) => (
                    <DraggableCartItem
                      key={`${ci.menuItem.id}-${idx}`}
                      item={ci}
                      index={idx}
                      totalItems={cart.length}
                      onQuantityChange={updateCartQuantity}
                      onRemove={removeFromCart}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      isDragging={draggingIndex === idx}
                      dragOffset={dragOffset}
                    />
                  ))}
                </ScrollView>

                <View style={styles.cartFooter}>
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total</Text>
                    <Text style={styles.totalAmount}>{formatCurrency(cartTotal)}</Text>
                  </View>

                  <View style={styles.paymentButtons}>
                    <TouchableOpacity
                      style={[styles.payBtn, styles.payBtnCash]}
                      onPress={() => handleCheckout('Cash')}
                      testID="pay-cash"
                    >
                      <Banknote size={20} color={Colors.white} />
                      <Text style={styles.payBtnText}>Cash</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.clearCartBtn}
                    onPress={() => {
                      Alert.alert('Clear Cart', 'Remove all items?', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Clear', style: 'destructive', onPress: clearCart },
                      ]);
                    }}
                  >
                    <Text style={styles.clearCartText}>Clear Cart</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={showReceipt} animationType="fade" transparent>
        <ReceiptView order={lastOrder} onClose={() => setShowReceipt(false)} />
      </Modal>
    </View>
  );
}

function ReceiptView({ order, onClose }: { order: import('@/types').Order | null; onClose: () => void }) {
  const { businessInfo } = useApp();
  const insets = useSafeAreaInsets();
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [isSharing, setIsSharing] = useState<boolean>(false);

  const handlePrint = useCallback(async () => {
    if (!order) return;
    setIsPrinting(true);
    try {
      const html = generateReceiptHtml(order, businessInfo);
      console.log('[Receipt] Printing receipt for:', order.invoiceNumber);
      await Print.printAsync({ html, width: 280 });
      console.log('[Receipt] Print sent successfully');
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (e) {
      console.log('[Receipt] Print error:', e);
      if ((e as Error)?.message?.includes('cancelled') || (e as Error)?.message?.includes('canceled')) {
        console.log('[Receipt] Print was cancelled by user');
      } else {
        Alert.alert('Print Error', 'Could not print receipt. Please check your printer connection.');
      }
    } finally {
      setIsPrinting(false);
    }
  }, [order, businessInfo]);

  const handleShare = useCallback(async () => {
    if (!order) return;
    setIsSharing(true);
    try {
      const html = generateReceiptHtml(order, businessInfo);
      console.log('[Receipt] Generating PDF for sharing...');
      const { uri } = await Print.printToFileAsync({ html, width: 280 });
      console.log('[Receipt] PDF generated at:', uri);

      if (Platform.OS === 'web') {
        Alert.alert('Info', 'Sharing is not supported on web. Use Print instead.');
      } else {
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            dialogTitle: `Receipt ${order.invoiceNumber}`,
          });
        } else {
          Alert.alert('Error', 'Sharing is not available on this device');
        }
      }
    } catch (e) {
      console.log('[Receipt] Share error:', e);
      Alert.alert('Error', 'Could not share receipt');
    } finally {
      setIsSharing(false);
    }
  }, [order, businessInfo]);

  if (!order) return null;

  return (
    <View style={styles.modalOverlay}>
      <View style={[styles.receiptSheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.receiptSuccessIcon}>
          <View style={styles.receiptCheckCircle}>
            <Receipt size={24} color={Colors.white} />
          </View>
        </View>
        <Text style={styles.receiptTitle}>Order Complete!</Text>

        <ScrollView style={styles.receiptBody} showsVerticalScrollIndicator={false}>
          <View style={styles.receiptBizInfo}>
            {businessInfo.logoUri ? (
              <Image source={{ uri: businessInfo.logoUri }} style={styles.receiptLogo} contentFit="contain" />
            ) : null}
            <Text style={styles.receiptBizName}>{businessInfo.name}</Text>
            {businessInfo.address ? <Text style={styles.receiptBizDetail}>{businessInfo.address}</Text> : null}
            {businessInfo.phone ? <Text style={styles.receiptBizDetail}>{businessInfo.phone}</Text> : null}
            {businessInfo.tin ? <Text style={styles.receiptBizDetail}>TIN: {businessInfo.tin}</Text> : null}
          </View>

          <View style={styles.receiptDivider} />

          <View style={styles.receiptInfoRow}>
            <Text style={styles.receiptInfoLabel}>Invoice</Text>
            <Text style={styles.receiptInfoValue}>{order.invoiceNumber}</Text>
          </View>
          <View style={styles.receiptInfoRow}>
            <Text style={styles.receiptInfoLabel}>Date</Text>
            <Text style={styles.receiptInfoValue}>{new Date(order.date).toLocaleString()}</Text>
          </View>
          <View style={styles.receiptInfoRow}>
            <Text style={styles.receiptInfoLabel}>Payment</Text>
            <Text style={styles.receiptInfoValue}>{order.paymentMethod}</Text>
          </View>
          {order.status === 'corrected' && order.correctedFrom && (
            <View style={styles.receiptInfoRow}>
              <Text style={styles.receiptInfoLabel}>Corrected from</Text>
              <Text style={styles.receiptInfoValue}>{order.correctedFrom}</Text>
            </View>
          )}

          <View style={styles.receiptDivider} />

          {order.items.map((ci, idx) => {
            const addOnsPrice = ci.selectedAddOns?.reduce((s, sa) => s + sa.addOn.price * sa.quantity, 0) ?? 0;
            return (
              <View key={idx}>
                <View style={styles.receiptItem}>
                  <View style={styles.receiptItemLeft}>
                    <Text style={styles.receiptItemQty}>{ci.quantity}x</Text>
                    <Text style={styles.receiptItemName}>{ci.menuItem.name}</Text>
                  </View>
                  <Text style={styles.receiptItemTotal}>
                    {formatCurrency((ci.menuItem.price + addOnsPrice) * ci.quantity)}
                  </Text>
                </View>
                {ci.selectedAddOns?.map((sa, saIdx) => (
                  <View key={saIdx} style={styles.receiptAddOn}>
                    <Text style={styles.receiptAddOnText}>
                      + {sa.quantity > 1 ? `${sa.quantity}x ` : ''}{sa.addOn.name}
                    </Text>
                    {sa.addOn.price > 0 && (
                      <Text style={styles.receiptAddOnPrice}>
                        {formatCurrency(sa.addOn.price * sa.quantity)}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            );
          })}

          <View style={styles.receiptDivider} />

          <View style={styles.receiptTotalRow}>
            <Text style={styles.receiptTotalLabel}>TOTAL</Text>
            <Text style={styles.receiptTotalAmount}>{formatCurrency(order.total)}</Text>
          </View>

          <View style={styles.receiptInvoiceRange}>
            <Text style={styles.receiptInvoiceRangeText}>
              Invoice Range: {businessInfo.invoicePrefix}-{String(businessInfo.invoiceRangeStart).padStart(6, '0')} to {businessInfo.invoicePrefix}-{String(businessInfo.invoiceRangeEnd).padStart(6, '0')}
            </Text>
          </View>
        </ScrollView>

        <View style={styles.receiptActions}>
          <TouchableOpacity
            style={styles.receiptPrintBtn}
            onPress={handlePrint}
            disabled={isPrinting}
            activeOpacity={0.85}
            testID="print-receipt"
          >
            {isPrinting ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Printer size={18} color={Colors.white} />
            )}
            <Text style={styles.receiptPrintBtnText}>{isPrinting ? 'Printing...' : 'Print Receipt'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.receiptShareBtn}
            onPress={handleShare}
            disabled={isSharing}
            activeOpacity={0.85}
            testID="share-receipt"
          >
            {isSharing ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <Share2 size={18} color={Colors.primary} />
            )}
            <Text style={styles.receiptShareBtnText}>{isSharing ? 'Sharing...' : 'Share'}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.receiptDoneBtn} onPress={onClose}>
          <Text style={styles.receiptDoneBtnText}>Done</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const addOnStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '80%',
    paddingTop: 8,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  itemThumb: {
    width: 48,
    height: 48,
    borderRadius: 14,
  },
  itemThumbPlaceholder: {
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemName: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  itemPrice: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.primary,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    paddingHorizontal: 20,
    marginBottom: 12,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  addOnsList: {
    paddingHorizontal: 20,
    maxHeight: 280,
  },
  addOnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 8,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  addOnRowSelected: {
    backgroundColor: Colors.primary + '08',
    borderColor: Colors.primary + '30',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  addOnInfo: {
    flex: 1,
  },
  addOnName: {
    fontSize: 15,
    fontWeight: '500' as const,
    color: Colors.text,
  },
  addOnNameSelected: {
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  addOnPrice: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  qtyText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
    minWidth: 16,
    textAlign: 'center' as const,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  totalLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  totalValue: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  grandLabel: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  grandValue: {
    fontSize: 18,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  skipBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  skipBtnText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  confirmBtn: {
    flex: 1.5,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  cartButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: Colors.accent,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  cartBadgeText: {
    color: Colors.white,
    fontSize: 10,
    fontWeight: '700' as const,
  },
  searchContainer: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
    paddingVertical: 0,
  },
  categoryScroll: {
    maxHeight: 140,
    marginBottom: 6,
  },
  categoryContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  categoryCard: {
    width: 110,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.borderLight,
    position: 'relative',
  },
  categoryCardActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '08',
  },
  categoryImage: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 8,
  },
  categoryIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryName: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.text,
    textAlign: 'center' as const,
  },
  categoryNameActive: {
    color: Colors.primary,
  },
  categoryCount: {
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 2,
  },
  categoryCountActive: {
    color: Colors.primaryLight,
  },
  categoryActiveDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 4,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  sectionCount: {
    fontSize: 13,
    color: Colors.textLight,
    fontWeight: '500' as const,
  },
  menuGrid: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  menuRow: {
    gap: 12,
    marginBottom: 12,
  },
  menuCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    position: 'relative',
  },
  menuItemImage: {
    width: '100%',
    height: 100,
  },
  menuItemImagePlaceholder: {
    width: '100%',
    height: 100,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuCardBody: {
    padding: 10,
    paddingBottom: 12,
  },
  menuItemName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
    marginBottom: 4,
  },
  menuItemPrice: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  addOnsBadge: {
    marginTop: 4,
    backgroundColor: Colors.accent + '15',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  addOnsBadgeText: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  addBtn: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: Colors.accent,
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  qtyBadgeText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700' as const,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 15,
    color: Colors.textLight,
  },
  checkoutBar: {
    position: 'absolute',
    bottom: 0,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  checkoutBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkoutCartIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkoutBarCount: {
    color: Colors.secondaryLight,
    fontSize: 14,
    fontWeight: '500' as const,
  },
  checkoutBarTotal: {
    color: Colors.white,
    fontSize: 18,
    fontWeight: '700' as const,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  cartSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '85%',
    paddingTop: 8,
  },
  cartHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  cartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  cartTitle: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dragHint: {
    fontSize: 12,
    color: Colors.textLight,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  emptyCart: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  emptyCartText: {
    fontSize: 16,
    color: Colors.textLight,
  },
  cartItems: {
    maxHeight: 300,
    paddingHorizontal: 20,
  },
  cartItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: 8,
    backgroundColor: Colors.surface,
  },
  cartItemDragging: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 999,
  },
  dragHandle: {
    padding: 4,
  },
  cartItemImage: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  cartItemImagePlaceholder: {
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartItemInfo: {
    flex: 1,
  },
  cartItemName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  cartItemAddOns: {
    fontSize: 11,
    color: Colors.accent,
    marginTop: 1,
  },
  cartItemPrice: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
    marginTop: 2,
  },
  cartItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  qtyText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
    minWidth: 16,
    textAlign: 'center' as const,
  },
  deleteBtn: {
    marginLeft: 2,
    padding: 4,
  },
  cartFooter: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  totalAmount: {
    fontSize: 26,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  paymentButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  payBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
  },
  payBtnCash: {
    backgroundColor: Colors.success,
  },
  payBtnCard: {
    backgroundColor: Colors.primary,
  },
  payBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  clearCartBtn: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  clearCartText: {
    color: Colors.error,
    fontSize: 14,
    fontWeight: '500' as const,
  },
  receiptSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '85%',
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  receiptSuccessIcon: {
    alignItems: 'center',
    marginBottom: 12,
  },
  receiptCheckCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  receiptTitle: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.success,
    textAlign: 'center' as const,
    marginBottom: 16,
  },
  receiptBody: {
    maxHeight: 350,
  },
  receiptBizInfo: {
    alignItems: 'center',
    gap: 2,
    marginBottom: 8,
  },
  receiptBizName: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  receiptBizDetail: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  receiptDivider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: 12,
  },
  receiptInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  receiptInfoLabel: {
    fontSize: 13,
    color: Colors.textLight,
  },
  receiptInfoValue: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  receiptItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  receiptItemLeft: {
    flexDirection: 'row',
    gap: 8,
    flex: 1,
  },
  receiptItemQty: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    width: 30,
  },
  receiptItemName: {
    fontSize: 14,
    color: Colors.text,
    flex: 1,
  },
  receiptItemTotal: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  receiptAddOn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 38,
    paddingVertical: 2,
  },
  receiptAddOnText: {
    fontSize: 12,
    color: Colors.accent,
  },
  receiptAddOnPrice: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  receiptTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptTotalLabel: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  receiptTotalAmount: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  receiptLogo: {
    width: 60,
    height: 60,
    borderRadius: 14,
    marginBottom: 6,
  },
  receiptInvoiceRange: {
    marginTop: 12,
    alignItems: 'center',
  },
  receiptInvoiceRangeText: {
    fontSize: 11,
    color: Colors.textLight,
  },
  receiptActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  receiptPrintBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  receiptPrintBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '700' as const,
  },
  receiptShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  receiptShareBtnText: {
    color: Colors.primary,
    fontSize: 15,
    fontWeight: '600' as const,
  },
  receiptDoneBtn: {
    marginTop: 10,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  receiptDoneBtnText: {
    color: Colors.textSecondary,
    fontSize: 15,
    fontWeight: '600' as const,
  },
});
