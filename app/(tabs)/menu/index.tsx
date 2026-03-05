import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus, Edit3, Trash2, X, Tag, Coffee, Zap } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Colors from '@/constants/colors';
import { useApp } from '@/contexts/AppContext';
import { Category, MenuItem, AddOn } from '@/types';
import { generateId, formatCurrency } from '@/utils/helpers';
import { defaultAddOns } from '@/mocks/menu';

type ModalMode = 'addCategory' | 'editCategory' | 'addItem' | 'editItem' | null;

export default function MenuScreen() {
  const insets = useSafeAreaInsets();
  const {
    categories,
    menuItems,
    addCategory,
    updateCategory,
    deleteCategory,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
  } = useApp();

  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);

  const [catName, setCatName] = useState<string>('');
  const [catColor, setCatColor] = useState<string>('#2E7D32');

  const [itemName, setItemName] = useState<string>('');
  const [itemPrice, setItemPrice] = useState<string>('');
  const [itemDesc, setItemDesc] = useState<string>('');
  const [itemCatId, setItemCatId] = useState<string>('');
  const [itemAddOns, setItemAddOns] = useState<AddOn[]>([]);
  const [showAddOnPicker, setShowAddOnPicker] = useState<boolean>(false);
  const [customAddOnName, setCustomAddOnName] = useState<string>('');
  const [customAddOnPrice, setCustomAddOnPrice] = useState<string>('');

  const colorOptions = ['#2E7D32', '#1B5E20', '#5D4037', '#E65100', '#1565C0', '#AD1457', '#00695C', '#283593'];

  const openAddCategory = useCallback(() => {
    setCatName('');
    setCatColor('#2E7D32');
    setModalMode('addCategory');
  }, []);

  const openEditCategory = useCallback((cat: Category) => {
    setSelectedCategory(cat);
    setCatName(cat.name);
    setCatColor(cat.color);
    setModalMode('editCategory');
  }, []);

  const openAddItem = useCallback((catId: string) => {
    setItemName('');
    setItemPrice('');
    setItemDesc('');
    setItemCatId(catId);
    setItemAddOns([]);
    setModalMode('addItem');
  }, []);

  const openEditItem = useCallback((item: MenuItem) => {
    setSelectedItem(item);
    setItemName(item.name);
    setItemPrice(item.price.toString());
    setItemDesc(item.description ?? '');
    setItemCatId(item.categoryId);
    setItemAddOns(item.addOns ?? []);
    setModalMode('editItem');
  }, []);

  const handleSaveCategory = useCallback(() => {
    if (!catName.trim()) {
      Alert.alert('Error', 'Please enter a category name');
      return;
    }
    if (modalMode === 'addCategory') {
      addCategory({
        id: generateId(),
        name: catName.trim(),
        icon: 'Tag',
        color: catColor,
      });
    } else if (modalMode === 'editCategory' && selectedCategory) {
      updateCategory({
        ...selectedCategory,
        name: catName.trim(),
        color: catColor,
      });
    }
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setModalMode(null);
  }, [modalMode, catName, catColor, selectedCategory, addCategory, updateCategory]);

  const handleSaveItem = useCallback(() => {
    if (!itemName.trim()) {
      Alert.alert('Error', 'Please enter an item name');
      return;
    }
    const price = parseFloat(itemPrice);
    if (isNaN(price) || price <= 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return;
    }
    if (modalMode === 'addItem') {
      addMenuItem({
        id: generateId(),
        name: itemName.trim(),
        price,
        categoryId: itemCatId,
        description: itemDesc.trim() || undefined,
        addOns: itemAddOns.length > 0 ? itemAddOns : undefined,
      });
    } else if (modalMode === 'editItem' && selectedItem) {
      updateMenuItem({
        ...selectedItem,
        name: itemName.trim(),
        price,
        description: itemDesc.trim() || undefined,
        addOns: itemAddOns.length > 0 ? itemAddOns : undefined,
      });
    }
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setModalMode(null);
  }, [modalMode, itemName, itemPrice, itemDesc, itemCatId, itemAddOns, selectedItem, addMenuItem, updateMenuItem]);

  const handleDeleteCategory = useCallback((cat: Category) => {
    const itemCount = menuItems.filter(m => m.categoryId === cat.id).length;
    Alert.alert(
      'Delete Category',
      `Delete "${cat.name}" and its ${itemCount} items?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            menuItems.filter(m => m.categoryId === cat.id).forEach(m => deleteMenuItem(m.id));
            deleteCategory(cat.id);
          },
        },
      ],
    );
  }, [menuItems, deleteCategory, deleteMenuItem]);

  const handleDeleteItem = useCallback((item: MenuItem) => {
    Alert.alert('Delete Item', `Delete "${item.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteMenuItem(item.id) },
    ]);
  }, [deleteMenuItem]);

  const togglePresetAddOn = useCallback((addOn: AddOn) => {
    setItemAddOns(prev => {
      const exists = prev.find(a => a.id === addOn.id);
      if (exists) {
        return prev.filter(a => a.id !== addOn.id);
      }
      return [...prev, addOn];
    });
  }, []);

  const removeAddOn = useCallback((id: string) => {
    setItemAddOns(prev => prev.filter(a => a.id !== id));
  }, []);

  const addCustomAddOn = useCallback(() => {
    if (!customAddOnName.trim()) {
      Alert.alert('Error', 'Please enter add-on name');
      return;
    }
    const price = parseFloat(customAddOnPrice);
    if (isNaN(price) || price < 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return;
    }
    const newAddOn: AddOn = {
      id: generateId(),
      name: customAddOnName.trim(),
      price,
    };
    setItemAddOns(prev => [...prev, newAddOn]);
    setCustomAddOnName('');
    setCustomAddOnPrice('');
    setShowAddOnPicker(false);
  }, [customAddOnName, customAddOnPrice]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.headerRow}>
        <Text style={styles.screenTitle}>Menu</Text>
        <TouchableOpacity style={styles.addCatBtn} onPress={openAddCategory} testID="add-category">
          <Plus size={16} color={Colors.white} />
          <Text style={styles.addCatBtnText}>Category</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {categories.map(cat => {
          const items = menuItems.filter(m => m.categoryId === cat.id);
          return (
            <View key={cat.id} style={styles.categorySection}>
              <View style={styles.catHeader}>
                <View style={[styles.catColorDot, { backgroundColor: cat.color }]} />
                <Text style={styles.catName}>{cat.name}</Text>
                <View style={styles.catCountBadge}>
                  <Text style={styles.catCount}>{items.length}</Text>
                </View>
                <View style={styles.catActions}>
                  <TouchableOpacity onPress={() => openEditCategory(cat)} style={styles.catActionBtn}>
                    <Edit3 size={15} color={Colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeleteCategory(cat)} style={styles.catActionBtn}>
                    <Trash2 size={15} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              </View>

              {items.map(item => (
                <View key={item.id} style={styles.itemRow}>
                  <View style={styles.itemIconWrap}>
                    <Coffee size={14} color={Colors.primary} />
                  </View>
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <View style={styles.itemMeta}>
                      <Text style={styles.itemPrice}>{formatCurrency(item.price)}</Text>
                      {item.addOns && item.addOns.length > 0 && (
                        <View style={styles.addOnsBadge}>
                          <Zap size={10} color={Colors.accent} />
                          <Text style={styles.addOnsBadgeText}>{item.addOns.length} add-ons</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={styles.itemActions}>
                    <TouchableOpacity onPress={() => openEditItem(item)} style={styles.itemActionBtn}>
                      <Edit3 size={14} color={Colors.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteItem(item)} style={styles.itemActionBtn}>
                      <Trash2 size={14} color={Colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <TouchableOpacity
                style={styles.addItemBtn}
                onPress={() => openAddItem(cat.id)}
              >
                <Plus size={15} color={Colors.primary} />
                <Text style={styles.addItemText}>Add Item</Text>
              </TouchableOpacity>
            </View>
          );
        })}

        {categories.length === 0 && (
          <View style={styles.emptyState}>
            <Tag size={48} color={Colors.textLight} />
            <Text style={styles.emptyText}>No categories yet</Text>
            <Text style={styles.emptySubtext}>Tap + Category to get started</Text>
          </View>
        )}
      </ScrollView>

      <Modal visible={modalMode === 'addCategory' || modalMode === 'editCategory'} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.formSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.formHandle} />
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>
                {modalMode === 'addCategory' ? 'New Category' : 'Edit Category'}
              </Text>
              <TouchableOpacity onPress={() => setModalMode(null)} style={styles.formCloseBtn}>
                <X size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.formField}>
              <Text style={styles.formLabel}>Name</Text>
              <TextInput
                style={styles.formInput}
                value={catName}
                onChangeText={setCatName}
                placeholder="Category name"
                placeholderTextColor={Colors.textLight}
              />
            </View>

            <View style={styles.formField}>
              <Text style={styles.formLabel}>Color</Text>
              <View style={styles.colorGrid}>
                {colorOptions.map(c => (
                  <TouchableOpacity
                    key={c}
                    style={[styles.colorOption, { backgroundColor: c }, catColor === c && styles.colorSelected]}
                    onPress={() => setCatColor(c)}
                  />
                ))}
              </View>
            </View>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveCategory}>
              <Text style={styles.saveBtnText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={modalMode === 'addItem' || modalMode === 'editItem'} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.formSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.formHandle} />
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>
                {modalMode === 'addItem' ? 'New Item' : 'Edit Item'}
              </Text>
              <TouchableOpacity onPress={() => setModalMode(null)} style={styles.formCloseBtn}>
                <X size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.formScroll}>
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Name</Text>
                <TextInput
                  style={styles.formInput}
                  value={itemName}
                  onChangeText={setItemName}
                  placeholder="Item name"
                  placeholderTextColor={Colors.textLight}
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Price (₱)</Text>
                <TextInput
                  style={styles.formInput}
                  value={itemPrice}
                  onChangeText={setItemPrice}
                  placeholder="0.00"
                  placeholderTextColor={Colors.textLight}
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Description (optional)</Text>
                <TextInput
                  style={[styles.formInput, styles.formTextArea]}
                  value={itemDesc}
                  onChangeText={setItemDesc}
                  placeholder="Brief description"
                  placeholderTextColor={Colors.textLight}
                  multiline
                  numberOfLines={2}
                />
              </View>

              <View style={styles.formField}>
                <View style={styles.addOnsHeader}>
                  <Text style={styles.formLabel}>Add-ons</Text>
                  <TouchableOpacity
                    style={styles.addOnToggle}
                    onPress={() => setShowAddOnPicker(!showAddOnPicker)}
                  >
                    <Plus size={14} color={Colors.primary} />
                    <Text style={styles.addOnToggleText}>
                      {showAddOnPicker ? 'Close' : 'Add'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {itemAddOns.length > 0 && (
                  <View style={styles.selectedAddOns}>
                    {itemAddOns.map(addOn => (
                      <View key={addOn.id} style={styles.selectedAddOnChip}>
                        <Text style={styles.selectedAddOnText}>
                          {addOn.name} ({addOn.price > 0 ? formatCurrency(addOn.price) : 'Free'})
                        </Text>
                        <TouchableOpacity onPress={() => removeAddOn(addOn.id)}>
                          <X size={14} color={Colors.error} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                {showAddOnPicker && (
                  <View style={styles.addOnPicker}>
                    <Text style={styles.addOnPickerTitle}>Common Add-ons</Text>
                    <View style={styles.presetAddOns}>
                      {defaultAddOns.map(addOn => {
                        const isSelected = itemAddOns.some(a => a.id === addOn.id);
                        return (
                          <TouchableOpacity
                            key={addOn.id}
                            style={[
                              styles.presetAddOnChip,
                              isSelected && styles.presetAddOnChipSelected,
                            ]}
                            onPress={() => togglePresetAddOn(addOn)}
                          >
                            <Text style={[
                              styles.presetAddOnText,
                              isSelected && styles.presetAddOnTextSelected,
                            ]}>
                              {addOn.name}
                            </Text>
                            <Text style={[
                              styles.presetAddOnPrice,
                              isSelected && styles.presetAddOnPriceSelected,
                            ]}>
                              {addOn.price > 0 ? `₱${addOn.price}` : 'Free'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.addOnPickerTitle}>Custom Add-on</Text>
                    <View style={styles.customAddOnRow}>
                      <TextInput
                        style={[styles.formInput, styles.customAddOnName]}
                        value={customAddOnName}
                        onChangeText={setCustomAddOnName}
                        placeholder="Name"
                        placeholderTextColor={Colors.textLight}
                      />
                      <TextInput
                        style={[styles.formInput, styles.customAddOnPrice]}
                        value={customAddOnPrice}
                        onChangeText={setCustomAddOnPrice}
                        placeholder="₱"
                        placeholderTextColor={Colors.textLight}
                        keyboardType="decimal-pad"
                      />
                      <TouchableOpacity style={styles.customAddOnBtn} onPress={addCustomAddOn}>
                        <Plus size={16} color={Colors.white} />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            </ScrollView>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveItem}>
              <Text style={styles.saveBtnText}>Save</Text>
            </TouchableOpacity>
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  screenTitle: {
    fontSize: 28,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  addCatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addCatBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  categorySection: {
    marginBottom: 16,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  catColorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  catName: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.text,
    flex: 1,
  },
  catCountBadge: {
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  catCount: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600' as const,
  },
  catActions: {
    flexDirection: 'row',
    gap: 4,
  },
  catActionBtn: {
    padding: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: 10,
  },
  itemIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.primary + '10',
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '500' as const,
    color: Colors.text,
  },
  itemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  itemPrice: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '600' as const,
  },
  addOnsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.accent + '12',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  addOnsBadgeText: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  itemActions: {
    flexDirection: 'row',
    gap: 4,
  },
  itemActionBtn: {
    padding: 6,
  },
  addItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    marginTop: 4,
  },
  addItemText: {
    fontSize: 14,
    color: Colors.primary,
    fontWeight: '600' as const,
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
  formSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 8,
    paddingHorizontal: 20,
    maxHeight: '90%',
  },
  formHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  formHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  formCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  formScroll: {
    maxHeight: 420,
  },
  formField: {
    marginBottom: 16,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  formInput: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  formTextArea: {
    minHeight: 60,
    textAlignVertical: 'top' as const,
  },
  colorGrid: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  colorOption: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  colorSelected: {
    borderWidth: 3,
    borderColor: Colors.white,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  addOnsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addOnToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: Colors.primary + '10',
  },
  addOnToggleText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  selectedAddOns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  selectedAddOnChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary + '10',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.primary + '25',
  },
  selectedAddOnText: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.primary,
  },
  addOnPicker: {
    marginTop: 12,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: 14,
    padding: 14,
  },
  addOnPickerTitle: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  presetAddOns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  presetAddOnChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  presetAddOnChipSelected: {
    backgroundColor: Colors.primary + '12',
    borderColor: Colors.primary,
  },
  presetAddOnText: {
    fontSize: 13,
    fontWeight: '500' as const,
    color: Colors.text,
  },
  presetAddOnTextSelected: {
    color: Colors.primary,
    fontWeight: '600' as const,
  },
  presetAddOnPrice: {
    fontSize: 11,
    color: Colors.textLight,
  },
  presetAddOnPriceSelected: {
    color: Colors.primaryLight,
  },
  customAddOnRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  customAddOnName: {
    flex: 1,
  },
  customAddOnPrice: {
    width: 70,
  },
  customAddOnBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700' as const,
  },
});
