import { create } from 'zustand';

export type ThemeMode = 'light';

export const getInitialTheme = (): ThemeMode => 'light';

export const applyTheme = (_theme?: any) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('cafe_theme');
    const root = document.documentElement;
    root.setAttribute('data-theme', 'light');
    root.classList.remove('theme-dark', 'dark');
    root.classList.add('theme-light', 'light');
  } catch (e) {}
};

export interface StaffUser {
  id: string;
  name: string;
  employeeCode?: string;
  email: string;
  role: 'OWNER' | 'MANAGER' | 'CASHIER' | 'WAITER' | 'KITCHEN_STAFF' | 'BARISTA' | 'MAIN_STOREKEEPER' | 'KITCHEN_STOREKEEPER' | 'HEAD_CHEF';
  avatarUrl?: string;
  pinCode?: string;
}

export interface CartItem {
  menuItemId: string;
  name: string;
  price: number;
  tip?: number; // Tip added on base price of each product
  quantity: number;
  specialInstructions?: string;
  imageUrl?: string;
  isDirectSale?: boolean;
  selectedAddonIds?: string[];
  selectedAddons?: any[];
}

interface AppState {
  currentUser: StaffUser | null;
  authToken: string | null;
  activeView: 'pos' | 'waiter' | 'kds' | 'barista' | 'inventory' | 'analytics';
  orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
  selectedTable: string;
  customerName: string;
  cart: CartItem[];
  waiterCart: CartItem[];
  waiterTable: string;
  waiterCustomerName: string;
  waiterSpecialNotes: string;
  waiterSlipsCount: number;
  tableManagerOpen: boolean;
  theme: ThemeMode;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  login: (token: string, user: StaffUser) => void;
  logout: () => void;
  setCurrentUser: (user: StaffUser) => void;
  syncOwnProfile: (fresh: { id: string; name: string; avatarUrl?: string | null }) => void;
  setActiveView: (view: 'pos' | 'waiter' | 'kds' | 'inventory' | 'analytics') => void;
  setOrderType: (type: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY') => void;
  setSelectedTable: (table: string) => void;
  setCustomerName: (name: string) => void;
  setTableManagerOpen: (open: boolean) => void;

  // POS Cart Actions
  addToCart: (item: {
    id: string;
    name: string;
    price: number;
    imageUrl?: string;
    isDirectSale?: boolean;
    quantity?: number;
    specialInstructions?: string;
    selectedAddonIds?: string[];
    selectedAddons?: any[];
  }) => void;
  removeFromCart: (menuItemId: string) => void;
  updateQuantity: (menuItemId: string, delta: number) => void;
  setItemTip: (menuItemId: string, tip: number) => void;
  setItemNotes: (menuItemId: string, notes: string) => void;
  clearCart: () => void;

  // Waiter Pad Cart Actions
  addToWaiterCart: (item: {
    id: string;
    name: string;
    price: number;
    imageUrl?: string;
    quantity?: number;
    specialInstructions?: string;
    selectedAddonIds?: string[];
    selectedAddons?: any[];
  }) => void;
  updateWaiterQuantity: (menuItemId: string, delta: number) => void;
  setWaiterItemTip: (menuItemId: string, tip: number) => void;
  setWaiterTable: (table: string) => void;
  setWaiterCustomerName: (name: string) => void;
  setWaiterSpecialNotes: (notes: string) => void;
  setWaiterCart: (cart: CartItem[]) => void;
  clearWaiterCart: () => void;
  setWaiterSlipsCount: (count: number) => void;
}

export const useAppStore = create<AppState>((set) => ({
  currentUser: null,
  authToken: null,
  activeView: 'pos',
  orderType: 'DINE_IN',
  selectedTable: '',
  customerName: 'Guest',
  cart: [],
  waiterCart: [],
  waiterTable: '',
  waiterCustomerName: '',
  waiterSpecialNotes: '',
  waiterSlipsCount: 0,
  tableManagerOpen: false,
  theme: 'light',
  setTableManagerOpen: (open) => set({ tableManagerOpen: open }),
  setTheme: () => {
    applyTheme('light');
    set({ theme: 'light' });
  },
  toggleTheme: () => {
    applyTheme('light');
    set({ theme: 'light' });
  },

  login: (token, user) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('cafe_token', token);
      localStorage.setItem('cafe_user', JSON.stringify(user));
    }
    // Set appropriate landing page per role
    let defaultView: 'pos' | 'waiter' | 'kds' | 'barista' | 'inventory' | 'analytics' = 'pos';
    if (user.role === 'WAITER') defaultView = 'waiter';
    else if (user.role === 'BARISTA') defaultView = 'barista';
    else if (user.role === 'KITCHEN_STAFF') defaultView = 'kds';
    else if (user.role === 'HEAD_CHEF') defaultView = 'kds';
    else if (user.role === 'MAIN_STOREKEEPER' || user.role === 'KITCHEN_STOREKEEPER') defaultView = 'inventory';
    else if (user.role === 'OWNER' || user.role === 'MANAGER') defaultView = 'analytics';

    set({ currentUser: user, authToken: token, activeView: defaultView });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('cafe_token');
      localStorage.removeItem('cafe_user');
    }
    set({ currentUser: null, authToken: null, cart: [], waiterCart: [] });
  },

