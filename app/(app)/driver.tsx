import { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Alert, ActivityIndicator, ScrollView, TextInput, Modal, useWindowDimensions, Linking, AppState, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { FadeInUp, FadeInDown } from 'react-native-reanimated';
import { supabase } from '../../backend/lib/supabase';
import { authService } from '../../backend/services/authService';
import { locationService, LocationCoords } from '../../backend/services/locationService';
import { driverService } from '../../backend/services/driverService';
import { passengerService, PassengerLocation } from '../../backend/services/passengerService';
import { AppBar } from '../../components/AppBar';
import { BottomTabs } from '../../components/BottomTabs';
import { scale, verticalScale, fontScale } from '../../constants/dimensions';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';



// Language translations


export default function DriverDashboard() {
    const { width, height } = useWindowDimensions();
    const [isOnline, setIsOnline] = useState(false);
    const [loading, setLoading] = useState(true);
    const [driverProfile, setDriverProfile] = useState<any>(null);
    const [language, setLanguage] = useState<'en' | 'ml'>('en');
    const [currentLocation, setCurrentLocation] = useState<LocationCoords | null>(null);
    const [locationError, setLocationError] = useState<string | null>(null);
    const [isTracking, setIsTracking] = useState(false);
    const [nearbyPassengers, setNearbyPassengers] = useState<PassengerLocation[]>([]);
    const [selectedPassenger, setSelectedPassenger] = useState<PassengerLocation | null>(null);

    // Form fields
    const [fullName, setFullName] = useState('');
    const [vehicleNumber, setVehicleNumber] = useState('');
    const [vehicleModel, setVehicleModel] = useState('');
    const [phone, setPhone] = useState('');

    const router = useRouter();
    const { t, i18n } = useTranslation();
    const { user: contextUser, profile: cachedProfile, refreshProfile } = useAuth();

    const changeLanguage = (lng: string) => {
        i18n.changeLanguage(lng);
    };

    // Track online status with ref for cleanup/AppState
    const isOnlineRef = useRef(isOnline);
    const userIdRef = useRef<string | null>(null);

    useEffect(() => {
        isOnlineRef.current = isOnline;
    }, [isOnline]);

    useEffect(() => {
        userIdRef.current = contextUser?.id || null;
    }, [contextUser]);

    // Use cached profile when available
    useEffect(() => {
        if (cachedProfile) {
            setDriverProfile(cachedProfile);
            setIsOnline(cachedProfile.is_available || false);
            // Set form fields
            setFullName(cachedProfile.full_name || '');
            setVehicleNumber(cachedProfile.vehicle_number || '');
            setVehicleModel(cachedProfile.vehicle_model || '');
            setPhone(cachedProfile.phone || '');

            // If driver is already online, start tracking
            if (cachedProfile.is_available) {
                startLocationTracking(cachedProfile.id);
            }
        }
        setLoading(false);
    }, [cachedProfile]);

    // Initial load and profile refresh
    useEffect(() => {
        if (!cachedProfile) {
            initializeDriver();
        }
        refreshProfile?.();
    }, []); // Only on mount

    // AppState and Cleanup
    useEffect(() => {
        // Handle app state changes (background/foreground)
        const handleAppStateChange = async (nextAppState: string) => {
            if (nextAppState === 'background' || nextAppState === 'inactive') {
                // App is going to background - set driver offline
                if (isOnlineRef.current && userIdRef.current) {
                    console.log('App going to background, setting driver offline');
                    await setDriverOffline(userIdRef.current);
                }
            } else if (nextAppState === 'active') {
                // App coming to foreground - refresh driver status
                await initializeDriver();
            }
        };

        const subscription = AppState.addEventListener('change', handleAppStateChange);

        return () => {
            subscription.remove();
            // Cleanup - set offline when component unmounts
            if (isOnlineRef.current && userIdRef.current) {
                setDriverOffline(userIdRef.current);
            }
        };
    }, []); // Only on mount/unmount

    // Periodically refresh location when online
    useEffect(() => {
        if (isOnline && contextUser) {
            // Refresh location every 5 seconds as backup to watchLocation
            const refreshInterval = setInterval(async () => {
                try {
                    const location = await locationService.getCurrentLocation();
                    if (location) {
                        setCurrentLocation(location);
                        // Also update in database
                        await driverService.updateLocation(contextUser.id, location);
                    }
                } catch (error) {
                    console.error('Error refreshing location:', error);
                }
            }, 5000);

            return () => clearInterval(refreshInterval);
        }
    }, [isOnline, contextUser]);

    // Function to set driver offline
    const setDriverOffline = async (userId: string) => {
        try {
            await supabase
                .from('profiles')
                .update({ is_available: false })
                .eq('id', userId);

            await stopLocationTracking();
            setIsOnline(false);
            console.log('Driver set to offline');
        } catch (error) {
            console.error('Error setting driver offline:', error);
        }
    };

    const initializeDriver = async () => {
        // If we have cached profile from context, skip fetching
        if (cachedProfile) return;

        try {
            const user = await authService.getCurrentUser();
            if (user) {
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .single() as any;

                if (profile) {
                    setDriverProfile(profile);
                    setIsOnline(profile.is_available || false);
                    // Set form fields
                    setFullName(profile.full_name || '');
                    setVehicleNumber(profile.vehicle_number || '');
                    setVehicleModel(profile.vehicle_model || '');
                    setPhone(profile.phone || '');

                    // If driver is already online, start tracking
                    if (profile.is_available) {
                        startLocationTracking(user.id);
                    }
                }
            }
        } catch (error) {
            console.error('Error initializing driver:', error);
        } finally {
            setLoading(false);
        }
    };

    // Calculate distance between two coordinates
    const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
        const R = 6371; // Earth's radius in km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };

    // Load nearby passengers who are sharing location
    const loadNearbyPassengers = async () => {
        if (!currentLocation || !contextUser) return;

        try {
            const passengers = await passengerService.getPassengersForDriver(contextUser.id);

            // Calculate distance for each passenger and filter to 5km radius
            const passengersWithDistance = passengers
                .map((p: any) => ({
                    ...p,
                    distance_km: calculateDistance(
                        currentLocation.latitude,
                        currentLocation.longitude,
                        p.latitude,
                        p.longitude
                    )
                }))
                .filter((p: any) => p.distance_km <= 5)
                .sort((a: any, b: any) => a.distance_km - b.distance_km);

            setNearbyPassengers(passengersWithDistance);
        } catch (error) {
            console.error('Error loading nearby passengers:', error);
        }
    };

    // Open Google Maps with directions to passenger
    const openGoogleMaps = (passenger: PassengerLocation) => {
        const url = `https://www.google.com/maps/dir/?api=1&destination=${passenger.latitude},${passenger.longitude}`;
        Linking.openURL(url);
    };



    // Listen for passenger location updates when driver is online
    useEffect(() => {
        if (isOnline && currentLocation) {
            loadNearbyPassengers();

            // Set up interval to refresh passenger locations
            const interval = setInterval(loadNearbyPassengers, 10000);
            return () => clearInterval(interval);
        } else {
            setNearbyPassengers([]);
        }
    }, [isOnline, currentLocation]);



    const toggleOnlineStatus = async () => {
        const newStatus = !isOnline;

        // Check if driver has completed profile before going online
        if (newStatus) {
            if (!fullName.trim() || !vehicleNumber.trim() || !phone.trim() || phone.trim().length !== 10) {
                let message = 'Please complete your profile before going online:';
                if (!fullName.trim()) message += '\n• Full Name';
                if (!vehicleNumber.trim()) message += '\n• Auto Number';
                if (!phone.trim()) message += '\n• Phone Number';
                else if (phone.trim().length !== 10) message += '\n• Phone Number (must be 10 digits)';

                Alert.alert(
                    'Profile Incomplete',
                    message,
                    [
                        { text: 'Complete Profile', onPress: () => router.push('/(app)/driver-profile') },
                        { text: 'Cancel', style: 'cancel' }
                    ]
                );
                return;
            }
        }

        setIsOnline(newStatus);

        try {
            const user = await authService.getCurrentUser();
            if (!user) return;

            if (newStatus) {
                // Going online - start location tracking
                const trackingStarted = await startLocationTracking(user.id);

                // Even if tracking has issues, we still allow going online
                // The driver can see their location on the map
                if (!trackingStarted) {
                    // Just show a warning, but don't revert
                    console.warn('Location tracking had issues but going online anyway');
                }
            } else {
                // Going offline - stop location tracking
                await stopLocationTracking();
            }

            await (supabase
                .from('profiles')
                .update({ is_available: newStatus })
                .eq('id', user.id) as any);

            if (newStatus) {
                Alert.alert('Online', 'You are now online and sharing your location with passengers!');
            } else {
                Alert.alert('Offline', 'You are now offline and hidden from passengers.');
            }
        } catch (error) {
            console.error('Error updating status:', error);
            setIsOnline(!newStatus);
        }
    };



    // Start location tracking for the driver
    const startLocationTracking = async (driverId: string) => {
        try {
            setLocationError(null);

            // Check if user is authenticated
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                console.error('No active session found');
                setLocationError('Please log in again to use this feature.');
                Alert.alert('Authentication Error', 'Please log in again to use this feature.');
                // Still return true so driver can go online (they can use the app)
                return true;
            }
            console.log('Session found for user:', session.user.id);

            // Request location permissions
            const hasPermission = await locationService.requestPermissions();
            if (!hasPermission) {
                setLocationError('Location permission denied. Please enable location access in settings.');
                Alert.alert('Permission Required', 'Location permission is required to receive trip requests.');
                // Still return true so driver can go online (they can use the app)
                return true;
            }

            // Get initial location
            const location = await locationService.getCurrentLocation();
            console.log('Driver location obtained:', location);
            if (location) {
                setCurrentLocation(location);
                // Try to update in database, but don't fail if it doesn't work
                try {
                    const result = await driverService.updateLocation(driverId, location);
                    console.log('Driver location update result:', result);
                    if (!result) {
                        console.warn('Could not save driver location to database, continuing anyway');
                    }
                } catch (dbError) {
                    console.error('Database error (non-fatal):', dbError);
                }
            } else {
                console.warn('Could not get driver location - location is null, continuing with tracking only');
            }

            // Start continuous tracking
            const success = await locationService.watchLocation(async (loc: LocationCoords) => {
                setCurrentLocation(loc);
                // Update in database (don't await to not block tracking)
                driverService.updateLocation(driverId, loc).catch(err => {
                    console.error('Background location update failed:', err);
                });
            });

            // Always return true so driver can go online even if tracking has issues
            setIsTracking(true);
            return true;
        } catch (error) {
            console.error('Error starting location tracking:', error);
            setLocationError('Error starting location tracking');
            // Return true anyway so driver can still go online
            return true;
        }
    };

    // Stop location tracking for the driver
    const stopLocationTracking = async () => {
        try {
            locationService.stopWatchingLocation();
            setIsTracking(false);

            // Optionally clear location from database
            if (contextUser) {
                await driverService.clearDriverLocation(contextUser.id);
            }

            setCurrentLocation(null);
        } catch (error) {
            console.error('Error stopping location tracking:', error);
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
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <AppBar
                title={t('driver.title')}
                subtitle={isOnline ? t('driver.online') : t('driver.offline')}
            />
            
            <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
                {/* Status Section */}
                <Animated.View entering={FadeInUp.delay(200)} style={styles.statusCard}>
                    <View style={styles.statusRow}>
                        <View>
                            <Text style={styles.statusLabel}>{t('driver.status')}</Text>
                            <View style={styles.statusValueContainer}>
                                <View style={[styles.statusDot, { backgroundColor: isOnline ? '#22C55E' : '#9CA3AF' }]} />
                                <Text style={[styles.statusValue, { color: isOnline ? '#22C55E' : '#9CA3AF' }]}>
                                    {isOnline ? t('driver.online').toUpperCase() : t('driver.offline').toUpperCase()}
                                </Text>
                            </View>
                        </View>
                        <Switch
                            value={isOnline}
                            onValueChange={toggleOnlineStatus}
                            trackColor={{ false: '#262626', true: '#FFD700' }}
                            thumbColor="#fff"
                        />
                    </View>

                    {isOnline && (
                        <Animated.View entering={FadeInDown} style={styles.locationInfo}>
                            <View style={styles.locationHeader}>
                                <Ionicons name="location-sharp" size={16} color="#FFD700" />
                                <Text style={styles.locationLabel}>{t('driver.liveLocation')}</Text>
                            </View>
                            {currentLocation ? (
                                <Text style={styles.locationText}>
                                    {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
                                </Text>
                            ) : (
                                <ActivityIndicator size="small" color="#FFD700" style={{ alignSelf: 'flex-start' }} />
                            )}
                            

                        </Animated.View>
                    )}
                </Animated.View>



                {/* Nearby Passengers Section */}
                <View style={styles.passengersSection}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>{t('driver.nearbyPassengers')}</Text>
                        <View style={styles.countBadge}>
                            <Text style={styles.countText}>{nearbyPassengers.length}</Text>
                        </View>
                    </View>

                    {nearbyPassengers.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <Ionicons name="people-outline" size={48} color="#333" />
                            <Text style={styles.emptyText}>{isOnline ? t('driver.noPassengers') : t('Not Available')}</Text>
                        </View>
                    ) : (
                        nearbyPassengers.map((passenger, index) => (
                            <Animated.View 
                                key={passenger.id}
                                entering={FadeInUp.delay(500 + index * 100)}

                            >
                                <TouchableOpacity
                                    style={[styles.passengerCard, selectedPassenger?.id === passenger.id && styles.passengerCardActive]}
                                    onPress={() => setSelectedPassenger(passenger)}
                                >
                                    <View style={styles.passengerInfo}>
                                        <View style={styles.passengerAvatar}>
                                            <Ionicons name="person" size={24} color="#121212" />
                                        </View>
                                        <View>
                                            <Text style={styles.passengerName}>Passenger</Text>
                                            <Text style={styles.passengerDistance}>
                                                {formatDistance(passenger.distance_km || 0)} {t('common.away')}
                                            </Text>
                                        </View>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.navigateBtn}
                                        onPress={() => openGoogleMaps(passenger)}
                                    >
                                        <Ionicons name="navigate" size={20} color="#121212" />
                                    </TouchableOpacity>
                                </TouchableOpacity>
                            </Animated.View>
                        ))
                    )}
                </View>




            </ScrollView>

            <BottomTabs language={i18n.language as 'en' | 'ml'} />


        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    scrollContent: {
        paddingBottom: verticalScale(100),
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
    statusCard: {
        backgroundColor: '#1E1E1E',
        marginHorizontal: scale(20),
        marginTop: verticalScale(20),
        padding: scale(20),
        borderRadius: scale(24),
        borderWidth: 1,
        borderColor: '#262626',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 10,
    },
    statusDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 8,
    },
    statusValueContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    statusValue: {
        fontSize: fontScale(18),
        fontWeight: '900',
        letterSpacing: 1,
    },

    locationInfo: {
        marginTop: verticalScale(20),
        paddingTop: verticalScale(20),
        borderTopWidth: 1,
        borderTopColor: '#262626',
    },
    locationHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    locationLabel: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        fontWeight: '600',
        marginLeft: 6,
    },
    locationText: {
        fontSize: fontScale(15),
        color: '#fff',
        fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    },
    passengersSection: {
        paddingHorizontal: scale(20),
        marginTop: verticalScale(24),
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: verticalScale(16),
    },
    sectionTitle: {
        fontSize: fontScale(18),
        fontWeight: '800',
        color: '#fff',
        letterSpacing: -0.5,
    },
    countBadge: {
        backgroundColor: '#2D2D2D',
        paddingHorizontal: 10,
        paddingVertical: 2,
        borderRadius: 12,
    },
    countText: {
        color: '#FFD700',
        fontSize: 12,
        fontWeight: '700',
    },
    passengerCard: {
        backgroundColor: '#1E1E1E',
        padding: scale(16),
        borderRadius: scale(20),
        marginBottom: verticalScale(12),
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#262626',
    },
    passengerCardActive: {
        borderColor: '#FFD700',
        backgroundColor: '#242424',
    },
    passengerInfo: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    passengerAvatar: {
        width: scale(44),
        height: scale(44),
        borderRadius: scale(14),
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: scale(12),
    },
    passengerName: {
        fontSize: fontScale(16),
        fontWeight: '700',
        color: '#fff',
    },
    passengerDistance: {
        fontSize: fontScale(13),
        color: '#9CA3AF',
        marginTop: 2,
    },
    navigateBtn: {
        width: scale(40),
        height: scale(40),
        borderRadius: scale(12),
        backgroundColor: '#FFD700',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyContainer: {
        alignItems: 'center',
        padding: scale(40),
        backgroundColor: '#1E1E1E',
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#262626',
    },
    emptyText: {
        fontSize: fontScale(14),
        color: '#666',
        textAlign: 'center',
        marginTop: 12,
    },




    statusRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    statusLabel: {
        fontSize: 14,
        color: '#9CA3AF',
    },
    statusMessage: {
        fontSize: 14,
        color: '#9CA3AF',
        textAlign: 'center',
        marginTop: 16,
    },
    // Location tracking styles
    locationStatusContainer: {
        backgroundColor: '#2D2D2D',
        padding: 12,
        borderRadius: 10,
        marginTop: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#404040',
    },
    trackingBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFD700',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    trackingText: {
        fontSize: 12,
        color: '#121212',
        marginLeft: 4,
        fontWeight: '500',
    },
    locationError: {
        fontSize: 12,
        color: '#EF4444',
    },



    // Nearby passengers styles
    statusSection: {
        backgroundColor: '#1E1E1E',
        padding: 16,
        borderRadius: 12,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#333333',
    },
    passengersList: {
        marginTop: 12,
    },
    passengerCardSelected: {
        borderColor: '#FFD700',
    },
    passengerDetails: {
        marginLeft: 12,
        flex: 1,
    },
    passengerText: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
    },
    passengerCoords: {
        fontSize: 12,
        color: '#9CA3AF',
        marginTop: 2,
    },

    noPassengersText: {
        fontSize: 14,
        color: '#9CA3AF',
        textAlign: 'center',
        marginTop: 12,
    },
    languageToggle: {
        flexDirection: 'row',
        backgroundColor: '#1E1E1E',
        borderRadius: scale(8),
        padding: scale(4),
        marginBottom: verticalScale(16),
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
});
