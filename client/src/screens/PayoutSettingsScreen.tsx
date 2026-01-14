import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settlementsApi } from '../api';
import { Ionicons } from '@expo/vector-icons';

export function PayoutSettingsScreen() {
    const navigation = useNavigation();
    const queryClient = useQueryClient();

    const [payoutMethod, setPayoutMethod] = useState<'BANK' | 'UPI'>('BANK');
    const [accountHolderName, setAccountHolderName] = useState('');
    const [ifscCode, setIfscCode] = useState('');
    const [accountNumber, setAccountNumber] = useState('');
    const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
    const [vpa, setVpa] = useState('');

    // Check current linking status
    const { data: status, isLoading: statusLoading } = useQuery({
        queryKey: ['settlementStatus'],
        queryFn: () => settlementsApi.getStatus().then(res => res.data),
    });

    const linkMutation = useMutation({
        mutationFn: () => {
            if (payoutMethod === 'BANK') {
                return settlementsApi.linkAccount({
                    accountHolderName,
                    ifscCode: ifscCode.toUpperCase(),
                    accountNumber,
                    confirmAccountNumber,
                });
            } else {
                return settlementsApi.linkUpi({
                    accountHolderName,
                    vpa: vpa.toLowerCase(),
                });
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['settlementStatus'] });
            Alert.alert('Success! 🎉', `Your ${payoutMethod === 'BANK' ? 'bank account' : 'Paytm / UPI'} has been linked. You can now receive payouts.`);
            navigation.goBack();
        },
        onError: (error: any) => {
            Alert.alert('Error', error.response?.data?.message || 'Failed to link account');
        },
    });

    const handleSubmit = () => {
        if (!accountHolderName.trim()) {
            Alert.alert('Error', 'Please enter account holder name');
            return;
        }

        if (payoutMethod === 'BANK') {
            if (!ifscCode.trim() || ifscCode.length !== 11) {
                Alert.alert('Error', 'Please enter a valid 11-character IFSC code');
                return;
            }
            if (!accountNumber.trim() || accountNumber.length < 9) {
                Alert.alert('Error', 'Please enter a valid account number');
                return;
            }
            if (accountNumber !== confirmAccountNumber) {
                Alert.alert('Error', 'Account numbers do not match');
                return;
            }
        } else {
            if (!vpa.trim() || !vpa.includes('@')) {
                Alert.alert('Error', 'Please enter a valid UPI ID (e.g. user@paytm)');
                return;
            }
        }

        linkMutation.mutate();
    };

    if (statusLoading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#00d9ff" />
            </View>
        );
    }

    // Already linked
    if (status?.linked) {
        return (
            <View style={styles.container}>
                <View style={styles.successCard}>
                    <Ionicons name="checkmark-circle" size={64} color="#28a745" />
                    <Text style={styles.successTitle}>Payout Method Linked</Text>
                    <Text style={styles.successText}>
                        Your earnings will be automatically transferred to your linked account.
                    </Text>
                    <View style={styles.statusBadge}>
                        <Text style={styles.statusText}>
                            {status.verified ? '✓ Verified & Active' : '⏳ Pending Verification'}
                        </Text>
                    </View>
                </View>
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <Ionicons name="wallet-outline" size={48} color="#00d9ff" />
                    <Text style={styles.title}>Payout Settings</Text>
                    <Text style={styles.subtitle}>
                        Choose how you want to receive your earnings
                    </Text>
                </View>

                {/* Tab Switcher */}
                <View style={styles.tabContainer}>
                    <TouchableOpacity
                        style={[styles.tab, payoutMethod === 'BANK' && styles.activeTab]}
                        onPress={() => setPayoutMethod('BANK')}
                    >
                        <Text style={[styles.tabText, payoutMethod === 'BANK' && styles.activeTabText]}>Bank Transfer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, payoutMethod === 'UPI' && styles.activeTab]}
                        onPress={() => setPayoutMethod('UPI')}
                    >
                        <Text style={[styles.tabText, payoutMethod === 'UPI' && styles.activeTabText]}>Paytm / UPI</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.formSection}>
                    <Text style={styles.label}>Account Holder Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="As per legal records"
                        placeholderTextColor="#666"
                        value={accountHolderName}
                        onChangeText={setAccountHolderName}
                        autoCapitalize="words"
                    />
                </View>

                {payoutMethod === 'BANK' ? (
                    <>
                        <View style={styles.formSection}>
                            <Text style={styles.label}>IFSC Code</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g., SBIN0001234"
                                placeholderTextColor="#666"
                                value={ifscCode}
                                onChangeText={setIfscCode}
                                autoCapitalize="characters"
                                maxLength={11}
                            />
                        </View>

                        <View style={styles.formSection}>
                            <Text style={styles.label}>Account Number</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter account number"
                                placeholderTextColor="#666"
                                value={accountNumber}
                                onChangeText={setAccountNumber}
                                keyboardType="number-pad"
                                secureTextEntry
                            />
                        </View>

                        <View style={styles.formSection}>
                            <Text style={styles.label}>Confirm Account Number</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Re-enter account number"
                                placeholderTextColor="#666"
                                value={confirmAccountNumber}
                                onChangeText={setConfirmAccountNumber}
                                keyboardType="number-pad"
                            />
                        </View>
                    </>
                ) : (
                    <View style={styles.formSection}>
                        <Text style={styles.label}>UPI ID / Paytm Handle</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g., 9876543210@paytm"
                            placeholderTextColor="#666"
                            value={vpa}
                            onChangeText={setVpa}
                            autoCapitalize="none"
                        />
                        <Text style={styles.hintText}>Support: @paytm, @ybl, @apl, etc.</Text>
                    </View>
                )}

                <TouchableOpacity
                    style={[styles.submitButton, linkMutation.isPending && styles.submitDisabled]}
                    onPress={handleSubmit}
                    disabled={linkMutation.isPending}
                >
                    {linkMutation.isPending ? (
                        <ActivityIndicator color="#000" />
                    ) : (
                        <Text style={styles.submitText}>Link {payoutMethod === 'BANK' ? 'Bank Account' : 'Paytm / UPI'}</Text>
                    )}
                </TouchableOpacity>

                <Text style={styles.disclaimer}>
                    🔒 Your details are securely encrypted and processed via Razorpay.
                    Platform fees (10%) will be deducted before transfer.
                </Text>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}


