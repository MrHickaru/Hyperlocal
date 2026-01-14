import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { walletApi } from '../api';
import { Ionicons } from '@expo/vector-icons';

interface WalletBalance {
    balance: number;
    blockedBalance: number;
    availableBalance: number;
}

interface Transaction {
    id: string;
    type: 'CREDIT' | 'DEBIT' | 'HOLD' | 'RELEASE' | 'REFUND';
    amount: number;
    description: string | null;
    createdAt: string;
    task: { id: string; title: string; status: string } | null;
}

export function WalletScreen() {
    const insets = useSafeAreaInsets();

    const { data: balanceData, isLoading: balanceLoading, refetch: refetchBalance } = useQuery({
        queryKey: ['walletBalance'],
        queryFn: async () => {
            const res = await walletApi.getBalance();
            return res.data as WalletBalance;
        },
    });

    const { data: txData, isLoading: txLoading, refetch: refetchTx } = useQuery({
        queryKey: ['walletTransactions'],
        queryFn: async () => {
            const res = await walletApi.getTransactions(50);
            return res.data as { transactions: Transaction[]; total: number };
        },
    });

    const onRefresh = () => {
        refetchBalance();
        refetchTx();
    };

    const getTransactionIcon = (type: string) => {
        switch (type) {
            case 'CREDIT': return { icon: 'arrow-down-circle', color: '#28a745' };
            case 'DEBIT': return { icon: 'arrow-up-circle', color: '#dc3545' };
            case 'HOLD': return { icon: 'lock-closed', color: '#ffc107' };
            case 'RELEASE': return { icon: 'lock-open', color: '#17a2b8' };
            case 'REFUND': return { icon: 'refresh-circle', color: '#6c757d' };
            default: return { icon: 'ellipse', color: '#666' };
        }
    };

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr);
        return date.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <Text style={styles.header}>💰 Wallet</Text>

            {/* Balance Card */}
            <View style={styles.balanceCard}>
                {balanceLoading ? (
                    <ActivityIndicator size="large" color="#00d9ff" />
                ) : (
                    <>
                        <Text style={styles.balanceLabel}>Available Balance</Text>
                        <Text style={styles.balanceAmount}>
                            ₹{balanceData?.availableBalance?.toFixed(2) || '0.00'}
                        </Text>
                        {(balanceData?.blockedBalance ?? 0) > 0 && (
                            <View style={styles.blockedRow}>
                                <Ionicons name="lock-closed" size={14} color="#ffc107" />
                                <Text style={styles.blockedText}>
                                    ₹{balanceData?.blockedBalance?.toFixed(2)} held for active tasks
                                </Text>
                            </View>
                        )}
                    </>
                )}
            </View>

            {/* Transaction History */}
            <Text style={styles.sectionTitle}>Recent Transactions</Text>

            <ScrollView
                style={styles.txList}
                refreshControl={
                    <RefreshControl
                        refreshing={balanceLoading || txLoading}
                        onRefresh={onRefresh}
                        tintColor="#00d9ff"
                    />
                }
            >
                {txLoading ? (
                    <ActivityIndicator size="small" color="#00d9ff" style={{ marginTop: 20 }} />
                ) : txData?.transactions?.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Ionicons name="receipt-outline" size={48} color="#444" />
                        <Text style={styles.emptyText}>No transactions yet</Text>
                        <Text style={styles.emptySubtext}>
                            Complete tasks to earn money!
                        </Text>
                    </View>
                ) : (
                    txData?.transactions?.map((tx) => {
                        const { icon, color } = getTransactionIcon(tx.type);
                        const isPositive = tx.type === 'CREDIT' || tx.type === 'RELEASE' || tx.type === 'REFUND';

                        return (
                            <View key={tx.id} style={styles.txItem}>
                                <View style={[styles.txIcon, { backgroundColor: `${color}20` }]}>
                                    <Ionicons name={icon as any} size={24} color={color} />
                                </View>
                                <View style={styles.txDetails}>
                                    <Text style={styles.txType}>
                                        {tx.type.charAt(0) + tx.type.slice(1).toLowerCase()}
                                    </Text>
                                    <Text style={styles.txDesc} numberOfLines={1}>
                                        {tx.task?.title || tx.description || 'Transaction'}
                                    </Text>
                                    <Text style={styles.txDate}>{formatDate(tx.createdAt)}</Text>
                                </View>
                                <Text style={[styles.txAmount, { color: isPositive ? '#28a745' : '#dc3545' }]}>
                                    {isPositive ? '+' : '-'}₹{tx.amount.toFixed(2)}
                                </Text>
                            </View>
                        );
                    })
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    header: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#fff',
        paddingHorizontal: 20,
        paddingVertical: 16,
    },
    balanceCard: {
        backgroundColor: '#1a1a2e',
        marginHorizontal: 20,
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#00d9ff',
        shadowColor: '#00d9ff',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 8,
    },
    balanceLabel: {
        fontSize: 14,
        color: '#888',
        marginBottom: 8,
    },
    balanceAmount: {
        fontSize: 42,
        fontWeight: 'bold',
        color: '#00d9ff',
    },
    blockedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        gap: 6,
    },
    blockedText: {
        fontSize: 12,
        color: '#ffc107',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#fff',
        paddingHorizontal: 20,
        paddingTop: 24,
        paddingBottom: 12,
    },
    txList: {
        flex: 1,
        paddingHorizontal: 20,
    },
    txItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        marginBottom: 10,
    },
    txIcon: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    txDetails: {
        flex: 1,
    },
    txType: {
        fontSize: 14,
        fontWeight: '600',
        color: '#fff',
    },
    txDesc: {
        fontSize: 12,
        color: '#888',
        marginTop: 2,
    },
    txDate: {
        fontSize: 10,
        color: '#555',
        marginTop: 4,
    },
    txAmount: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    emptyState: {
        alignItems: 'center',
        paddingVertical: 40,
    },
    emptyText: {
        fontSize: 16,
        color: '#666',
        marginTop: 16,
    },
    emptySubtext: {
        fontSize: 14,
        color: '#444',
        marginTop: 4,
    },
});
