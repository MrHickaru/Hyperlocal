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
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { tasksApi } from '../api';

export function CreateTaskScreen() {
    const navigation = useNavigation();
    const queryClient = useQueryClient();

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [price, setPrice] = useState('');

    // Location
    const [pickupLat, setPickupLat] = useState<number | null>(null);
    const [pickupLng, setPickupLng] = useState<number | null>(null);
    const [locationLoading, setLocationLoading] = useState(false);

    const fetchLocation = async () => {
        setLocationLoading(true);
        try {
            let { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission to access location was denied');
                setLocationLoading(false);
                return;
            }

            let location = await Location.getCurrentPositionAsync({});
            setPickupLat(location.coords.latitude);
            setPickupLng(location.coords.longitude);
        } catch (error) {
            Alert.alert('Error', 'Could not fetch location');
        } finally {
            setLocationLoading(false);
        }
    };

    const createMutation = useMutation({
        mutationFn: async () => {
            if (!pickupLat || !pickupLng) throw new Error("Location not set");

            const response = await tasksApi.create({
                title,
                description,
                price: parseFloat(price),
                pickupLat,
                pickupLng,
            });

            return response.data.task;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['nearbyTasks'] });
            queryClient.invalidateQueries({ queryKey: ['myTasks'] });
            Alert.alert('Success', 'Task posted!');
            navigation.goBack();
        },
        onError: (error: any) => {
            Alert.alert('Error', error.response?.data?.message || error.message || 'Failed to create task');
        },
    });

    const handleSubmit = () => {
        if (!title.trim()) {
            Alert.alert('Error', 'Please enter a title');
            return;
        }
        if (!description.trim()) {
            Alert.alert('Error', 'Please enter a description');
            return;
        }
        if (!price || parseFloat(price) < 1) {
            Alert.alert('Error', 'Please enter a valid price (min ₹1)');
            return;
        }
        if (!pickupLat || !pickupLng) {
            Alert.alert('Error', 'Please set a location');
            return;
        }
        createMutation.mutate();
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 60 }]}>
                {/* Price Input (Prominent) */}
                <View style={styles.priceSection}>
                    <Text style={styles.priceLabel}>Offer Amount</Text>
                    <View style={styles.priceInput}>
                        <Text style={styles.currencySymbol}>₹</Text>
                        <TextInput
                            style={styles.priceValue}
                            placeholder="0"
                            placeholderTextColor="#444"
                            keyboardType="number-pad"
                            value={price}
                            onChangeText={setPrice}
                        />
                    </View>
                    <Text style={styles.priceHint}>
                        Suggested: ₹100-500 for local errands
                    </Text>
                </View>

                {/* Task Details */}
                <View style={styles.formSection}>
                    <Text style={styles.label}>What do you need done?</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="e.g., Pick up documents from office"
                        placeholderTextColor="#666"
                        value={title}
                        onChangeText={setTitle}
                    />
                </View>

                <View style={styles.formSection}>
                    <Text style={styles.label}>Description</Text>
                    <TextInput
                        style={[styles.input, styles.textArea]}
                        placeholder="Provide details: exact location, timing, items to pick, etc."
                        placeholderTextColor="#666"
                        multiline
                        numberOfLines={4}
                        value={description}
                        onChangeText={setDescription}
                    />
                </View>

                {/* Location Selection */}
                <View style={styles.formSection}>
                    <Text style={styles.label}>Pickup Location</Text>
                    <TouchableOpacity
                        style={styles.locationButton}
                        onPress={fetchLocation}
                        disabled={locationLoading}
                    >
                        {locationLoading ? (
                            <ActivityIndicator size="small" color="#00d9ff" />
                        ) : (
                            <Text style={styles.locationButtonText}>
                                {pickupLat ? '✅ Location Detected' : '📍 Use Current Location'}
                            </Text>
                        )}
                    </TouchableOpacity>
                    {pickupLat && pickupLng && (
                        <Text style={styles.locationHint}>
                            Lat: {pickupLat.toFixed(4)}, Lng: {pickupLng.toFixed(4)}
                        </Text>
                    )}
                </View>

                {/* Submit */}
                <TouchableOpacity
                    style={[styles.submitButton, createMutation.isPending && styles.submitDisabled]}
                    onPress={handleSubmit}
                    disabled={createMutation.isPending}
                >
                    {createMutation.isPending ? (
                        <View style={styles.loadingRow}>
                            <ActivityIndicator color="#000" />
                            <Text style={styles.loadingText}>Creating task...</Text>
                        </View>
                    ) : (
                        <Text style={styles.submitText}>Post Task</Text>
                    )}
                </TouchableOpacity>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    content: {
        padding: 16,
    },
    priceSection: {
        alignItems: 'center',
        paddingVertical: 24,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a2e',
        marginBottom: 24,
    },
    priceLabel: {
        color: '#888',
        fontSize: 14,
        marginBottom: 12,
    },
    priceInput: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    currencySymbol: {
        color: '#00d9ff',
        fontSize: 48,
        fontWeight: 'bold',
        marginRight: 4,
    },
    priceValue: {
        color: '#00d9ff',
        fontSize: 64,
        fontWeight: 'bold',
        minWidth: 100,
    },
    priceHint: {
        color: '#666',
        fontSize: 12,
        marginTop: 12,
    },
    formSection: {
        marginBottom: 24,
    },
    label: {
        color: '#fff',
        fontSize: 16,
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        color: '#fff',
        fontSize: 16,
    },
    textArea: {
        height: 120,
        textAlignVertical: 'top',
    },
    locationButton: {
        backgroundColor: '#1a1a2e',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#00d9ff',
        borderStyle: 'dashed',
    },
    locationButtonText: {
        color: '#00d9ff',
        fontSize: 16,
    },
    locationHint: {
        color: '#666',
        fontSize: 12,
        marginTop: 8,
        textAlign: 'center',
    },
    submitButton: {
        backgroundColor: '#00d9ff',
        borderRadius: 12,
        padding: 18,
        alignItems: 'center',
        marginTop: 16,
    },
    submitDisabled: {
        opacity: 0.7,
    },
    submitText: {
        color: '#000',
        fontSize: 18,
        fontWeight: 'bold',
    },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    loadingText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '600',
    },
    termsText: {
        color: '#666',
        fontSize: 12,
        textAlign: 'center',
        marginTop: 16,
        lineHeight: 18,
    },
});
