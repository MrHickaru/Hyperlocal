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

const DEFAULT_USER: User = {
    id: 'demo-user-1',
    phone: '9999999999',
    role: 'BOTH',
    kycTier: 'FULL',
    customerRating: 5.0,
    workerRating: 5.0,
};

interface AuthState {
    token: string | null;
    user: User;
    isAuthenticated: boolean;
    isWorkerMode: boolean;

    // Actions
    setAuth: (token: string, user: User) => void;
    updateUser: (user: Partial<User>) => void;
    toggleMode: () => void;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set) => ({
            token: 'demo-token',
            user: DEFAULT_USER,
            isAuthenticated: true,
            isWorkerMode: false,

            setAuth: (token, user) => set({
                token,
                user,
                isAuthenticated: true,
            }),

            updateUser: (userData) => set((state) => ({
                user: { ...state.user, ...userData },
            })),

            toggleMode: () => set((state) => ({
                isWorkerMode: !state.isWorkerMode,
            })),
        }),
        {
            name: 'auth-storage-v2',
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
