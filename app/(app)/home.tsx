import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView, RefreshControl, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../../backend/lib/supabase';
import { locationService, LocationCoords } from '../../backend/services/locationService';
import { driverService, NearbyDriver } from '../../backend/services/driverService';
import { passengerService } from '../../backend/services/passengerService';
import { authService } from '../../backend/services/authService';
import { AppBar } from '../../components/AppBar';
import { scale, verticalScale, fontScale } from '../../constants/dimensions';
import { useTranslation } from 'react-i18next';

const RADIUS_KM = 5; // 5km radius



export default function HomeScreen() {
    const [nearbyDrivers, setNearbyDrivers] = useState<NearbyDriver[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [userLocation, setUserLocation] = useState<LocationCoords | null>(null);
    const [locationError, setLocationError] = useState<string | null>(null);
    const [locationLoading, setLocationLoading] = useState(false);
    const [locationTracking, setLocationTracking] = useState(true);
    const [shareLocation, setShareLocation] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
    const { t, i18n } = useTranslation();
    const router = useRouter();

    const changeLanguage = (lng: string) => {
        i18n.changeLanguage(lng);
    };

    const handleSignOut = async () => {
        Alert.alert(
            t('passenger.signOut'),
            t('common.signOutConfirm'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.signOut'),
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await authService.signOut();
                            router.replace('/(auth)/login');
                        } catch (error) {
                            console.error('Error signing out:', error);
                            Alert.alert('Error', 'Failed to sign out');
                        }
                    },
                },
            ]
        );
    };

    useEffect(() => {
        initializeLocation();
    }, []);

    // Get current user on mount
    useEffect(() => {
        const getUser = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                setUserId(user.id);
            }
        };
        getUser();
    }, []);

    // Update passenger location when it changes and sharing is enabled
    useEffect(() => {
        if (shareLocation && userId && userLocation && selectedDriverId) {
            const updateLocation = async () => {
                try {
                    await passengerService.updateLocation(
                        userId,
                        selectedDriverId,
                        userLocation.latitude,
                        userLocation.longitude,
                        0
                    );
                } catch (error) {
                    console.error('Error updating passenger location:', error);
                }
            };
            updateLocation();
        }
    }, [userLocation, shareLocation, userId, selectedDriverId]);

    // Start live location tracking
    useEffect(() => {
        startLiveLocation();
        return () => {
            // Clean up location subscription on unmount
            locationService.stopWatchingLocation();
        };
    }, []);

    // Listen for driver status changes (real-time updates)
    useEffect(() => {
        if (!userLocation) return;

        // Subscribe to profile changes for drivers
        const channel = supabase
            .channel('driver-status-changes')
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'profiles',
                    filter: 'role=eq.driver',
                },
                async (payload: any) => {
                    console.log('Driver status changed:', payload);
                    // Reload nearby drivers when any driver goes online/offline
                    if (userLocation) {
                        await loadNearbyDrivers(userLocation.latitude, userLocation.longitude);
                    }
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [userLocation]);

    const startLiveLocation = async () => {
        setLocationLoading(true);
        setLocationError(null);

        try {
            // Request location permissions
            const hasPermission = await locationService.requestPermissions();

            if (!hasPermission) {
                setLocationError('Location permission denied');
                await loadDriversWithoutLocation();
                setLocationLoading(false);
                setLoading(false);
                return;
            }

            // Get initial location first
            const initialLocation = await locationService.getCurrentLocation();

            if (initialLocation) {
                setUserLocation(initialLocation);
                // Try to load nearby drivers, fallback to all drivers if fails
                try {
                    await loadNearbyDrivers(initialLocation.latitude, initialLocation.longitude);
                } catch (e) {
                    console.error('Error loading nearby drivers:', e);
                    await loadDriversWithoutLocation(initialLocation.latitude, initialLocation.longitude);
                }
            } else {
                setLocationError('Unable to get location');
                await loadDriversWithoutLocation();
            }

            // Start watching location for live updates (don't wait for it)
            try {
                await locationService.watchLocation(
                    async (location) => {
                        setUserLocation(location);
                        setLocationError(null);
                        // Reload nearby drivers with new location
                        try {
                            await loadNearbyDrivers(location.latitude, location.longitude);
                        } catch (e) {
                            console.error('Error in live location update:', e);
                        }
                    },
                    {
                        accuracy: 4, // High accuracy
                        timeInterval: 5000, // Update every 5 seconds
                        distanceInterval: 10, // Or when moved 10 meters
                    }
                );
            } catch (e) {
                console.error('Error starting location watch:', e);
                // Continue anyway - we already have drivers loaded
            }
        } catch (error) {
            console.error('Error initializing location:', error);
            setLocationError('Location error');
            await loadDriversWithoutLocation();
        } finally {
            setLocationLoading(false);
            setLoading(false);
        }
    };

    const initializeLocation = async () => {
        // Re-request location and restart live tracking
        await startLiveLocation();
    };

    const toggleLocationTracking = () => {
        if (locationTracking) {
            // Turn off live location tracking but keep current location
            locationService.stopWatchingLocation();
            setLocationTracking(false);
            // Keep showing the current location and drivers
        } else {
            // Turn on location tracking
            startLiveLocation();
            setLocationTracking(true);
        }
    };

    const toggleShareLocation = async () => {
        if (!userId) {
            Alert.alert('Error', 'Please sign in again');
            return;
        }

        if (shareLocation) {
            // Stop sharing location with the selected driver
            try {
                if (selectedDriverId) {
                    await passengerService.stopSharing(userId, selectedDriverId);
                }
                setShareLocation(false);
                setSelectedDriverId(null);
            } catch (error) {
                console.error('Error stopping location sharing:', error);
            }
        } else {
            // Show driver selection if there are available drivers
            if (nearbyDrivers.length === 0) {
                Alert.alert('No Drivers', 'No drivers available nearby');
                return;
            }

            // Show driver selection dialog
            const driverOptions = nearbyDrivers.map((driver) => ({
                text: `${driver.profile?.full_name || 'Driver'} - ${driver.profile?.vehicle_number || 'Auto'} (${formatDistance(driver.distance_km)})`,
                onPress: async () => {
                    if (userLocation) {
                        try {
                            await passengerService.updateLocation(
                                userId,
                                driver.driver_id,
                                userLocation.latitude,
                                userLocation.longitude,
                                0
                            );
                            setShareLocation(true);
                            setSelectedDriverId(driver.driver_id);
                        } catch (error) {
                            console.error('Error starting location sharing:', error);
                            Alert.alert('Error', 'Failed to share location');
                        }
                    } else {
                        Alert.alert('Error', 'Location not available');
                    }
                }
            }));

            Alert.alert(
                t('passenger.selectDriver'),
                '',
                [...driverOptions, { text: t('common.cancel'), style: 'cancel' }]
            );
        }
    };

    const loadDriversWithoutLocation = async (userLat?: number, userLon?: number) => {
        // Load only available drivers - direct query
        try {
            console.log('Loading available drivers from database...');

            // Only load drivers with is_available = true
            const { data: drivers, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('user_type', 'driver')
                .eq('is_available', true)
                .limit(20);

            if (error) {
                console.error('Error loading drivers:', error);
                setNearbyDrivers([]);
                return;
            }

            console.log('Available drivers found:', drivers);

            if (drivers && drivers.length > 0) {
                // If user location is available, calculate distance for each driver
                if (userLat !== undefined && userLon !== undefined) {
                    // Get driver locations
                    const { data: locations, error: locError } = await supabase
                        .from('driver_locations')
                        .select('*')
                        .in('driver_id', drivers.map((d: any) => d.id));

                    console.log('Driver locations from DB:', locations);
                    console.log('Driver location error:', locError);
                    console.log('Looking for driver IDs:', drivers.map((d: any) => d.id));

                    setNearbyDrivers(drivers.map((d: any) => {
                        const driverLoc = locations?.find((l: any) => l.driver_id === d.id);
                        let distanceKm = 0;
                        if (driverLoc && driverLoc.latitude && driverLoc.longitude) {
                            // Calculate distance using Haversine formula
                            const R = 6371; // Earth's radius in km
                            const dLat = (driverLoc.latitude - userLat) * Math.PI / 180;
                            const dLon = (driverLoc.longitude - userLon) * Math.PI / 180;
                            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                Math.cos(userLat * Math.PI / 180) * Math.cos(driverLoc.latitude * Math.PI / 180) *
                                Math.sin(dLon / 2) * Math.sin(dLon / 2);
                            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                            distanceKm = R * c;
                        }
                        return {
                            driver_id: d.id,
                            distance_km: Math.round(distanceKm * 100) / 100,
                            latitude: driverLoc?.latitude || 0,
                            longitude: driverLoc?.longitude || 0,
                            profile: d,
                        };
                    }).filter((d: any) => d.distance_km <= 5)
                        .sort((a: any, b: any) => a.distance_km - b.distance_km));
                } else {
                    setNearbyDrivers(drivers.map((d: any) => ({
                        driver_id: d.id,
                        distance_km: 0,
                        latitude: 0,
                        longitude: 0,
                        profile: d,
                    })));
                }
            } else {
                console.log('No available drivers');
                setNearbyDrivers([]);
            }
        } catch (error) {
            console.error('Error loading drivers:', error);
            setNearbyDrivers([]);
        }
    };

    const loadNearbyDrivers = async (latitude: number, longitude: number) => {
        try {
            // Try using the driver service first
            const drivers = await driverService.findNearbyDrivers(latitude, longitude, RADIUS_KM, 10);
            if (drivers && drivers.length > 0) {
                setNearbyDrivers(drivers);
            } else {
                // Fallback to loading all available drivers
                await loadDriversWithoutLocation(latitude, longitude);
            }
        } catch (error) {
            console.error('Error loading nearby drivers:', error);
            // Fallback to loading all available drivers
            await loadDriversWithoutLocation(latitude, longitude);
        }
    };

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await initializeLocation();
        setRefreshing(false);
    }, []);

    const handleCallDriver = (driver: NearbyDriver) => {
        Alert.alert(
            'Call Driver',
            `Call ${driver.profile?.full_name || 'Driver'}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Call', onPress: () => Alert.alert('Calling...', 'Connecting to driver') },
            ]
        );
    };

    const handleShareLocationWithDriver = async (driver: NearbyDriver) => {
        if (!userId) {
            Alert.alert('Error', 'Please sign in again');
            return;
        }

        // If already sharing with this driver, stop sharing
        if (selectedDriverId === driver.driver_id) {
            try {
                await passengerService.stopSharing(userId, driver.driver_id);
                setShareLocation(false);
                setSelectedDriverId(null);
                Alert.alert('Stopped', `Stopped sharing location with ${driver.profile?.full_name || 'Driver'}`);
            } catch (error) {
                console.error('Error stopping location sharing:', error);
                Alert.alert('Error', 'Failed to stop sharing location');
            }
            return;
        }

        if (!userLocation) {
            Alert.alert('Error', 'Location not available');
            return;
        }

        try {
            await passengerService.updateLocation(
                userId,
                driver.driver_id,
                userLocation.latitude,
                userLocation.longitude,
                0
            );
            setShareLocation(true);
            setSelectedDriverId(driver.driver_id);
            Alert.alert('Success', `Sharing location with ${driver.profile?.full_name || 'Driver'}`);
        } catch (error) {
            console.error('Error sharing location:', error);
            Alert.alert('Error', 'Failed to share location');
        }
    };

    const formatDistance = (distanceKm: number): string => {
        if (!distanceKm || distanceKm === 0) return '0 km';
        if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
        return `${distanceKm.toFixed(1)} km`;
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#FFD700" />
                <Text style={styles.loadingText}>{t('passenger.gettingLocation')}</Text>
                <Text style={styles.loadingSubtext}>{t('passenger.findingAutos')}</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <AppBar
                title={t('passenger.title')}
                subtitle={nearbyDrivers.length === 0 ? t('passenger.subtitle_zero') : t('passenger.subtitle', { count: nearbyDrivers.length })}
            />
            <ScrollView
                style={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor="#FFD700"
                        colors={['#FFD700']}
                    />
                }
            >
                {/* Language Switcher */}
                <View style={styles.languageToggle}>
                    <TouchableOpacity
                        style={[styles.langButton, i18n.language === 'en' && styles.langButtonActive]}
                        onPress={() => changeLanguage('en')}
                    >
                        <Text style={[styles.langText, i18n.language === 'en' && styles.langTextActive]}>EN</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.langButton, i18n.language === 'ml' && styles.langButtonActive]}
                        onPress={() => changeLanguage('ml')}
                    >
                        <Text style={[styles.langText, i18n.language === 'ml' && styles.langTextActive]}>ML</Text>
                    </TouchableOpacity>
                </View>

                {/* Location Status */}
                <View style={styles.locationCard}>
                    <View style={styles.locationHeader}>
                        <View style={styles.statusDot} />
                        <Text style={styles.locationTitle}>{t('passenger.yourLocation')}</Text>
                        {locationLoading && <ActivityIndicator size="small" color="#FFD700" />}
                        <Switch
                            value={locationTracking}
                            onValueChange={toggleLocationTracking}
                            trackColor={{ false: '#4B5563', true: '#FFD700' }}
                            thumbColor="#fff"
                        />
                    </View>

                    {locationError ? (
                        <Text style={styles.locationError}>{locationError}</Text>
                    ) : userLocation ? (
                        <Text style={styles.locationText}>
                            Lat: {userLocation.latitude.toFixed(4)}, Lon: {userLocation.longitude.toFixed(4)}
                        </Text>
                    ) : null}

                    <TouchableOpacity
                        style={styles.refreshButton}
                        onPress={initializeLocation}
                    >
                        <Text style={styles.refreshButtonText}>{t('passenger.refreshLocation')}</Text>
                    </TouchableOpacity>
                </View>

                {/* Available Autos Section */}
                <Text style={styles.sectionTitle}>{t('passenger.availableAutos')}</Text>

                {nearbyDrivers.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Ionicons name="car-sport-outline" size={64} color="#FFD700" />
                        <Text style={styles.emptyText}>{t('passenger.noAutos')}</Text>
                    </View>
                ) : (
                    nearbyDrivers.map((driver) => (
                        <TouchableOpacity
                            key={driver.driver_id}
                            style={styles.driverCard}
                            onPress={() => handleCallDriver(driver)}
                        >
                            <View style={styles.driverInfo}>
                                <View style={styles.driverAvatar}>
                                    <Text style={styles.driverAvatarText}>
                                        {driver.profile?.full_name ? driver.profile.full_name.charAt(0).toUpperCase() : 'D'}
                                    </Text>
                                </View>
                                <View style={styles.driverDetails}>
                                    <Text style={styles.driverName}>
                                        {driver.profile?.full_name || 'Driver'}
                                    </Text>
                                    <Text style={styles.vehicleNumber}>
                                        {driver.profile?.vehicle_number || 'Auto'} • {driver.distance_km > 0 ? `${driver.distance_km.toFixed(1)} km` : 'Nearby'}
                                    </Text>
                                    <View style={styles.driverMeta}>
                                        <View style={styles.statusContainer}>
                                            <View style={styles.statusDot} />
                                            <Text style={styles.status}>{t('passenger.available')}</Text>
                                        </View>
                                        <Text style={styles.distance}>
                                            {formatDistance(driver.distance_km)}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                            <View style={styles.driverActions}>
                                <TouchableOpacity
                                    style={[styles.actionButton, styles.shareButton, selectedDriverId === driver.driver_id && styles.shareButtonActive]}
                                    onPress={() => handleShareLocationWithDriver(driver)}
                                >
                                    <Ionicons
                                        name={selectedDriverId === driver.driver_id ? "location" : "location-outline"}
                                        size={18}
                                        color={selectedDriverId === driver.driver_id ? "#22C55E" : "#fff"}
                                    />
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.actionButton, styles.callButton]}
                                    onPress={() => handleCallDriver(driver)}
                                >
                                    <Ionicons name="call" size={20} color="#121212" />
                                </TouchableOpacity>
                            </View>
                        </TouchableOpacity>
                    ))
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    content: {
        flex: 1,
        padding: scale(24),
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#121212',
    },
    loadingText: {
        marginTop: verticalScale(12),
        fontSize: fontScale(16),
        color: '#FFD700',
    },
    loadingSubtext: {
        marginTop: verticalScale(4),
        fontSize: fontScale(14),
        color: '#888',
    },
    header: {
        alignItems: 'center',
        marginBottom: verticalScale(24),
    },
    title: {
        fontSize: fontScale(28),
        fontWeight: 'bold',
        color: '#fff',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: fontScale(14),
        color: '#FFD700',
        textAlign: 'center',
        marginTop: verticalScale(8),
    },
    locationCard: {
        backgroundColor: '#1E1E1E',
        padding: scale(16),
        borderRadius: scale(16),
        marginBottom: verticalScale(24),
        borderWidth: 1,
        borderColor: '#333333',
    },
    shareLocationCard: {
        backgroundColor: '#1E1E1E',
        padding: scale(16),
        borderRadius: scale(16),
        marginBottom: verticalScale(16),
        borderWidth: 2,
        borderColor: '#FFD700',
    },
    shareLocationHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    shareLocationInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    shareLocationText: {
        marginLeft: scale(12),
        flex: 1,
    },
    shareLocationTitle: {
        fontSize: fontScale(16),
        fontWeight: '600',
        color: '#fff',
    },
    shareLocationSubtitle: {
        fontSize: fontScale(12),
        color: '#9CA3AF',
        marginTop: verticalScale(2),
    },
    locationHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: verticalScale(8),
    },
    locationIcon: {
        fontSize: fontScale(20),
        marginRight: scale(8),
    },
    locationTitle: {
        fontSize: fontScale(16),
        fontWeight: '600',
        color: '#fff',
        flex: 1,
    },
    locationText: {
        fontSize: fontScale(13),
        color: '#9CA3AF',
        fontFamily: 'monospace',
        marginBottom: verticalScale(12),
    },
    locationError: {
        fontSize: fontScale(13),
        color: '#EF4444',
        marginBottom: verticalScale(12),
    },
    refreshButton: {
        backgroundColor: '#2D2D2D',
        padding: scale(10),
        borderRadius: scale(8),
        alignItems: 'center',
    },
    refreshButtonText: {
        color: '#FFD700',
        fontSize: fontScale(14),
        fontWeight: '500',
    },
    sectionTitle: {
        fontSize: fontScale(16),
        fontWeight: '600',
        color: '#888',
        marginBottom: verticalScale(16),
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    driverCard: {
        backgroundColor: '#1E1E1E',
        padding: scale(16),
        borderRadius: scale(16),
        marginBottom: verticalScale(12),
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
    },
    driverInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    driverAvatar: {
        width: scale(48),
        height: scale(48),
        borderRadius: scale(24),
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: scale(12),
    },
    driverAvatarText: {
        fontSize: fontScale(20),
        fontWeight: 'bold',
        color: '#121212',
    },
    driverDetails: {
        flex: 1,
    },
    driverName: {
        fontSize: fontScale(16),
        fontWeight: '600',
        color: '#fff',
    },
    vehicleNumber: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        marginTop: verticalScale(2),
    },
    driverMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: verticalScale(4),
    },
    statusContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: scale(12),
    },
    statusDot: {
        width: scale(8),
        height: scale(8),
        borderRadius: scale(4),
        backgroundColor: '#FFD700',
        marginRight: scale(6),
    },
    status: {
        fontSize: fontScale(12),
        color: '#FFD700',
        fontWeight: '500',
    },
    distance: {
        fontSize: fontScale(12),
        color: '#9CA3AF',
    },
    driverActions: {
        flexDirection: 'row',
        gap: scale(8),
    },
    actionButton: {
        paddingHorizontal: scale(14),
        paddingVertical: verticalScale(10),
        borderRadius: scale(10),
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    shareButton: {
        backgroundColor: '#22C55E',
    },
    shareButtonActive: {
        backgroundColor: '#fff',
        borderWidth: 2,
        borderColor: '#22C55E',
    },
    callButton: {
        backgroundColor: '#FFD700',
        paddingHorizontal: scale(14),
        paddingVertical: verticalScale(10),
        borderRadius: scale(10),
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyContainer: {
        alignItems: 'center',
        padding: scale(40),
    },
    emptyText: {
        fontSize: fontScale(16),
        color: '#fff',
        textAlign: 'center',
    },
    emptySubtext: {
        fontSize: fontScale(14),
        color: '#FFD700',
        textAlign: 'center',
        marginTop: verticalScale(4),
    },
    languageToggle: {
        flexDirection: 'row',
        backgroundColor: '#1E1E1E',
        borderRadius: scale(6),
        padding: scale(2),
        marginBottom: verticalScale(12),
        alignSelf: 'center',
    },
    langButton: {
        paddingHorizontal: scale(10),
        paddingVertical: verticalScale(6),
        borderRadius: scale(4),
    },
    langButtonActive: {
        backgroundColor: '#FFD700',
    },
    langText: {
        fontSize: fontScale(12),
        fontWeight: '600',
        color: '#888',
    },
    langTextActive: {
        color: '#121212',
    },
    signOutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#1E1E1E',
        paddingVertical: verticalScale(16),
        paddingHorizontal: scale(24),
        borderRadius: scale(12),
        marginTop: verticalScale(24),
        marginBottom: verticalScale(40),
        borderWidth: 1,
        borderColor: '#FF4444',
    },
    signOutText: {
        color: '#FF4444',
        fontSize: fontScale(16),
        fontWeight: '600',
        marginLeft: scale(8),
    },
});
