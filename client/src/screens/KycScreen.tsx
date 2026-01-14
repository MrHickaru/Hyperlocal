import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { kycApi } from '../api';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/authStore';

export function KycScreen() {
    const navigation = useNavigation();
    const route = useRoute<any>();
    const queryClient = useQueryClient();
    const userId = useAuthStore((state) => state.user?.id);
    const { docType } = route.params || { docType: 'AADHAAR' };

    const [docNumber, setDocNumber] = useState('');

    const kycMutation = useMutation({
        mutationFn: kycApi.submit,
        onSuccess: () => {
            Alert.alert(
                'Submitted',
                'Your documents are being verified. This usually takes a few minutes.',
                [{ text: 'OK', onPress: () => navigation.goBack() }]
            );
            // Invalidate the KYC status query to start polling in ProfileScreen
            queryClient.invalidateQueries({ queryKey: ['kycStatus', userId] });
        },
        onError: (error: any) => {
            Alert.alert('Error', error.response?.data?.message || 'Submission failed');
        },
    });

    const isAadhaar = docType === 'AADHAAR';

    const handleVerify = () => {
        if (!docNumber || (isAadhaar && docNumber.length < 12) || (!isAadhaar && docNumber.length < 10)) {
            Alert.alert('Invalid Number', `Please enter a valid ${isAadhaar ? '12-digit Aadhaar' : '10-character PAN'} number`);
            return;
        }
        kycMutation.mutate({ documentType: docType, documentNumber: docNumber });
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.header}>
                    <View style={styles.iconContainer}>
                        <Ionicons
                            name={isAadhaar ? "card-outline" : "document-text-outline"}
                            size={60}
                            color="#00d9ff"
                        />
                    </View>
                    <Text style={styles.title}>
                        Verify your {isAadhaar ? 'Aadhaar' : 'PAN'}
                    </Text>
                    <Text style={styles.subtitle}>
                        {isAadhaar
                            ? "Full verification unlocks tasks above ₹500 and boosts your trust score."
                            : "Phone + PAN verification unlocks core worker features."}
                    </Text>
                </View>

                <View style={styles.form}>
                    <Text style={styles.label}>
                        {isAadhaar ? '12-Digit Aadhaar Number' : 'PAN Card Number'}
                    </Text>
                    <TextInput
                        style={styles.input}
                        placeholder={isAadhaar ? "0000 0000 0000" : "ABCDE1234F"}
                        placeholderTextColor="#666"
                        value={docNumber}
                        onChangeText={setDocNumber}
                        autoCapitalize={isAadhaar ? "none" : "characters"}
                        keyboardType={isAadhaar ? "number-pad" : "default"}
                        maxLength={isAadhaar ? 12 : 10}
                    />

                    <View style={styles.infoBox}>
                        <Ionicons name="shield-checkmark" size={20} color="#4caf50" />
                        <Text style={styles.infoText}>
                            Your data is encrypted and never stored in raw format. We only store a secure cryptographic hash.
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={[styles.button, kycMutation.isPending && styles.buttonDisabled]}
                        onPress={handleVerify}
                        disabled={kycMutation.isPending}
                    >
                        {kycMutation.isPending ? (
                            <ActivityIndicator color="#000" />
                        ) : (
                            <>
                                <Text style={styles.buttonText}>Start Verification</Text>
                                <Ionicons name="arrow-forward" size={20} color="#000" />
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    scrollContent: {
        padding: 24,
    },
    header: {
        alignItems: 'center',
        marginTop: 40,
        marginBottom: 40,
    },
    iconContainer: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: 'rgba(0, 217, 255, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    title: {
        color: '#fff',
        fontSize: 24,
        fontWeight: 'bold',
        textAlign: 'center',
        marginBottom: 12,
    },
    subtitle: {
        color: '#aaa',
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
        paddingHorizontal: 20,
    },
    form: {
        gap: 20,
    },
    label: {
        color: '#ccc',
        fontSize: 14,
        fontWeight: '600',
        marginBottom: -10,
    },
    input: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        color: '#fff',
        fontSize: 18,
        borderWidth: 1,
        borderColor: '#333',
        letterSpacing: 2,
    },
    infoBox: {
        flexDirection: 'row',
        backgroundColor: 'rgba(76, 175, 80, 0.1)',
        padding: 16,
        borderRadius: 12,
        alignItems: 'flex-start',
        gap: 12,
    },
    infoText: {
        color: '#aaa',
        fontSize: 12,
        flex: 1,
        lineHeight: 18,
    },
    button: {
        backgroundColor: '#00d9ff',
        borderRadius: 12,
        padding: 18,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
        marginTop: 10,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#000',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
