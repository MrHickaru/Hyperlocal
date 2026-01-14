import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Screens
import { AuthScreen } from './src/screens/AuthScreen';
import { MapFeedScreen } from './src/screens/MapFeedScreen';
import { MyTasksScreen } from './src/screens/MyTasksScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { TaskDetailScreen } from './src/screens/TaskDetailScreen';
import { CreateTaskScreen } from './src/screens/CreateTaskScreen';
import { KycScreen } from './src/screens/KycScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { PayoutSettingsScreen } from './src/screens/PayoutSettingsScreen';

// Store
import { useAuthStore } from './src/store/authStore';

// Hooks
import { useNotifications } from './src/hooks/useNotifications';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const queryClient = new QueryClient();

// Bottom tabs for authenticated users
function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: '#1a1a2e',
          borderTopColor: '#16213e',
          // Removed height: 60 to respect Safe Area on modern Android devices
          paddingBottom: 5,
          paddingTop: 5,
        },
        tabBarActiveTintColor: '#00d9ff',
        tabBarInactiveTintColor: '#888',
        headerStyle: { backgroundColor: '#1a1a2e' },
        headerTintColor: '#fff',
      }}
    >
      <Tab.Screen
        name="MapFeed"
        component={MapFeedScreen}
        options={{
          title: 'Nearby Tasks',
          tabBarLabel: 'Explore',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="map-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="MyTasks"
        component={MyTasksScreen}
        options={{
          title: 'My Tasks',
          tabBarLabel: 'Tasks',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="list-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarLabel: 'Me',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  // Initialize push notifications (registers token when authenticated)
  useNotifications();

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <NavigationContainer>
          <Stack.Navigator
            screenOptions={{
              headerStyle: { backgroundColor: '#1a1a2e' },
              headerTintColor: '#fff',
              contentStyle: { backgroundColor: '#0f0f23' },
            }}
          >
            {!isAuthenticated ? (
              <Stack.Screen
                name="Auth"
                component={AuthScreen}
                options={{ headerShown: false }}
              />
            ) : (
              <>
                <Stack.Screen
                  name="Main"
                  component={MainTabs}
                  options={{ headerShown: false }}
                />
                <Stack.Screen
                  name="TaskDetail"
                  component={TaskDetailScreen}
                  options={{ title: 'Task Details' }}
                />
                <Stack.Screen
                  name="CreateTask"
                  component={CreateTaskScreen}
                  options={{
                    title: 'Create Task',
                    presentation: 'modal',
                  }}
                />
                <Stack.Screen
                  name="Kyc"
                  component={KycScreen}
                  options={{ title: 'Identity Verification' }}
                />
                <Stack.Screen
                  name="Wallet"
                  component={WalletScreen}
                  options={{ title: 'Wallet' }}
                />
                <Stack.Screen
                  name="PayoutSettings"
                  component={PayoutSettingsScreen}
                  options={{ title: 'Payout Settings' }}
                />
              </>
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
