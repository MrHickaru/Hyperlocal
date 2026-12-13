import axios from 'axios';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useAuthStore } from '../store/authStore';

/**
 * Get the API URL based on environment:
 * 1. EXPO_PUBLIC_API_URL env var (for ngrok/production builds)
 * 2. Expo dev server IP (for local development)
 * 3. Fallback to localhost
 */
const getApiUrl = () => {
    // 1. Check for environment variable (Used in Standalone APK)
    const envUrl = process.env.EXPO_PUBLIC_API_URL;
    if (envUrl) {
        console.log('🌐 Using environment API URL:', envUrl);
        return envUrl;
    }

    // 2. Android Emulator Fallback (Direct to host machine)
    if (Platform.OS === 'android' && !Device.isDevice) {
        console.log('🤖 Android Emulator detected, using 10.0.2.2');
        return 'http://10.0.2.2:3000';
    }

    // 3. Expo dev mode - use local IP (For Expo Go testing)
    const debuggerHost = Constants.expoConfig?.hostUri?.split(':')[0];
    if (debuggerHost) {
        return `http://${debuggerHost}:3000`;
    }

    // 4. Default Fallback
    return 'http://localhost:3000';
};

const API_URL = getApiUrl();
console.log('🔗 API URL:', API_URL);

const api = axios.create({
    baseURL: API_URL,
    timeout: 10000,
    headers: {
        'Content-Type': 'application/json',
        // Bypass localtunnel/ngrok reminder pages that break API calls
        'bypass-tunnel-reminder': 'true',
        'ngrok-skip-browser-warning': 'true',
    },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
    const token = useAuthStore.getState().token;
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Auth APIs
export const authApi = {
    requestOtp: (phone: string) =>
        api.post('/auth/request-otp', { phone }),

    verifyOtp: (phone: string, otp: string) =>
        api.post('/auth/verify-otp', { phone, otp }),
};

// Tasks APIs
export const tasksApi = {
    getNearby: (lat: number, lng: number, radius?: number) =>
        api.get('/tasks/nearby', { params: { lat, lng, radius } }),

    getById: (id: string) => {
        const userId = useAuthStore.getState().user?.id;
        return api.get(`/tasks/${id}`, { params: { userId } });
    },

    create: (data: {
        title: string;
        description: string;
        price: number;
        pickupLat: number;
        pickupLng: number;
        dropLat?: number;
        dropLng?: number;
    }) => {
        const userId = useAuthStore.getState().user?.id;
        return api.post('/tasks', { ...data, creatorId: userId });
    },

    claim: (taskId: string) => {
        const userId = useAuthStore.getState().user?.id;
        return api.post(`/tasks/${taskId}/claim`, { workerId: userId });
    },

    start: (taskId: string, otp: string) => {
        const userId = useAuthStore.getState().user?.id;
        return api.post(`/tasks/${taskId}/start`, { workerId: userId, otp });
    },

    complete: (taskId: string, otp: string) => {
        const userId = useAuthStore.getState().user?.id;
        return api.post(`/tasks/${taskId}/complete`, { workerId: userId, otp });
    },

    getUserTasks: (role: 'creator' | 'worker') => {
        const userId = useAuthStore.getState().user?.id;
        return api.get(`/tasks/user/${userId}`, { params: { role } });
    },

    cancel: (taskId: string) => {
        const userId = useAuthStore.getState().user?.id;
        return api.post(`/tasks/${taskId}/cancel`, { creatorId: userId });
    },
};

export default api;

