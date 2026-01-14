import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    TextInput,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tasksApi } from '../api';
import { useAuthStore } from '../store/authStore';

export function TaskDetailScreen() {
    const route = useRoute<any>();
    const navigation = useNavigation();
    const queryClient = useQueryClient();
    const { taskId } = route.params;

    const user = useAuthStore((state) => state.user);
    const isWorkerMode = useAuthStore((state) => state.isWorkerMode);

    const [otp, setOtp] = useState('');

    const { data: task, isLoading } = useQuery({
        queryKey: ['task', taskId],
        queryFn: async () => {
            const response = await tasksApi.getById(taskId);
            return response.data;
        },
    });

    const claimMutation = useMutation({
        mutationFn: () => tasksApi.claim(taskId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['task', taskId] });
            Alert.alert('Success', 'Task claimed! Head to pickup location.');
        },
        onError: (error: any) => {
            Alert.alert('Error', error.response?.data?.message || 'Failed to claim task');
        },
    });

    const startMutation = useMutation({
        mutationFn: (otpCode: string) => tasksApi.start(taskId, otpCode),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['task', taskId] });
            setOtp('');
            Alert.alert('Started', 'Task started! Complete and enter end OTP.');
        },
        onError: (error: any) => {
            Alert.alert('Error', error.response?.data?.message || 'Invalid OTP');
        },
    });

    const completeMutation = useMutation({
        mutationFn: (otpCode: string) => tasksApi.complete(taskId, otpCode),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['task', taskId] });
            setOtp('');
            Alert.alert('Completed', 'Task completed! Payment will be credited.');
            navigation.goBack();
        },
        onError: (error: any) => {
            Alert.alert('Error', error.response?.data?.message || 'Invalid OTP');
        },
    });

    const cancelMutation = useMutation({
        mutationFn: () => tasksApi.cancel(taskId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['task', taskId] });
            queryClient.invalidateQueries({ queryKey: ['nearbyTasks'] });
            Alert.alert('Cancelled', 'Task cancelled. Funds have been released.');
            navigation.goBack();
        },
        onError: (error: any) => {
            Alert.alert('Error', error.response?.data?.message || 'Failed to cancel task');
        },
    });

    if (isLoading) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator size="large" color="#00d9ff" />
            </View>
        );
    }

    if (!task) {
        return (
            <View style={styles.loading}>
                <Text style={styles.errorText}>Task not found</Text>
            </View>
        );
    }

    const isCreator = task.creatorId === user?.id;
    const isAssignedWorker = task.workerId === user?.id;

    const canClaim = isWorkerMode && task.status === 'OPEN' && !isCreator;
    const canStart = isAssignedWorker && task.status === 'ASSIGNED';
    const canComplete = isAssignedWorker && task.status === 'IN_PROGRESS';

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={{ paddingBottom: 40 }}
        >
            {/* Status Banner */}
            <View style={[styles.statusBanner, { backgroundColor: getStatusColor(task.status) }]}>
                <Text style={styles.statusText}>{task.status.replace('_', ' ')}</Text>
            </View>

            {/* Task Info */}
            <View style={styles.section}>
                <Text style={styles.price}>₹{task.price}</Text>
                <Text style={styles.title}>{task.title}</Text>
                <Text style={styles.description}>{task.description}</Text>
            </View>

            {/* Location Info */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Locations</Text>
                <View style={styles.locationRow}>
                    <Text style={styles.locationLabel}>📍 Pickup</Text>
                    <Text style={styles.locationValue}>
                        {task.pickupLat.toFixed(4)}, {task.pickupLng.toFixed(4)}
                    </Text>
                </View>
                {task.dropLat && (
                    <View style={styles.locationRow}>
                        <Text style={styles.locationLabel}>🏁 Drop</Text>
                        <Text style={styles.locationValue}>
                            {task.dropLat.toFixed(4)}, {task.dropLng.toFixed(4)}
                        </Text>
                    </View>
                )}
            </View>

            {/* OTP Display for Creator */}
            {isCreator && task.status !== 'OPEN' && (
                <View style={styles.otpSection}>
                    <Text style={styles.sectionTitle}>OTP Codes (Share with Worker)</Text>
                    <View style={styles.otpBox}>
                        <Text style={styles.otpLabel}>Start OTP</Text>
                        <Text style={styles.otpCode}>{task.otpStart || '****'}</Text>
                    </View>
                    {task.status === 'IN_PROGRESS' && (
                        <View style={styles.otpBox}>
                            <Text style={styles.otpLabel}>End OTP</Text>
                            <Text style={styles.otpCode}>{task.otpEnd || '****'}</Text>
                        </View>
                    )}
                </View>
            )}

            {/* Action Buttons */}
            <View style={styles.actions}>
                {canClaim && (
                    <TouchableOpacity
                        style={styles.primaryButton}
                        onPress={() => claimMutation.mutate()}
                        disabled={claimMutation.isPending}
                    >
                        {claimMutation.isPending ? (
                            <ActivityIndicator color="#000" />
                        ) : (
                            <Text style={styles.primaryButtonText}>Accept Task</Text>
                        )}
                    </TouchableOpacity>
                )}

                {canStart && (
                    <View style={styles.otpAction}>
                        <TextInput
                            style={styles.otpInput}
                            placeholder="Enter Start OTP"
                            placeholderTextColor="#666"
                            value={otp}
                            onChangeText={setOtp}
                            keyboardType="number-pad"
                            maxLength={4}
                        />
                        <TouchableOpacity
                            style={styles.primaryButton}
                            onPress={() => startMutation.mutate(otp)}
                            disabled={startMutation.isPending || otp.length < 4}
                        >
                            {startMutation.isPending ? (
                                <ActivityIndicator color="#000" />
                            ) : (
                                <Text style={styles.primaryButtonText}>Start Task</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}

                {canComplete && (
                    <View style={styles.otpAction}>
                        <TextInput
                            style={styles.otpInput}
                            placeholder="Enter End OTP"
                            placeholderTextColor="#666"
                            value={otp}
                            onChangeText={setOtp}
                            keyboardType="number-pad"
                            maxLength={4}
                        />
                        <TouchableOpacity
                            style={styles.primaryButton}
                            onPress={() => completeMutation.mutate(otp)}
                            disabled={completeMutation.isPending || otp.length < 4}
                        >
                            {completeMutation.isPending ? (
                                <ActivityIndicator color="#000" />
                            ) : (
                                <Text style={styles.primaryButtonText}>Complete Task</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}

                {/* Cancel Button - only for creator when OPEN or ASSIGNED */}
                {isCreator && (task.status === 'OPEN' || task.status === 'ASSIGNED') && (
                    <TouchableOpacity
                        style={styles.cancelButton}
                        onPress={() => {
                            Alert.alert(
                                'Cancel Task',
                                'Are you sure you want to cancel this task? Held funds will be released.',
                                [
                                    { text: 'No', style: 'cancel' },
                                    { text: 'Yes, Cancel', style: 'destructive', onPress: () => cancelMutation.mutate() },
                                ]
                            );
                        }}
                        disabled={cancelMutation.isPending}
                    >
                        {cancelMutation.isPending ? (
                            <ActivityIndicator color="#dc3545" />
                        ) : (
                            <Text style={styles.cancelButtonText}>Cancel Task</Text>
                        )}
                    </TouchableOpacity>
                )}
            </View>
        </ScrollView>
    );
}

function getStatusColor(status: string): string {
    const colors: Record<string, string> = {
        OPEN: '#00d9ff',
        ASSIGNED: '#ffc107',
        IN_PROGRESS: '#17a2b8',
        COMPLETED: '#28a745',
        CANCELLED: '#dc3545',
    };
    return colors[status] || '#666';
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    loading: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#0f0f23',
    },
    errorText: {
        color: '#dc3545',
        fontSize: 16,
    },
    statusBanner: {
        padding: 12,
        alignItems: 'center',
    },
    statusText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 14,
    },
    section: {
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a2e',
    },
    sectionTitle: {
        color: '#888',
        fontSize: 12,
        textTransform: 'uppercase',
        marginBottom: 12,
    },
    price: {
        color: '#00d9ff',
        fontSize: 36,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    title: {
        color: '#fff',
        fontSize: 24,
        fontWeight: '600',
        marginBottom: 8,
    },
    description: {
        color: '#aaa',
        fontSize: 16,
        lineHeight: 24,
    },
    locationRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 8,
    },
    locationLabel: {
        color: '#fff',
        fontSize: 16,
    },
    locationValue: {
        color: '#888',
        fontSize: 14,
    },
    otpSection: {
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a2e',
    },
    otpBox: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        alignItems: 'center',
    },
    otpLabel: {
        color: '#888',
        fontSize: 12,
        marginBottom: 8,
    },
    otpCode: {
        color: '#00d9ff',
        fontSize: 32,
        fontWeight: 'bold',
        letterSpacing: 8,
    },
    actions: {
        padding: 16,
    },
    otpAction: {
        gap: 12,
    },
    otpInput: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        color: '#fff',
        fontSize: 24,
        textAlign: 'center',
        letterSpacing: 8,
    },
    primaryButton: {
        backgroundColor: '#00d9ff',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
    },
    primaryButtonText: {
        color: '#000',
        fontSize: 18,
        fontWeight: 'bold',
    },
    cancelButton: {
        backgroundColor: 'transparent',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#dc3545',
        padding: 16,
        alignItems: 'center',
        marginTop: 16,
    },
    cancelButtonText: {
        color: '#dc3545',
        fontSize: 16,
        fontWeight: '600',
    },
});
