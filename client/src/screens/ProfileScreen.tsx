import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, ScrollView } from 'react-native';
import { useAuthStore } from '../store/authStore';

export function ProfileScreen() {
    const { user, isWorkerMode, toggleMode, logout } = useAuthStore();

    return (
        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
            <View style={styles.header}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                        {user?.phone?.slice(-2) || '👤'}
                    </Text>
                </View>
                <Text style={styles.phone}>+91 {user?.phone || 'Unknown'}</Text>
            </View>

            <View style={styles.card}>
                <View style={styles.row}>
                    <View>
                        <Text style={styles.cardTitle}>Worker Mode</Text>
                        <Text style={styles.cardSubtitle}>
                            {isWorkerMode ? 'Browse and accept nearby tasks' : 'Post tasks as a customer'}
                        </Text>
                    </View>
                    <Switch
                        value={isWorkerMode}
                        onValueChange={toggleMode}
                        trackColor={{ false: '#333', true: '#00d9ff' }}
                        thumbColor="#fff"
                    />
                </View>
            </View>

            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statValue}>⭐ {user?.customerRating?.toFixed(1) || '5.0'}</Text>
                    <Text style={styles.statLabel}>Customer Rating</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statValue}>⭐ {user?.workerRating?.toFixed(1) || '5.0'}</Text>
                    <Text style={styles.statLabel}>Worker Rating</Text>
                </View>
            </View>

            <TouchableOpacity style={styles.logoutButton} onPress={logout}>
                <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0f0f23', padding: 16 },
    header: { alignItems: 'center', marginVertical: 24 },
    avatar: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#1a1a2e',
        borderWidth: 2,
        borderColor: '#00d9ff',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatarText: { fontSize: 28, fontWeight: 'bold', color: '#00d9ff' },
    phone: { fontSize: 20, fontWeight: '600', color: '#fff' },
    card: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
    },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitle: { fontSize: 16, fontWeight: '600', color: '#fff' },
    cardSubtitle: { fontSize: 13, color: '#888', marginTop: 4 },
    statsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
    statCard: {
        flex: 1,
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
    },
    statValue: { fontSize: 20, fontWeight: 'bold', color: '#fff', marginBottom: 4 },
    statLabel: { fontSize: 12, color: '#888' },
    logoutButton: {
        backgroundColor: '#ff4757',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
    },
    logoutText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