  setCurrentUser: (user) => set({ currentUser: user }),
  // The signed-in user is saved at sign-in; this keeps the name and photo in the top bar up to date
  syncOwnProfile: (fresh) =>
    set((state) => {
      const me = state.currentUser;
      const avatarUrl = fresh.avatarUrl || undefined;
      if (!me || me.id !== fresh.id || (me.name === fresh.name && (me.avatarUrl || undefined) === avatarUrl)) {
        return state;
      }
      const currentUser = { ...me, name: fresh.name, avatarUrl };
      try {
        localStorage.setItem('cafe_user', JSON.stringify(currentUser));
      } catch {
        // Storage full: the top bar is still right, and the next page load refreshes it again
      }
      return { currentUser };
    }),
  setActiveView: (view) => set({ activeView: view }),
  setOrderType: (type) => set({ orderType: type }),
  setSelectedTable: (table) => set({ selectedTable: table }),
  setCustomerName: (name) => set({ customerName: name }),

  addToCart: (item) =>
    set((state) => {
      const addQty = item.quantity && item.quantity > 0 ? item.quantity : 1;
      const existing = state.cart.find((c) => c.menuItemId === item.id && c.name === item.name);
      if (existing) {
        return {
          cart: state.cart.map((c) =>
            c.menuItemId === item.id && c.name === item.name ? { ...c, quantity: c.quantity + addQty } : c,
          ),
        };
      }
      return {
        cart: [
          ...state.cart,
          {
            menuItemId: item.id,
            name: item.name,
            price: item.price,
            quantity: addQty,
            imageUrl: item.imageUrl,
            isDirectSale: item.isDirectSale,
            specialInstructions: item.specialInstructions,
            selectedAddonIds: item.selectedAddonIds,
            selectedAddons: item.selectedAddons,
          },
        ],
      };
    }),

  removeFromCart: (menuItemId) =>
    set((state) => ({
      cart: state.cart.filter((c) => c.menuItemId !== menuItemId),
    })),

  updateQuantity: (menuItemId, delta) =>
    set((state) => {
      const updated = state.cart
        .map((c) => {
          if (c.menuItemId === menuItemId) {
            const newQty = c.quantity + delta;
            return newQty > 0 ? { ...c, quantity: newQty } : null;
          }
          return c;
        })
        .filter(Boolean) as CartItem[];
      return { cart: updated };
    }),

  setItemTip: (menuItemId, tip) =>
    set((state) => ({
      cart: state.cart.map((c) =>
        c.menuItemId === menuItemId ? { ...c, tip: Math.max(0, tip) } : c,
      ),
    })),

  setItemNotes: (menuItemId, notes) =>
    set((state) => ({
      cart: state.cart.map((c) =>
        c.menuItemId === menuItemId ? { ...c, specialInstructions: notes } : c,
      ),
    })),

  clearCart: () => set({ cart: [] }),

  addToWaiterCart: (item) =>
    set((state) => {
      const addQty = item.quantity && item.quantity > 0 ? item.quantity : 1;
      const existing = state.waiterCart.find((c) => c.menuItemId === item.id && c.name === item.name);
      if (existing) {
        return {
          waiterCart: state.waiterCart.map((c) =>
            c.menuItemId === item.id && c.name === item.name
              ? {
                  ...c,
                  quantity: c.quantity + addQty,
                  specialInstructions: item.specialInstructions || c.specialInstructions,
                }
              : c,
          ),
        };
      }
      return {
        waiterCart: [
          ...state.waiterCart,
          {
            menuItemId: item.id,
            name: item.name,
            price: item.price,
            quantity: addQty,
            imageUrl: item.imageUrl,
            specialInstructions: item.specialInstructions,
            selectedAddonIds: item.selectedAddonIds,
            selectedAddons: item.selectedAddons,
          },
        ],
      };
    }),

  updateWaiterQuantity: (menuItemId, delta) =>
    set((state) => {
      const updated = state.waiterCart
        .map((c) => {
          if (c.menuItemId === menuItemId) {
            const newQty = c.quantity + delta;
            return newQty > 0 ? { ...c, quantity: newQty } : null;
          }
          return c;
        })
        .filter(Boolean) as CartItem[];
      return { waiterCart: updated };
    }),

  setWaiterItemTip: (menuItemId, tip) =>
    set((state) => ({
      waiterCart: state.waiterCart.map((c) =>
        c.menuItemId === menuItemId ? { ...c, tip: Math.max(0, tip) } : c,
      ),
    })),

  setWaiterTable: (table) => set({ waiterTable: table }),
  setWaiterCustomerName: (name) => set({ waiterCustomerName: name }),
  setWaiterSpecialNotes: (notes) => set({ waiterSpecialNotes: notes }),
  setWaiterCart: (cart) => set({ waiterCart: cart }),
  clearWaiterCart: () => set({ waiterCart: [], waiterSpecialNotes: '' }),
  setWaiterSlipsCount: (count) => set({ waiterSlipsCount: count }),
}));