const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#0f0f23',
        justifyContent: 'center',
        alignItems: 'center',
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    header: {
        alignItems: 'center',
        marginBottom: 32,
    },
    title: {
        color: '#fff',
        fontSize: 24,
        fontWeight: 'bold',
        marginTop: 16,
    },
    subtitle: {
        color: '#888',
        fontSize: 14,
        textAlign: 'center',
        marginTop: 8,
    },
    tabContainer: {
        flexDirection: 'row',
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 4,
        marginBottom: 24,
    },
    tab: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 8,
    },
    activeTab: {
        backgroundColor: '#00d9ff',
    },
    tabText: {
        color: '#888',
        fontSize: 14,
        fontWeight: '600',
    },
    activeTabText: {
        color: '#000',
    },
    formSection: {
        marginBottom: 20,
    },
    label: {
        color: '#fff',
        fontSize: 14,
        marginBottom: 8,
        fontWeight: '500',
    },
    input: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        color: '#fff',
        fontSize: 16,
        borderWidth: 1,
        borderColor: '#333',
    },
    hintText: {
        color: '#666',
        fontSize: 12,
        marginTop: 8,
        fontStyle: 'italic',
    },
    submitButton: {
        backgroundColor: '#00d9ff',
        borderRadius: 12,
        padding: 18,
        alignItems: 'center',
        marginTop: 16,
    },
    submitDisabled: {
        opacity: 0.6,
    },
    submitText: {
        color: '#000',
        fontSize: 18,
        fontWeight: 'bold',
    },
    disclaimer: {
        color: '#666',
        fontSize: 12,
        textAlign: 'center',
        marginTop: 20,
        lineHeight: 18,
    },
    successCard: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    successTitle: {
        color: '#fff',
        fontSize: 24,
        fontWeight: 'bold',
        marginTop: 16,
    },
    successText: {
        color: '#888',
        fontSize: 14,
        textAlign: 'center',
        marginTop: 12,
        lineHeight: 20,
    },
    statusBadge: {
        backgroundColor: '#1a1a2e',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        marginTop: 20,
        borderWidth: 1,
        borderColor: '#28a745',
    },
    statusText: {
        color: '#28a745',
        fontSize: 14,
        fontWeight: '600',
    },
});
