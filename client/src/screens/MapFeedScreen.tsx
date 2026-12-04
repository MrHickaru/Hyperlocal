import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Dimensions,
    ActivityIndicator,
    Alert,
    ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker, Callout } from 'react-native-maps';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { tasksApi } from '../api';
import { useAuthStore } from '../store/authStore';
import { Ionicons } from '@expo/vector-icons';
import { PriceBubbleMarker, ClusterBubbleMarker } from '../components/MapMarkers';

const { width, height } = Dimensions.get('window');

interface Task {
    id: string;
    title: string;
    description: string;
    price: number;
    pickupLat: number;
    pickupLng: number;
    status: string;
    creator: {
        id: string;
        customerRating: number;
    };
}

export function MapFeedScreen() {
    const navigation = useNavigation<any>();
    const mapRef = useRef<MapView>(null);
    const isWorkerMode = useAuthStore((state) => state.isWorkerMode);
    const toggleMode = useAuthStore((state) => state.toggleMode);
    const { user } = useAuthStore();
    const insets = useSafeAreaInsets();

    // Current viewport center
    const [location, setLocation] = useState({
        latitude: 28.6139,
        longitude: 77.2090,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
    });
    const [locationPermission, setLocationPermission] = useState(false);
    const [locating, setLocating] = useState(false);
    const [showSearchButton, setShowSearchButton] = useState(false);

    // The location used for the last server fetch
    const lastSearchLocation = useRef(location);

    // Get initial User Location
    useEffect(() => {
        (async () => {
            try {
                let { status } = await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') {
                    Alert.alert('Permission denied', 'Allow location access to see nearby tasks');
                    return;
                }
                setLocationPermission(true);

                let userLocation =
                    (await Location.getLastKnownPositionAsync({})) ||
                    (await Location.getCurrentPositionAsync({}));
                if (!userLocation) return;

                const region = {
                    latitude: userLocation.coords.latitude,
                    longitude: userLocation.coords.longitude,
                    latitudeDelta: 0.05,
                    longitudeDelta: 0.05,
                };
                setLocation(region);
                lastSearchLocation.current = region;
                mapRef.current?.animateToRegion(region, 1000);
            } catch (error) {
                console.warn('Location unavailable, using default map region:', error);
            }
        })();
    }, []);

    // Fetch Tasks based on search location
    const { data: tasks, isLoading, refetch } = useQuery({
        queryKey: ['nearbyTasks', lastSearchLocation.current.latitude, lastSearchLocation.current.longitude, user?.id],
        queryFn: async () => {
            const response = await tasksApi.getNearby(
                lastSearchLocation.current.latitude,
                lastSearchLocation.current.longitude,
                10
            );
            return response.data as Task[];
        },
    });

    const handleSearchThisArea = () => {
        lastSearchLocation.current = location;
        setShowSearchButton(false);
        refetch();
    };

    const onRegionChangeComplete = (newRegion: any) => {
        setLocation(newRegion);

        // Calculate distance from last search
        const latDiff = Math.abs(newRegion.latitude - lastSearchLocation.current.latitude);
        const lngDiff = Math.abs(newRegion.longitude - lastSearchLocation.current.longitude);

        // Show button if moved > ~500m (rough threshold)
        if (latDiff > 0.005 || lngDiff > 0.005) {
            setShowSearchButton(true);
        }
    };

    // Clustering Logic
    const getClusteredTasks = () => {
        if (!tasks) return [];

        const clusters: any[] = [];
        const threshold = location.latitudeDelta / 10; // Zoom-dependent threshold

        tasks.forEach(task => {
            let addedToCluster = false;
            for (const cluster of clusters) {
                const latDiff = Math.abs(cluster.latitude - task.pickupLat);
                const lngDiff = Math.abs(cluster.longitude - task.pickupLng);

                if (latDiff < threshold && lngDiff < threshold) {
                    cluster.tasks.push(task);
                    // Update cluster center (moving average)
                    cluster.latitude = (cluster.latitude * (cluster.tasks.length - 1) + task.pickupLat) / cluster.tasks.length;
                    cluster.longitude = (cluster.longitude * (cluster.tasks.length - 1) + task.pickupLng) / cluster.tasks.length;
                    addedToCluster = true;
                    break;
                }
            }
            if (!addedToCluster) {
                clusters.push({
                    id: `cluster-${task.id}`,
                    latitude: task.pickupLat,
                    longitude: task.pickupLng,
                    tasks: [task],
                });
            }
        });
        return clusters;
    };

    const clusteredTasks = getClusteredTasks();

    const [selectedCluster, setSelectedCluster] = useState<any>(null);

    const handleClusterPress = (cluster: any) => {
        if (cluster.tasks.length === 1) {
            navigation.navigate('TaskDetail', { taskId: cluster.tasks[0].id });
        } else {
            // Show cluster list and just center it without zooming
            setSelectedCluster(cluster);
            mapRef.current?.animateCamera({
                center: {
                    latitude: cluster.latitude,
                    longitude: cluster.longitude,
                }
            }, { duration: 500 });
        }
    };

    return (
        <View style={styles.container}>
            <MapView
                ref={mapRef}
                style={styles.map}
                initialRegion={location}
                showsUserLocation={true}
                showsMyLocationButton={false}
                onRegionChangeComplete={onRegionChangeComplete}
                moveOnMarkerPress={false} // Stops Android from auto-zooming/centering on tap
            >
                {clusteredTasks.map((cluster) => {
                    const isCluster = cluster.tasks.length > 1;
                    const task = cluster.tasks[0];

                    return (
                        <Marker
                            key={cluster.id}
                            coordinate={{
                                latitude: cluster.latitude,
                                longitude: cluster.longitude,
                            }}
                            // Native props - guaranteed to work on Android
                            pinColor={isCluster ? '#00d9ff' : '#ff4757'}
                            // title={isCluster ? `${cluster.tasks.length} tasks` : `₹${task.price}`}
                            // description={isCluster ? 'Tap to view list' : task.title}
                            onPress={() => handleClusterPress(cluster)}
                        >
                            {/* We use a hidden callout or just rely on direct onPress for speed */}
                        </Marker>
                    );
                })}
            </MapView>

            {/* Cluster Task List Overlay */}
            {selectedCluster && (
                <View style={styles.clusterOverlay}>
                    <View style={styles.clusterListHeader}>
                        <Text style={styles.clusterListTitle}>
                            {selectedCluster.tasks.length} Tasks nearby
                        </Text>
                        <TouchableOpacity onPress={() => setSelectedCluster(null)}>
                            <Ionicons name="close-circle" size={28} color="#888" />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.clusterListScroll}>
                        {selectedCluster.tasks.map((t: Task) => (
                            <TouchableOpacity
                                key={t.id}
                                style={styles.clusterListItem}
                                onPress={() => {
                                    setSelectedCluster(null);
                                    navigation.navigate('TaskDetail', { taskId: t.id });
                                }}
                            >
                                <View style={styles.clusterListInfo}>
                                    <Text style={styles.clusterItemTitle} numberOfLines={1}>{t.title}</Text>
                                    <Text style={styles.clusterItemDesc} numberOfLines={1}>{t.description}</Text>
                                </View>
                                <Text style={styles.clusterItemPrice}>₹{t.price}</Text>
                                <Ionicons name="chevron-forward" size={20} color="#00d9ff" />
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            )}

            {/* Top Overlay: Mode Toggle */}
            <View style={[styles.topOverlay, { top: insets.top + 10 }]}>
                <View style={styles.modeToggle}>
                    <TouchableOpacity
                        style={[styles.modeButton, !isWorkerMode && styles.modeActive]}
                        onPress={() => isWorkerMode && toggleMode()}
                    >
                        <Text style={[styles.modeText, !isWorkerMode && styles.modeTextActive]}>Customer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.modeButton, isWorkerMode && styles.modeActive]}
                        onPress={() => !isWorkerMode && toggleMode()}
                    >
                        <Text style={[styles.modeText, isWorkerMode && styles.modeTextActive]}>Worker</Text>
                    </TouchableOpacity>
                </View>

                {showSearchButton && (
                    <TouchableOpacity
                        style={styles.searchAreaButton}
                        onPress={handleSearchThisArea}
                    >
                        <Ionicons name="search" size={16} color="#000" />
                        <Text style={styles.searchAreaText}>Search this area</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Bottom Controls */}
            <View style={[styles.bottomControls, { bottom: insets.bottom + (selectedCluster ? 320 : 70) }]}>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={async () => {
                        setLocating(true);
                        try {
                            // Ensure we have permissions
                            let { status } = await Location.getForegroundPermissionsAsync();
                            if (status !== 'granted') {
                                status = (await Location.requestForegroundPermissionsAsync()).status;
                            }

                            if (status !== 'granted') {
                                Alert.alert('Permission denied', 'Location access is required to find your position.');
                                return;
                            }

                            setLocationPermission(true);

                            let loc = null;
                            try {
                                // 1. Try Live Position (Fresh)
                                loc = await Location.getCurrentPositionAsync({
                                    accuracy: Location.Accuracy.Balanced,
                                });
                            } catch (e) {
                                // 2. Fallback to Last Known if live fails (Very common on sluggish emulators)
                                console.log('Live location failed, trying last known...');
                                loc = await Location.getLastKnownPositionAsync({});
                            }

                            if (loc && mapRef.current) {
                                let lat = loc.coords.latitude;
                                let lng = loc.coords.longitude;

                                // EMULATOR GUARD: If location is Mountain View (Google HQ), it's likely the default emulator spot
                                const isEmulatorDefault = Math.abs(lat - 37.422) < 0.001 && Math.abs(lng - -122.084) < 0.001;

                                if (isEmulatorDefault && __DEV__) {
                                    Alert.alert(
                                        'Emulator Detected',
                                        'Your emulator is reporting its default location (California). Would you like to stay in New Delhi for testing?',
                                        [
                                            {
                                                text: 'Stay in Delhi',
                                                onPress: () => {
                                                    const delhiRegion = {
                                                        latitude: 28.6139,
                                                        longitude: 77.2090,
                                                        latitudeDelta: 0.05,
                                                        longitudeDelta: 0.05,
                                                    };
                                                    mapRef.current?.animateToRegion(delhiRegion, 1000);
                                                    lastSearchLocation.current = delhiRegion;
                                                    setLocation(delhiRegion);
                                                    setShowSearchButton(false);
                                                    refetch();
                                                }
                                            },
                                            {
                                                text: 'Go to California',
                                                onPress: () => {
                                                    const region = {
                                                        latitude: lat,
                                                        longitude: lng,
                                                        latitudeDelta: 0.05,
                                                        longitudeDelta: 0.05,
                                                    };
                                                    mapRef.current?.animateToRegion(region, 1000);
                                                    lastSearchLocation.current = region;
                                                    setLocation(region);
                                                    setShowSearchButton(false);
                                                    refetch();
                                                }
                                            }
                                        ]
                                    );
                                    return;
                                }

                                const region = {
                                    latitude: lat,
                                    longitude: lng,
                                    latitudeDelta: 0.05,
                                    longitudeDelta: 0.05,
                                };
                                mapRef.current?.animateToRegion(region, 1000);
                                lastSearchLocation.current = region;
                                setLocation(region);
                                setShowSearchButton(false);
                                refetch();
                            }
                        } catch (error) {
                            console.error('Location error:', error);
                            Alert.alert('Error', 'Could not fetch location. Please check your GS/GPS settings.');
                        } finally {
                            setLocating(false);
                        }
                    }}
                >
                    {locating ? (
                        <ActivityIndicator size="small" color="#00d9ff" />
                    ) : (
                        <Ionicons name="locate" size={24} color="#00d9ff" />
                    )}
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => {
                        handleSearchThisArea();
                    }}
                >
                    <Ionicons name="refresh" size={24} color="#00d9ff" />
                </TouchableOpacity>

                {!isWorkerMode && (
                    <TouchableOpacity
                        style={styles.createButton}
                        onPress={() => navigation.navigate('CreateTask')}
                    >
                        <Ionicons name="add" size={24} color="#000" />
                        <Text style={styles.createButtonText}>New Task</Text>
                    </TouchableOpacity>
                )}
            </View>

            {tasks?.length === 0 && !isLoading && !showSearchButton && (
                <View style={[styles.emptyContainer, { top: insets.top + 150 }]}>
                    <Text style={styles.emptyText}>No tasks nearby. Try a different area!</Text>
                </View>
            )}

            {isLoading && (
                <View style={[styles.loadingOverlay, { top: insets.top + 150 }]}>
                    <ActivityIndicator size="large" color="#00d9ff" />
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f23',
    },
    map: {
        width: width,
        height: height,
    },
    topOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    modeToggle: {
        flexDirection: 'row',
        backgroundColor: '#1a1a2e',
        borderRadius: 25,
        padding: 4,
        width: '100%',
        maxWidth: 300,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 5,
        marginBottom: 16,
    },
    modeButton: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 20,
        alignItems: 'center',
    },
    modeActive: {
        backgroundColor: '#00d9ff',
    },
    modeText: {
        color: '#888',
        fontWeight: '600',
        fontSize: 14,
    },
    modeTextActive: {
        color: '#000',
        fontWeight: 'bold',
    },
    searchAreaButton: {
        flexDirection: 'row',
        backgroundColor: '#fff',
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 20,
        alignItems: 'center',
        gap: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
    },
    searchAreaText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 14,
    },
    // Clusters
    clusterContainer: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    clusterBubble: {
        backgroundColor: '#00d9ff',
        minWidth: 36,
        height: 36,
        borderRadius: 18,
        borderWidth: 3,
        borderColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
        // Android elevation
        elevation: 6,
        // iOS shadow
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 4,
    },
    clusterText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 16,
    },
    clusterArrow: {
        width: 0,
        height: 0,
        borderLeftWidth: 6,
        borderRightWidth: 6,
        borderTopWidth: 8,
        borderStyle: 'solid',
        backgroundColor: 'transparent',
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
        borderTopColor: '#fff',
        transform: [{ translateY: -1 }],
    },
    // Markers
    markerContainer: {
        alignItems: 'center',
    },
    markerBubble: {
        backgroundColor: '#00d9ff',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#fff',
        minWidth: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    markerPrice: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 12,
    },
    markerArrow: {
        width: 0,
        height: 0,
        borderLeftWidth: 5,
        borderRightWidth: 5,
        borderTopWidth: 7,
        borderStyle: 'solid',
        backgroundColor: 'transparent',
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
        borderTopColor: '#fff',
        transform: [{ translateY: -1 }],
    },
    // Callout
    calloutContainer: {
        backgroundColor: '#1a1a2e',
        padding: 12,
        borderRadius: 8,
        width: 200,
        borderColor: '#00d9ff',
        borderWidth: 1,
    },
    calloutTitle: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
        marginBottom: 4,
    },
    calloutDesc: {
        color: '#aaa',
        fontSize: 12,
        marginBottom: 8,
    },
    calloutTap: {
        color: '#00d9ff',
        fontSize: 10,
        fontStyle: 'italic',
        textAlign: 'right',
    },
    // Bottom Controls
    bottomControls: {
        position: 'absolute',
        right: 20,
        alignItems: 'flex-end',
        gap: 16,
    },
    iconButton: {
        backgroundColor: '#1a1a2e',
        width: 50,
        height: 50,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.5,
        shadowRadius: 4,
        elevation: 5,
    },
    createButton: {
        flexDirection: 'row',
        backgroundColor: '#00d9ff',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 30,
        alignItems: 'center',
        gap: 8,
        shadowColor: '#00d9ff',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 8,
        elevation: 8,
    },
    createButtonText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 16,
    },
    loadingOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        alignItems: 'center',
    },
    emptyContainer: {
        position: 'absolute',
        alignSelf: 'center',
        backgroundColor: 'rgba(26, 26, 46, 0.9)',
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 20,
        borderColor: '#00d9ff',
        borderWidth: 1,
    },
    emptyText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    clusterOverlay: {
        position: 'absolute',
        bottom: 100,
        left: 20,
        right: 20,
        backgroundColor: '#1a1a2e',
        borderRadius: 20,
        maxHeight: height * 0.4,
        padding: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 10,
        elevation: 20,
        borderWidth: 1,
        borderColor: '#333',
    },
    clusterListHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#222',
    },
    clusterListTitle: {
        color: '#fff',
        fontSize: 18,
        fontWeight: 'bold',
    },
    clusterListScroll: {
        maxHeight: height * 0.3,
    },
    clusterListItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#222',
    },
    clusterListInfo: {
        flex: 1,
        marginRight: 12,
    },
    clusterItemTitle: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    clusterItemDesc: {
        color: '#888',
        fontSize: 12,
        marginTop: 2,
    },
    clusterItemPrice: {
        color: '#00d9ff',
        fontSize: 16,
        fontWeight: 'bold',
        marginRight: 8,
    },
});
