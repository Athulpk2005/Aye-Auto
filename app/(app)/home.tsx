import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView, RefreshControl, Switch, Platform, Dimensions } from 'react-native';
import * as Linking from 'expo-linking';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import Animated, { FadeInUp } from 'react-native-reanimated';
import { supabase } from '../../backend/lib/supabase';
import { locationService, LocationCoords } from '../../backend/services/locationService';
import { driverService, NearbyDriver } from '../../backend/services/driverService';
import { passengerService } from '../../backend/services/passengerService';
import { authService } from '../../backend/services/authService';
import { AppBar } from '../../components/AppBar';
import { BottomTabs } from '../../components/BottomTabs';
import { scale, verticalScale, fontScale } from '../../constants/dimensions';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

const { width } = Dimensions.get('window');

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
    const { profile: passengerProfile, refreshProfile } = useAuth();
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
        refreshProfile?.();
    }, []);

    // Get current user on mount
    useEffect(() => {
        const getUser = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    setUserId(user.id);
                }
            } catch (error) {
                console.log('Error getting user:', error);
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
            
            // If location sharing is active with a driver, stop it
            if (shareLocation && userId && selectedDriverId) {
                passengerService.stopSharing(userId, selectedDriverId).then(() => {
                    setShareLocation(false);
                    setSelectedDriverId(null);
                });
            }
        } else {
            // Turn on location tracking
            startLiveLocation();
            setLocationTracking(true);
        }
    };

    // Auto-enable location tracking when nearby drivers are available
    useEffect(() => {
        if (nearbyDrivers.length > 0 && !locationTracking) {
            startLiveLocation();
            setLocationTracking(true);
        }
    }, [nearbyDrivers]);
    const toggleShareLocation = async () => {
        if (!userId) {
            Alert.alert('Error', 'Please sign in again');
            return;
        }

        // Check if passenger has completed profile
        const fullName = passengerProfile?.full_name || '';
        const phone = passengerProfile?.phone || '';

        if (!shareLocation && (!fullName.trim() || !phone.trim() || phone.trim().length !== 10)) {
            let message = 'Please complete your profile before sharing your location:';
            if (!fullName.trim()) message += '\n• Full Name';
            if (!phone.trim()) message += '\n• Phone Number';
            else if (phone.trim().length !== 10) message += '\n• Phone Number (must be 10 digits)';

            Alert.alert(
                'Profile Incomplete',
                message,
                [
                    { text: 'Complete Profile', onPress: () => router.push('/(app)/passenger-profile') },
                    { text: 'Cancel', style: 'cancel' }
                ]
            );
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
                    // When user location is not available, show drivers without distance sorting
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
        const phoneNumber = driver.profile?.phone;
        if (!phoneNumber) {
            Alert.alert('Error', 'Driver phone number not available');
            return;
        }
        
        const phoneUrl = `tel:${phoneNumber}`;
        Linking.canOpenURL(phoneUrl).then((supported: boolean) => {
            if (supported) {
                Linking.openURL(phoneUrl);
            } else {
                Alert.alert('Error', 'Phone calling not supported on this device');
            }
        });
    };

    const handleShareLocationWithDriver = async (driver: NearbyDriver) => {
        if (!userId) {
            Alert.alert('Error', 'Please sign in again');
            return;
        }

        // Check if passenger has completed profile
        const fullName = passengerProfile?.full_name || '';
        const phone = passengerProfile?.phone || '';

        if (!fullName.trim() || !phone.trim() || phone.trim().length !== 10) {
            let message = 'Please complete your profile before sharing your location:';
            if (!fullName.trim()) message += '\n• Full Name';
            if (!phone.trim()) message += '\n• Phone Number';
            else if (phone.trim().length !== 10) message += '\n• Phone Number (must be 10 digits)';

            Alert.alert(
                'Profile Incomplete',
                message,
                [
                    { text: 'Complete Profile', onPress: () => router.push('/(app)/passenger-profile') },
                    { text: 'Cancel', style: 'cancel' }
                ]
            );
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

        // Show confirmation alert before sharing
        Alert.alert(
            t('passenger.shareLocation'),
            `Do you want to share your location with ${driver.profile?.full_name || 'Driver'}?`,
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.yes'),
                    onPress: async () => {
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
                    }
                }
            ]
        );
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
                <Text style={styles.loadingText}>{t('passenger.findingAutos')}</Text>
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
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor="#FFD700"
                        colors={['#FFD700']}
                    />
                }
            >

                <View style={[styles.languageToggle, { alignSelf: 'center', marginTop: 10 }]}>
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
                <Animated.View entering={FadeInUp.delay(400)} style={styles.locationCard}>
                    <View style={styles.locationHeader}>
                        <View style={styles.statusContainer}>
                            <View style={[styles.statusDot, { backgroundColor: locationTracking ? '#22C55E' : '#9CA3AF' }]} />
                            <Text style={styles.locationTitle}>{t('passenger.yourLocation')}</Text>
                        </View>
                        {locationLoading && <ActivityIndicator size="small" color="#FFD700" style={{ marginRight: 10 }} />}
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
                        <TouchableOpacity onPress={initializeLocation}>
                            <Text style={styles.locationText} numberOfLines={1}>
                                {userLocation.latitude.toFixed(4)}, {userLocation.longitude.toFixed(4)} • {t('passenger.refreshLocation')}
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </Animated.View>

                {/* Available Autos Section */}
                {locationTracking && (
                    <View style={styles.driversSection}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>{t('passenger.availableAutos')}</Text>
                            <View style={styles.countBadge}>
                                <Text style={styles.countText}>{nearbyDrivers.length}</Text>
                            </View>
                        </View>

                        {nearbyDrivers.length === 0 ? (
                            <Animated.View entering={FadeInUp} style={styles.emptyContainer}>
                                <Ionicons name="car-sport-outline" size={64} color="#333" />
                                <Text style={styles.emptyText}>{t('passenger.noAutos')}</Text>
                                <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
                                    <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                                </TouchableOpacity>
                            </Animated.View>
                        ) : (
                            nearbyDrivers.map((driver, index) => (
                                <Animated.View 
                                    key={driver.driver_id}
                                    entering={FadeInUp.delay(500 + (index * 100))}

                                >
                                    <TouchableOpacity
                                        style={styles.driverCard}
                                        onPress={() => handleCallDriver(driver)}
                                        activeOpacity={0.7}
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
                                                    {driver.profile?.vehicle_number || 'Auto'} • {driver.profile?.vehicle_model || 'Standard'}
                                                </Text>
                                                <View style={styles.driverMeta}>
                                                    <Ionicons name="location-sharp" size={14} color="#FFD700" />
                                                    <Text style={styles.distanceText}>
                                                        {formatDistance(driver.distance_km)} {t('common.away')}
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
                                </Animated.View>
                            ))
                        )}
                    </View>
                )}
            </ScrollView>

            <BottomTabs language={i18n.language as 'en' | 'ml'} role="passenger" />
        </SafeAreaView>
    );
}

