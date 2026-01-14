import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface PriceBubbleMarkerProps {
    price: number;
}

interface ClusterBubbleMarkerProps {
    count: number;
}

/**
 * Robust View-based Price Marker
 * Uses a simpler structure that works better with Android's rendering engine.
 */
export function PriceBubbleMarker({ price }: PriceBubbleMarkerProps) {
    return (
        <View style={styles.priceContainer}>
            <View style={styles.bubble}>
                <Text style={styles.priceText}>₹{price}</Text>
            </View>
            <View style={styles.arrow} />
        </View>
    );
}

/**
 * Robust View-based Cluster Marker
 * Highly visible and simple to render.
 */
export function ClusterBubbleMarker({ count }: ClusterBubbleMarkerProps) {
    return (
        <View style={styles.clusterContainer}>
            <View style={styles.clusterBubble}>
                <Text style={styles.clusterText}>{count}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    priceContainer: {
        alignItems: 'center',
        padding: 5,
    },
    bubble: {
        backgroundColor: '#00d9ff',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#fff',
        minWidth: 50,
        alignItems: 'center',
        justifyContent: 'center',
        // Critical for Android: use elevation for shadows
        elevation: 5,
    },
    priceText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 14,
    },
    arrow: {
        width: 0,
        height: 0,
        borderLeftWidth: 8,
        borderRightWidth: 8,
        borderTopWidth: 10,
        borderStyle: 'solid',
        backgroundColor: 'transparent',
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
        borderTopColor: '#fff',
        marginTop: -2, // Slight overlap to prevent gaps
    },
    clusterContainer: {
        padding: 5,
    },
    clusterBubble: {
        backgroundColor: '#00d9ff',
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 3,
        borderColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 6,
    },
    clusterText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 18,
    },
});
