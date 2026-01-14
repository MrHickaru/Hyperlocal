import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch, RefreshControl, Alert } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { kycApi } from '../api';

export function ProfileScreen() {
    const navigation = useNavigation<any>();
    const user = useAuthStore((state) => state.user);
    const isWorkerMode = useAuthStore((state) => state.isWorkerMode);
    const logout = useAuthStore((state) => state.logout);
    const toggleMode = useAuthStore((state) => state.toggleMode);
    const updateUser = useAuthStore((state) => state.updateUser);

    // Fetch live KYC status
    const { data: kycData, isLoading: kycLoading, refetch } = useQuery({
        queryKey: ['kycStatus', user?.id],
        queryFn: () => kycApi.getStatus().then(res => res.data),
        refetchInterval: (data: any) => data?.overallStatus === 'PENDING' ? 3000 : false, // Poll if pending
    });

    // Update local store if tier changed on backend
    useEffect(() => {
        if (kycData?.kycTier && kycData.kycTier !== user?.kycTier) {
            updateUser({ kycTier: kycData.kycTier });
        }
    }, [kycData?.kycTier]);

    const kycStatus = {
        NONE: { label: 'Not Verified', color: '#dc3545' },
        PHONE_ONLY: { label: 'Phone Verified', color: '#ffc107' },
        FULL: { label: 'Fully Verified', color: '#28a745' },
    };

    const currentKyc = kycStatus[user?.kycTier || 'NONE'];

    const handleKycPress = (docType: 'AADHAAR' | 'PAN') => {
        // Prevent clicking if that specific document is already verified or if overall is pending
        if (docType === 'AADHAAR' && kycData?.aadhaarVerified) return;
        if (docType === 'PAN' && kycData?.panVerified) return;

        if (kycData?.overallStatus === 'PENDING') {
            Alert.alert('Pending', 'Your document is already being verified. Please wait a moment.');
            return;
        }
        navigation.navigate('Kyc', { docType });
    };

    const isAadhaarPending = kycData?.overallStatus === 'PENDING' && !kycData?.aadhaarVerified;
    const isPanPending = kycData?.overallStatus === 'PENDING' && !kycData?.panVerified;

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={{ paddingBottom: 40 }}
            refreshControl={
                <RefreshControl refreshing={kycLoading} onRefresh={refetch} tintColor="#00d9ff" />
            }
        >
            {/* Profile Header */}
            <View style={styles.header}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                        {user?.phone?.slice(-2) || '👤'}
                    </Text>
                </View>
                <Text style={styles.phone}>+91 {user?.phone || 'Unknown'}</Text>
                <View style={[styles.kycBadge, { backgroundColor: currentKyc.color }]}>
                    <Text style={styles.kycText}>{currentKyc.label}</Text>
                </View>
                {kycData?.overallStatus === 'PENDING' && (
                    <Text style={styles.pendingHint}>Verification in progress...</Text>
                )}
            </View>

            {/* Stats */}
            <View style={styles.statsRow}>
                <View style={styles.stat}>
                    <Text style={styles.statValue}>
                        ★ {(isWorkerMode ? user?.workerRating : user?.customerRating)?.toFixed(1) || '5.0'}
                    </Text>
                    <Text style={styles.statLabel}>
                        {isWorkerMode ? 'Worker Rating' : 'Customer Rating'}
                    </Text>
                </View>
                <View style={styles.stat}>
                    <Text style={styles.statValue}>0</Text>
                    <Text style={styles.statLabel}>Tasks Done</Text>
                </View>
                <View style={styles.stat}>
                    <Text style={styles.statValue}>₹0</Text>
                    <Text style={styles.statLabel}>Earned</Text>
                </View>
            </View>

            {/* Mode Toggle */}
            <View style={styles.section}>
                <View style={styles.settingRow}>
                    <View>
                        <Text style={styles.settingLabel}>Worker Mode</Text>
                        <Text style={styles.settingHint}>Enable to accept tasks from others</Text>
                    </View>
                    <Switch
                        value={isWorkerMode}
                        onValueChange={toggleMode}
                        trackColor={{ false: '#333', true: '#00d9ff' }}
                        thumbColor="#fff"
                    />
                </View>
            </View>

            {/* KYC Section */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Verification</Text>
                <TouchableOpacity style={styles.menuItem}>
                    <Text style={styles.menuText}>📱 Phone</Text>
                    <Text style={styles.menuStatus}>✓ Verified</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.menuItem}
                    onPress={() => handleKycPress('AADHAAR')}
                >
                    <Text style={styles.menuText}>🆔 Aadhaar</Text>
                    <Text style={[
                        styles.menuStatus,
                        { color: kycData?.aadhaarVerified ? '#28a745' : '#ffc107' }
                    ]}>
                        {kycData?.aadhaarVerified ? '✓ Verified' : isAadhaarPending ? 'Pending' : 'Verify →'}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.menuItem}
                    onPress={() => handleKycPress('PAN')}
                >
                    <Text style={styles.menuText}>💳 PAN</Text>
                    <Text style={[
                        styles.menuStatus,
                        { color: kycData?.panVerified ? '#28a745' : '#ffc107' }
                    ]}>
                        {kycData?.panVerified ? '✓ Verified' : isPanPending ? 'Pending' : 'Verify →'}
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Settings */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Settings</Text>
                <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Wallet')}>
                    <Text style={styles.menuText}>💰 Wallet & Earnings</Text>
                    <Text style={styles.menuArrow}>→</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('PayoutSettings')}>
                    <Text style={styles.menuText}>🏦 Payout Settings</Text>
                    <Text style={styles.menuArrow}>→</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.menuItem}>
                    <Text style={styles.menuText}>🛡️ Safety Settings</Text>
                    <Text style={styles.menuArrow}>→</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.menuItem}>
                    <Text style={styles.menuText}>❓ Help & Support</Text>
                    <Text style={styles.menuArrow}>→</Text>
                </TouchableOpacity>
            </View>

            {/* Logout */}
            <TouchableOpacity style={styles.logoutButton} onPress={logout}>
                <Text style={styles.logoutText}>Logout</Text>
            </TouchableOpacity>

            <View style={styles.footer}>
                <Text style={styles.version}>v1.0.0 (MVP)</Text>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    header: {
        alignItems: 'center',
        padding: 24,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a2e',
    },
    avatar: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#00d9ff',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatarText: {
        fontSize: 32,
        color: '#000',
        fontWeight: 'bold',
    },
    phone: {
        color: '#fff',
        fontSize: 20,
        fontWeight: '600',
        marginBottom: 8,
    },
    kycBadge: {
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
    },
    kycText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '600',
    },
    pendingHint: {
        color: '#ffc107',
        fontSize: 12,
        marginTop: 8,
        fontStyle: 'italic',
    },
    statsRow: {
        flexDirection: 'row',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a2e',
    },
    stat: {
        flex: 1,
        alignItems: 'center',
    },
    statValue: {
        color: '#00d9ff',
        fontSize: 20,
        fontWeight: 'bold',
    },
    statLabel: {
        color: '#666',
        fontSize: 12,
        marginTop: 4,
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
    settingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    settingLabel: {
        color: '#fff',
        fontSize: 16,
    },
    settingHint: {
        color: '#666',
        fontSize: 12,
        marginTop: 2,
    },
    menuItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
    },
    menuText: {
        color: '#fff',
        fontSize: 16,
    },
    menuStatus: {
        color: '#28a745',
        fontSize: 14,
    },
    menuArrow: {
        color: '#666',
        fontSize: 18,
    },
    logoutButton: {
        margin: 16,
        padding: 16,
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#dc3545',
    },
    logoutText: {
        color: '#dc3545',
        fontSize: 16,
        fontWeight: '600',
    },
    footer: {
        padding: 24,
        alignItems: 'center',
    },
    version: {
        color: '#444',
        fontSize: 12,
    },
});
