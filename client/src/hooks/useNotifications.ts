import { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useAuthStore } from '../store/authStore';
import api from '../api';

// Configure how notifications are handled when app is in foreground
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

/**
 * useNotifications - Handle push notification setup and token registration
 * 
 * Features:
 * - Deferred permission request (call requestPermission() when appropriate)
 * - Get Expo push token
 * - Register token with backend
 * - Listen for incoming notifications
 * 
 * Android 13+ Best Practice:
 * Don't request immediately on app launch. Call requestPermission()
 * after login or when user switches to Worker Mode for better conversion.
 */
export function useNotifications() {
    const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
    const [notification, setNotification] = useState<Notifications.Notification | null>(null);
    const [permissionStatus, setPermissionStatus] = useState<string>('undetermined');
    const notificationListener = useRef<Notifications.EventSubscription>();
    const responseListener = useRef<Notifications.EventSubscription>();
    const { isLoggedIn } = useAuthStore();

    // Setup notification channels (Android) on mount
    useEffect(() => {
        setupNotificationChannels();
    }, []);

    // Setup listeners when logged in
    useEffect(() => {
        if (!isLoggedIn) return;

        // Check if we already have permission and register token
        checkAndRegisterToken();

        // Listener for notifications received while app is foregrounded
        notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
            setNotification(notification);
            console.log('📬 Notification received:', notification);
        });

        // Listener for when user taps on a notification
        responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
            console.log('👆 Notification tapped:', response);
            const data = response.notification.request.content.data;
            handleNotificationTap(data);
        });

        return () => {
            if (notificationListener.current) {
                Notifications.removeNotificationSubscription(notificationListener.current);
            }
            if (responseListener.current) {
                Notifications.removeNotificationSubscription(responseListener.current);
            }
        };
    }, [isLoggedIn]);

    /**
     * Request notification permissions (call this after login or when switching to Worker Mode)
     * Returns true if permission granted
     */
    const requestPermission = useCallback(async (): Promise<boolean> => {
        if (!Device.isDevice) {
            console.log('⚠️ Push notifications require a physical device');
            return false;
        }

        const { status: existingStatus } = await Notifications.getPermissionsAsync();

        if (existingStatus === 'granted') {
            setPermissionStatus('granted');
            await registerToken();
            return true;
        }

        // Android 13+ will show the permission dialog here
        const { status } = await Notifications.requestPermissionsAsync();
        setPermissionStatus(status);

        if (status === 'granted') {
            await registerToken();
            return true;
        }

        console.log('⚠️ Push notification permission not granted');
        return false;
    }, []);

    const checkAndRegisterToken = async () => {
        const { status } = await Notifications.getPermissionsAsync();
        setPermissionStatus(status);

        if (status === 'granted') {
            await registerToken();
        }
    };

    const registerToken = async () => {
        try {
            const tokenResult = await Notifications.getExpoPushTokenAsync({
                projectId: 'your-project-id', // Replace with your Expo project ID
            });
            const token = tokenResult.data;
            setExpoPushToken(token);
            console.log('📱 Expo Push Token:', token);
            await registerTokenWithBackend(token);
        } catch (error) {
            console.error('Failed to get push token:', error);
        }
    };

    return {
        expoPushToken,
        notification,
        permissionStatus,
        requestPermission, // Call this to trigger the permission dialog
    };
}

/**
 * Setup Android notification channels
 */
async function setupNotificationChannels(): Promise<void> {
    if (Platform.OS !== 'android') return;

    try {
        // Default channel
        await Notifications.setNotificationChannelAsync('default', {
            name: 'Default',
            importance: Notifications.AndroidImportance.DEFAULT,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#10D7CA',
        });

        // High-priority channel for new task alerts (wakes up workers!)
        await Notifications.setNotificationChannelAsync('new_tasks', {
            name: 'New Task Alerts',
            description: 'Alerts for new tasks nearby that you can earn from',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 500, 200, 500],
            lightColor: '#00FF00',
            sound: 'default',
            enableVibrate: true,
            showBadge: true,
        });
    } catch (error) {
        console.warn('Skipping Android notification channel setup (unsupported in Expo Go):', error);
    }
}

/**
 * Send the push token to the backend for storage
 */
async function registerTokenWithBackend(token: string): Promise<void> {
    try {
        await api.post('/notifications/register-token', { token });
        console.log('✅ Push token registered with backend');
    } catch (error) {
        console.error('Failed to register push token:', error);
    }
}

/**
 * Handle navigation when user taps on a notification
 */
function handleNotificationTap(data: Record<string, unknown>): void {
    const type = data?.type as string;

    switch (type) {
        case 'TASK_ACCEPTED':
        case 'WORKER_EN_ROUTE':
        case 'WORKER_ARRIVED':
        case 'TASK_COMPLETED':
            // The app should navigate to the active task screen
            // This would typically use a navigation ref or context
            console.log(`Navigate to task screen for: ${type}`);
            break;
        case 'PAYMENT_RECEIVED':
            // Navigate to wallet/earnings
            console.log('Navigate to wallet screen');
            break;
        default:
            console.log('Unknown notification type:', type);
    }
}
