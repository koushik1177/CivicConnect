import { create } from 'zustand';
import api from '@/lib/api';

export interface User {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: 'citizen' | 'admin' | 'department';
  department?: string | null;
}

interface AuthState {
  user: User | null;
  login: (user: User, _token?: string) => void;
  logout: () => Promise<void>;
  setInitialState: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  login: (user) => {
    const normalizedUser = {
      ...user,
      id: user.id || user._id || '',
      role: (user.role?.toLowerCase() || 'citizen') as User['role'],
    };

    if (typeof window !== 'undefined') {
      localStorage.setItem('user', JSON.stringify(normalizedUser));
    }
    set({ user: normalizedUser });
  },
  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local state even if network call fails
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
    }
    set({ user: null });
  },
  setInitialState: () => {
    if (typeof window !== 'undefined') {
      // Clean up any legacy token stored in localStorage
      localStorage.removeItem('token');
      try {
        const userStr = localStorage.getItem('user');
        if (userStr && userStr !== 'undefined') {
          const storedUser = JSON.parse(userStr);
          const normalizedUser: User = {
            ...storedUser,
            id: storedUser.id || storedUser._id || '',
            role: (storedUser.role?.toLowerCase() || 'citizen') as User['role'],
          };
          set({ user: normalizedUser });
        }
      } catch (error) {
        localStorage.removeItem('user');
        set({ user: null });
        console.error('Failed to parse user session', error);
      }
    }
  },
}));