const mapStyle = [
    { "elementType": "geometry", "stylers": [{ "color": "#242f3e" }] },
    { "elementType": "labels.text.fill", "stylers": [{ "color": "#746855" }] },
    { "elementType": "labels.text.stroke", "stylers": [{ "color": "#242f3e" }] },
    { "featureType": "administrative.locality", "elementType": "labels.text.fill", "stylers": [{ "color": "#d59563" }] },
    { "featureType": "poi", "elementType": "labels.text.fill", "stylers": [{ "color": "#d59563" }] },
    { "featureType": "poi.park", "elementType": "geometry", "stylers": [{ "color": "#263c3f" }] },
    { "featureType": "poi.park", "elementType": "labels.text.fill", "stylers": [{ "color": "#6b9a76" }] },
    { "featureType": "road", "elementType": "geometry", "stylers": [{ "color": "#38414e" }] },
    { "featureType": "road", "elementType": "geometry.stroke", "stylers": [{ "color": "#212a37" }] },
    { "featureType": "road", "elementType": "labels.text.fill", "stylers": [{ "color": "#9ca5b3" }] },
    { "featureType": "road.highway", "elementType": "geometry", "stylers": [{ "color": "#746855" }] },
    { "featureType": "road.highway", "elementType": "geometry.stroke", "stylers": [{ "color": "#1f282d" }] },
    { "featureType": "road.highway", "elementType": "labels.text.fill", "stylers": [{ "color": "#f3d19c" }] },
    { "featureType": "transit", "elementType": "geometry", "stylers": [{ "color": "#2f3948" }] },
    { "featureType": "transit.station", "elementType": "labels.text.fill", "stylers": [{ "color": "#d59563" }] },
    { "featureType": "water", "elementType": "geometry", "stylers": [{ "color": "#17263c" }] },
    { "featureType": "water", "elementType": "labels.text.fill", "stylers": [{ "color": "#515c6d" }] },
    { "featureType": "water", "elementType": "labels.text.stroke", "stylers": [{ "color": "#17263c" }] }
];

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    scrollContent: {
        paddingBottom: verticalScale(120),
    },
    content: {
        flex: 1,
    },

    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#121212',
    },
    loadingText: {
        marginTop: verticalScale(16),
        fontSize: fontScale(16),
        color: '#FFD700',
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    locationCard: {
        backgroundColor: '#1E1E1E',
        marginHorizontal: scale(20),
        marginTop: verticalScale(-40),
        padding: scale(20),
        borderRadius: scale(24),
        borderWidth: 1,
        borderColor: '#262626',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.4,
        shadowRadius: 24,
        elevation: 12,
    },
    locationHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: verticalScale(10),
    },
    statusContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 8,
    },
    locationTitle: {
        fontSize: fontScale(15),
        fontWeight: '700',
        color: '#fff',
    },
    locationText: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        marginTop: 4,
        fontWeight: '500',
    },
    locationError: {
        fontSize: fontScale(13),
        color: '#EF4444',
        marginTop: 4,
    },
    driversSection: {
        paddingHorizontal: scale(20),
        marginTop: verticalScale(28),
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: verticalScale(20),
    },
    sectionTitle: {
        fontSize: fontScale(20),
        fontWeight: '900',
        color: '#fff',
        letterSpacing: -0.8,
    },
    countBadge: {
        backgroundColor: '#2D2D2D',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 14,
    },
    countText: {
        color: '#FFD700',
        fontSize: fontScale(12),
        fontWeight: '800',
    },
    driverCard: {
        backgroundColor: '#1E1E1E',
        padding: scale(18),
        borderRadius: scale(28),
        marginBottom: verticalScale(16),
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#262626',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 4,
    },
    driverInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    driverAvatar: {
        width: scale(60),
        height: scale(60),
        borderRadius: scale(22),
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: scale(16),
    },
    driverAvatarText: {
        fontSize: fontScale(24),
        fontWeight: '900',
        color: '#121212',
    },
    driverDetails: {
        flex: 1,
    },
    driverName: {
        fontSize: fontScale(17),
        fontWeight: '800',
        color: '#fff',
    },
    vehicleNumber: {
        fontSize: fontScale(13),
        color: '#9CA3AF',
        marginTop: verticalScale(3),
        fontWeight: '500',
    },
    driverMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: verticalScale(8),
    },
    distanceText: {
        fontSize: fontScale(13),
        color: '#FFD700',
        fontWeight: '700',
        marginLeft: 6,
    },
    driverActions: {
        flexDirection: 'row',
        gap: scale(12),
    },
    actionButton: {
        width: scale(44),
        height: scale(44),
        borderRadius: scale(16),
        alignItems: 'center',
        justifyContent: 'center',
    },
    shareButton: {
        backgroundColor: '#2D2D2D',
        borderWidth: 1,
        borderColor: '#333',
    },
    shareButtonActive: {
        backgroundColor: 'rgba(34, 197, 94, 0.2)',
        borderColor: '#22C55E',
    },
    callButton: {
        backgroundColor: '#FFD700',
        shadowColor: '#FFD700',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    emptyContainer: {
        alignItems: 'center',
        padding: scale(60),
        backgroundColor: '#1E1E1E',
        borderRadius: scale(32),
        marginTop: verticalScale(10),
        borderWidth: 1,
        borderColor: '#262626',
    },
    emptyText: {
        fontSize: fontScale(15),
        color: '#666',
        textAlign: 'center',
        marginTop: verticalScale(16),
        fontWeight: '500',
    },
    refreshBtn: {
        marginTop: verticalScale(24),
        backgroundColor: '#2D2D2D',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#333',
    },
    refreshBtnText: {
        color: '#FFD700',
        fontWeight: '800',
        fontSize: fontScale(14),
    },
    languageToggle: {
        flexDirection: 'row',
        backgroundColor: 'rgba(30, 30, 30, 0.85)',
        borderRadius: 14,
        padding: 4,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
    },
    langButton: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    langButtonActive: {
        backgroundColor: '#FFD700',
    },
    langText: {
        fontSize: fontScale(12),
        fontWeight: '800',
        color: '#fff',
    },
    langTextActive: {
        color: '#121212',
    },
});
