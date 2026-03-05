import { Category, MenuItem, AddOn } from '@/types';

export const defaultAddOns: AddOn[] = [
  { id: 'sugar', name: 'Extra Sugar', price: 10 },
  { id: 'extrashot', name: 'Extra Shot', price: 30 },
  { id: 'whipcream', name: 'Whipped Cream', price: 25 },
  { id: 'syrup', name: 'Flavor Syrup', price: 20 },
  { id: 'oatmilk', name: 'Oat Milk', price: 25 },
  { id: 'soymilk', name: 'Soy Milk', price: 20 },
  { id: 'ice', name: 'Extra Ice', price: 0 },
  { id: 'honey', name: 'Honey', price: 15 },
  { id: 'cheese', name: 'Extra Cheese', price: 30 },
  { id: 'bacon', name: 'Extra Bacon', price: 40 },
  { id: 'egg', name: 'Add Egg', price: 25 },
  { id: 'rice', name: 'Extra Rice', price: 20 },
];

const coffeeAddOns: AddOn[] = [
  { id: 'sugar', name: 'Extra Sugar', price: 10 },
  { id: 'extrashot', name: 'Extra Shot', price: 30 },
  { id: 'whipcream', name: 'Whipped Cream', price: 25 },
  { id: 'syrup', name: 'Flavor Syrup', price: 20 },
  { id: 'oatmilk', name: 'Oat Milk', price: 25 },
  { id: 'soymilk', name: 'Soy Milk', price: 20 },
];

const teaAddOns: AddOn[] = [
  { id: 'sugar', name: 'Extra Sugar', price: 10 },
  { id: 'honey', name: 'Honey', price: 15 },
  { id: 'ice', name: 'Extra Ice', price: 0 },
  { id: 'oatmilk', name: 'Oat Milk', price: 25 },
];

const foodAddOns: AddOn[] = [
  { id: 'cheese', name: 'Extra Cheese', price: 30 },
  { id: 'bacon', name: 'Extra Bacon', price: 40 },
  { id: 'egg', name: 'Add Egg', price: 25 },
  { id: 'rice', name: 'Extra Rice', price: 20 },
];

const drinkAddOns: AddOn[] = [
  { id: 'sugar', name: 'Extra Sugar', price: 10 },
  { id: 'ice', name: 'Extra Ice', price: 0 },
];

export const defaultCategories: Category[] = [
  { id: 'coffee', name: 'Coffee', icon: 'Coffee', color: '#5D4037', imageUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=200&h=200&fit=crop' },
  { id: 'tea', name: 'Tea', icon: 'Leaf', color: '#2E7D32', imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=200&h=200&fit=crop' },
  { id: 'foods', name: 'Foods', icon: 'UtensilsCrossed', color: '#E65100', imageUrl: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=200&h=200&fit=crop' },
  { id: 'drinks', name: 'Drinks', icon: 'GlassWater', color: '#1565C0', imageUrl: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=200&h=200&fit=crop' },
];

export const defaultMenuItems: MenuItem[] = [
  { id: '1', name: 'Espresso', price: 120, categoryId: 'coffee', description: 'Single shot espresso', imageUrl: 'https://images.unsplash.com/photo-1510707577719-ae7c14805e3a?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '2', name: 'Americano', price: 140, categoryId: 'coffee', description: 'Espresso with hot water', imageUrl: 'https://images.unsplash.com/photo-1521302080334-4bebac2763a6?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '3', name: 'Cappuccino', price: 160, categoryId: 'coffee', description: 'Espresso with steamed milk foam', imageUrl: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '4', name: 'Latte', price: 170, categoryId: 'coffee', description: 'Espresso with steamed milk', imageUrl: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '5', name: 'Mocha', price: 180, categoryId: 'coffee', description: 'Espresso with chocolate & milk', imageUrl: 'https://images.unsplash.com/photo-1578314675249-a6910f80cc4e?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '6', name: 'Cold Brew', price: 160, categoryId: 'coffee', description: 'Slow-steeped cold coffee', imageUrl: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '19', name: 'Flat White', price: 165, categoryId: 'coffee', description: 'Velvety microfoam espresso', imageUrl: 'https://images.unsplash.com/photo-1577968897966-3d4325b36b61?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '20', name: 'Iced Coffee', price: 145, categoryId: 'coffee', description: 'Chilled brewed coffee', imageUrl: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?w=300&h=300&fit=crop', addOns: coffeeAddOns },
  { id: '7', name: 'Green Tea', price: 100, categoryId: 'tea', description: 'Premium green tea', imageUrl: 'https://images.unsplash.com/photo-1556881286-fc6915169721?w=300&h=300&fit=crop', addOns: teaAddOns },
  { id: '8', name: 'Earl Grey', price: 110, categoryId: 'tea', description: 'Classic bergamot tea', imageUrl: 'https://images.unsplash.com/photo-1594631252845-29fc4cc8cde9?w=300&h=300&fit=crop', addOns: teaAddOns },
  { id: '9', name: 'Chamomile', price: 110, categoryId: 'tea', description: 'Relaxing herbal tea', imageUrl: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?w=300&h=300&fit=crop', addOns: teaAddOns },
  { id: '10', name: 'Matcha Latte', price: 180, categoryId: 'tea', description: 'Japanese matcha with milk', imageUrl: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?w=300&h=300&fit=crop', addOns: teaAddOns },
  { id: '11', name: 'Club Sandwich', price: 220, categoryId: 'foods', description: 'Triple-decker sandwich', imageUrl: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=300&h=300&fit=crop', addOns: foodAddOns },
  { id: '12', name: 'Caesar Salad', price: 200, categoryId: 'foods', description: 'Romaine with caesar dressing', imageUrl: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?w=300&h=300&fit=crop', addOns: foodAddOns },
  { id: '13', name: 'Pasta Carbonara', price: 280, categoryId: 'foods', description: 'Creamy bacon pasta', imageUrl: 'https://images.unsplash.com/photo-1612874742237-6526221588e3?w=300&h=300&fit=crop', addOns: foodAddOns },
  { id: '14', name: 'Chicken Wrap', price: 240, categoryId: 'foods', description: 'Grilled chicken wrap', imageUrl: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', addOns: foodAddOns },
  { id: '15', name: 'Fresh OJ', price: 130, categoryId: 'drinks', description: 'Freshly squeezed orange juice', imageUrl: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?w=300&h=300&fit=crop', addOns: drinkAddOns },
  { id: '16', name: 'Mango Shake', price: 150, categoryId: 'drinks', description: 'Fresh mango smoothie', imageUrl: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4?w=300&h=300&fit=crop', addOns: drinkAddOns },
  { id: '17', name: 'Iced Lemon Tea', price: 120, categoryId: 'drinks', description: 'Refreshing iced tea', imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', addOns: drinkAddOns },
  { id: '18', name: 'Sparkling Water', price: 80, categoryId: 'drinks', description: 'Chilled sparkling water', imageUrl: 'https://images.unsplash.com/photo-1523362628745-0c100fc609a6?w=300&h=300&fit=crop' },
];
