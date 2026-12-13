import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { tasksApi } from '../api';
import { useAuthStore } from '../store/authStore';

interface Task {
    id: string;
    title: string;
    description: string;
    price: number;
    status: string;
    creator: {
        id: string;
        customerRating: number;
    };
    worker?: {
        id: string;
        workerRating: number;
    };
}

export function MyTasksScreen() {
    const navigation = useNavigation<any>();
    const user = useAuthStore((state) => state.user);
    const isWorkerMode = useAuthStore((state) => state.isWorkerMode);
    const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');

    const { data: tasks, isLoading, isError, refetch } = useQuery({
        queryKey: ['myTasks', user?.id, isWorkerMode],
        queryFn: async () => {
            if (!user?.id) return [];
            // Fetch tasks where user is creator (if customer mode) or worker (if worker mode)
            const role = isWorkerMode ? 'worker' : 'creator';
            const response = await tasksApi.getUserTasks(role);
            return response.data as Task[];
        },
        enabled: !!user?.id,
    });

    const filteredTasks = tasks?.filter((task) => {
        if (activeTab === 'active') {
            return ['OPEN', 'ASSIGNED', 'IN_PROGRESS'].includes(task.status);
        } else {
            return ['COMPLETED', 'EXPIRED', 'CANCELLED'].includes(task.status);
        }
    });

    const renderTask = ({ item }: { item: Task }) => (
        <TouchableOpacity
            style={styles.taskCard}
            onPress={() => navigation.navigate('TaskDetail', { taskId: item.id })}
        >
            <View style={styles.taskHeader}>
                <Text style={styles.taskPrice}>₹{item.price}</Text>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
                    <Text style={styles.statusText}>{item.status.replace('_', ' ')}</Text>
                </View>
            </View>
            <Text style={styles.taskTitle}>{item.title}</Text>
            <Text style={styles.taskDescription} numberOfLines={2}>
                {item.description}
            </Text>
        </TouchableOpacity>
    );

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'OPEN': return '#28a745';
            case 'ASSIGNED': return '#ffc107';
            case 'IN_PROGRESS': return '#17a2b8';
            case 'COMPLETED': return '#6c757d'; // Gray for completed
            default: return '#666';
        }
    };

    return (
        <View style={styles.container}>
            {/* Tabs */}
            <View style={styles.tabs}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'active' && styles.activeTab]}
                    onPress={() => setActiveTab('active')}
                >
                    <Text style={[styles.tabText, activeTab === 'active' && styles.activeTabText]}>
                        Active
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'completed' && styles.activeTab]}
                    onPress={() => setActiveTab('completed')}
                >
                    <Text style={[styles.tabText, activeTab === 'completed' && styles.activeTabText]}>
                        Completed
                    </Text>
                </TouchableOpacity>
            </View>

            {/* List */}
            <FlatList
                data={filteredTasks || []}
                renderItem={renderTask}
                keyExtractor={(item) => item.id}
                refreshControl={
                    <RefreshControl refreshing={isLoading} onRefresh={() => { refetch(); }} tintColor="#00d9ff" />
                }
                ListEmptyComponent={
                    <View style={styles.empty}>
                        {isLoading ? (
                            <ActivityIndicator size="large" color="#00d9ff" />
                        ) : isError ? (
                            <View style={{ alignItems: 'center' }}>
                                <Text style={styles.errorText}>Failed to load tasks</Text>
                                <TouchableOpacity onPress={() => refetch()} style={styles.retryButton}>
                                    <Text style={styles.retryText}>Retry</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={{ alignItems: 'center' }}>
                                <Text style={{ fontSize: 40, marginBottom: 10 }}>
                                    {activeTab === 'active' ? '📭' : '✅'}
                                </Text>
                                <Text style={styles.emptyText}>
                                    No {activeTab} tasks found.
                                </Text>
                                {activeTab === 'active' && !isWorkerMode && (
                                    <Text style={styles.subEmptyText}>
                                        Create a task to get started!
                                    </Text>
                                )}
                            </View>
                        )}
                    </View>
                }
                contentContainerStyle={{ padding: 16, paddingBottom: 40, flexGrow: 1 }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    tabs: {
        flexDirection: 'row',
        padding: 16,
        gap: 12,
    },
    tab: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    activeTab: {
        borderBottomColor: '#00d9ff',
    },
    tabText: {
        color: '#888',
        fontWeight: '600',
    },
    activeTabText: {
        color: '#fff',
    },
    taskCard: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderLeftWidth: 4,
        borderLeftColor: '#00d9ff',
    },
    taskHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    taskPrice: {
        color: '#00d9ff',
        fontSize: 20,
        fontWeight: 'bold',
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 4,
    },
    statusText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: 'bold',
    },
    taskTitle: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 4,
    },
    taskDescription: {
        color: '#888',
        fontSize: 14,
    },
    empty: {
        padding: 40,
        alignItems: 'center',
    },
    emptyText: {
        color: '#666',
        marginTop: 10,
        fontSize: 16,
    },
    subEmptyText: {
        color: '#444',
        fontSize: 14,
        marginTop: 4,
    },
    errorText: {
        color: '#ff4444',
        marginBottom: 10,
    },
    retryButton: {
        padding: 10,
        backgroundColor: '#1a1a2e',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#00d9ff',
    },
    retryText: {
        color: '#00d9ff',
    },
});
