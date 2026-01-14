import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface User {
    id: string;
    phone: string;
    role: 'CUSTOMER' | 'WORKER' | 'BOTH';
    kycTier: 'NONE' | 'PHONE_ONLY' | 'FULL';
    customerRating: number;
    workerRating: number;
}

interface AuthState {
    token: string | null;
    user: User | null;
    isAuthenticated: boolean;
    isWorkerMode: boolean;

    // Actions
    setAuth: (token: string, user: User) => void;
    updateUser: (user: Partial<User>) => void;
    logout: () => void;
    toggleMode: () => void;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            token: null,
            user: null,
            isAuthenticated: false,
            isWorkerMode: false,

            setAuth: (token, user) => set({
                token,
                user,
                isAuthenticated: true,
            }),

            updateUser: (userData) => set((state) => ({
                user: state.user ? { ...state.user, ...userData } : null
            })),

            logout: () => set({
                token: null,
                user: null,
                isAuthenticated: false,
                isWorkerMode: false,
            }),

            toggleMode: () => set((state) => ({
                isWorkerMode: !state.isWorkerMode,
            })),
        }),
        {
            name: 'auth-storage',
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
