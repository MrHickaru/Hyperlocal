import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
} from 'react-native';
import { authApi } from '../api';
import { useAuthStore } from '../store/authStore';

export function AuthScreen() {
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const [step, setStep] = useState<'phone' | 'otp'>('phone');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const setAuth = useAuthStore((state) => state.setAuth);

    const handleRequestOtp = async () => {
        if (phone.length < 10) {
            setError('Enter a valid 10-digit phone number');
            return;
        }

        setLoading(true);
        setError('');

        try {
            await authApi.requestOtp(phone);
            setStep('otp');
        } catch (err: any) {
            console.error('OTP Request Error:', err);
            const apiUrl = err.config?.baseURL || 'unknown';
            const msg = err.response?.data?.message || err.message || 'Failed to send OTP';
            setError(`${msg} (Target: ${apiUrl})`);
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async () => {
        if (otp.length < 4) {
            setError('Enter a valid OTP');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await authApi.verifyOtp(phone, otp);
            if (response.data.success) {
                setAuth(response.data.token, response.data.user);
            } else {
                setError('Invalid OTP');
            }
        } catch (err: any) {
            setError(err.response?.data?.message || 'Verification failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <View style={styles.content}>
                {/* Logo/Brand */}
                <View style={styles.header}>
                    <Text style={styles.logo}>🚀</Text>
                    <Text style={styles.title}>HyperLocal</Text>
                    <Text style={styles.subtitle}>Get things done, locally</Text>
                </View>

                {/* Form */}
                <View style={styles.form}>
                    {step === 'phone' ? (
                        <>
                            <Text style={styles.label}>Enter your phone number</Text>
                            <View style={styles.phoneInput}>
                                <Text style={styles.countryCode}>+91</Text>
                                <TextInput
                                    style={[styles.input, { flex: 1 }]}
                                    placeholder="10-digit number"
                                    placeholderTextColor="#666"
                                    keyboardType="phone-pad"
                                    maxLength={10}
                                    value={phone}
                                    onChangeText={setPhone}
                                />
                            </View>
                            <TouchableOpacity
                                style={[styles.button, loading && styles.buttonDisabled]}
                                onPress={handleRequestOtp}
                                disabled={loading}
                            >
                                {loading ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <Text style={styles.buttonText}>Get OTP</Text>
                                )}
                            </TouchableOpacity>
                        </>
                    ) : (
                        <>
                            <Text style={styles.label}>Enter OTP sent to +91 {phone}</Text>
                            <TextInput
                                style={[styles.input, styles.otpInput]}
                                placeholder="Enter 4-digit OTP"
                                placeholderTextColor="#666"
                                keyboardType="number-pad"
                                maxLength={4}
                                value={otp}
                                onChangeText={setOtp}
                            />
                            <TouchableOpacity
                                style={[styles.button, loading && styles.buttonDisabled]}
                                onPress={handleVerifyOtp}
                                disabled={loading}
                            >
                                {loading ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <Text style={styles.buttonText}>Verify & Login</Text>
                                )}
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.backButton}
                                onPress={() => {
                                    setStep('phone');
                                    setOtp('');
                                }}
                            >
                                <Text style={styles.backText}>← Change number</Text>
                            </TouchableOpacity>
                        </>
                    )}

                    {error ? <Text style={styles.error}>{error}</Text> : null}
                </View>

                {/* Dev hint */}
                <Text style={styles.hint}>
                    💡 Dev mode: Use OTP "1234" to login
                </Text>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    content: {
        flex: 1,
        justifyContent: 'center',
        padding: 24,
    },
    header: {
        alignItems: 'center',
        marginBottom: 48,
    },
    logo: {
        fontSize: 64,
        marginBottom: 16,
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#fff',
    },
    subtitle: {
        fontSize: 16,
        color: '#888',
        marginTop: 8,
    },
    form: {
        marginBottom: 24,
    },
    label: {
        color: '#fff',
        fontSize: 16,
        marginBottom: 12,
    },
    phoneInput: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        marginBottom: 16,
    },
    countryCode: {
        color: '#00d9ff',
        fontSize: 18,
        paddingHorizontal: 16,
        borderRightWidth: 1,
        borderRightColor: '#333',
    },
    input: {
        color: '#fff',
        fontSize: 18,
        padding: 16,
    },
    otpInput: {
        backgroundColor: '#16213e',
        borderRadius: 12,
        marginBottom: 24,
        textAlign: 'center',
        letterSpacing: 8,
        fontSize: 24,
        fontWeight: 'bold',
        borderWidth: 1,
        borderColor: '#333',
    },
    button: {
        backgroundColor: '#00d9ff',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
    },
    buttonDisabled: {
        opacity: 0.5,
    },
    buttonText: {
        color: '#000',
        fontSize: 18,
        fontWeight: 'bold',
    },
    backButton: {
        marginTop: 16,
        alignItems: 'center',
    },
    backText: {
        color: '#00d9ff',
        fontSize: 14,
    },
    error: {
        color: '#ff4757',
        marginTop: 12,
        textAlign: 'center',
    },
    hint: {
        color: '#666',
        textAlign: 'center',
        fontSize: 12,
    },
});
