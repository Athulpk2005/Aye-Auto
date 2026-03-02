import { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Alert, ActivityIndicator, ScrollView, TextInput, Modal, useWindowDimensions, Linking, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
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
    const [isEditing, setIsEditing] = useState(false);
    const [language, setLanguage] = useState<'en' | 'ml'>('en');
    const [saving, setSaving] = useState(false);
    const [currentLocation, setCurrentLocation] = useState<LocationCoords | null>(null);
    const [locationError, setLocationError] = useState<string | null>(null);
    const [isTracking, setIsTracking] = useState(false);
    const [showLocationModal, setShowLocationModal] = useState(false);
    const [manualLatitude, setManualLatitude] = useState('');
    const [manualLongitude, setManualLongitude] = useState('');
    const [mapRegion, setMapRegion] = useState({
        latitude: 10.8505,
        longitude: 76.2711,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
    });
    const [nearbyPassengers, setNearbyPassengers] = useState<PassengerLocation[]>([]);
    const [selectedPassenger, setSelectedPassenger] = useState<PassengerLocation | null>(null);
    const mapRef = useRef<MapView>(null);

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

    useEffect(() => {
        // Only run if no cached profile
        if (!cachedProfile) {
            initializeDriver();
        }

        // Handle app state changes (background/foreground)
        const handleAppStateChange = async (nextAppState: string) => {
            if (nextAppState === 'background' || nextAppState === 'inactive') {
                // App is going to background - set driver offline
                if (isOnline && contextUser) {
                    console.log('App going to background, setting driver offline');
                    await setDriverOffline(contextUser.id);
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
            if (isOnline && contextUser) {
                setDriverOffline(contextUser.id);
            }
        };
    }, [cachedProfile]);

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

    // Follow passenger location on map
    const followPassenger = (passenger: PassengerLocation) => {
        setSelectedPassenger(passenger);
        setMapRegion({
            latitude: passenger.latitude,
            longitude: passenger.longitude,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
        });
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

    const handleManualLocation = async () => {
        const lat = parseFloat(manualLatitude);
        const lng = parseFloat(manualLongitude);

        if (isNaN(lat) || isNaN(lng)) {
            Alert.alert('Error', 'Please enter valid coordinates');
            return;
        }

        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            Alert.alert('Error', 'Invalid coordinates. Latitude: -90 to 90, Longitude: -180 to 180');
            return;
        }

        try {
            const user = await authService.getCurrentUser();
            if (!user) return;

            // First check if location exists, then update or insert
            const { data: existingLocation } = await supabase
                .from('driver_locations')
                .select('id')
                .eq('driver_id', user.id)
                .single();

            let error;
            if (existingLocation) {
                // Update existing location
                const result = await supabase
                    .from('driver_locations')
                    .update({
                        latitude: lat,
                        longitude: lng,
                        timestamp: new Date().toISOString(),
                    })
                    .eq('driver_id', user.id);
                error = result.error;
            } else {
                // Insert new location
                const result = await supabase
                    .from('driver_locations')
                    .insert({
                        driver_id: user.id,
                        latitude: lat,
                        longitude: lng,
                        timestamp: new Date().toISOString(),
                    });
                error = result.error;
            }

            if (error) throw error;

            setCurrentLocation({ latitude: lat, longitude: lng });
            setShowLocationModal(false);
            setManualLatitude('');
            setManualLongitude('');
            Alert.alert('Success', 'Location updated successfully');
        } catch (error) {
            console.error('Error updating location:', error);
            Alert.alert('Error', 'Failed to update location');
        }
    };

    const toggleOnlineStatus = async () => {
        const newStatus = !isOnline;

        // Check if driver has completed profile before going online
        if (newStatus) {
            if (!fullName.trim()) {
                Alert.alert(
                    'Profile Incomplete',
                    'Please enter your name in your profile before going online.',
                    [
                        { text: 'OK' }
                    ]
                );
                return;
            }
            if (!vehicleNumber.trim()) {
                Alert.alert(
                    'Profile Incomplete',
                    'Please enter your vehicle number in your profile before going online.',
                    [
                        { text: 'OK' }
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

    const handleSaveProfile = async () => {
        if (!fullName.trim()) {
            Alert.alert('Error', 'Please enter your name');
            return;
        }

        setSaving(true);
        try {
            const user = await authService.getCurrentUser();
            if (!user) return;

            await (supabase
                .from('profiles')
                .update({
                    full_name: fullName,
                    vehicle_number: vehicleNumber,
                    vehicle_model: vehicleModel,
                    phone: phone,
                })
                .eq('id', user.id) as any);

            Alert.alert('Success', 'Profile updated successfully!');
            setIsEditing(false);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to save profile');
        } finally {
            setSaving(false);
        }
    };

    const handleSignOut = async () => {
        Alert.alert(
            'Sign Out',
            'Are you sure you want to sign out?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Sign Out',
                    style: 'destructive',
                    onPress: async () => {
                        // Stop location tracking before signing out
                        if (contextUser) {
                            await stopLocationTracking();
                        }
                        await authService.signOut();
                        router.replace('/(auth)/login');
                    }
                },
            ]
        );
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
            />
            <ScrollView style={styles.content}>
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

                {/* Status Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t('driver.status')}</Text>
                    <View style={styles.statusCard}>
                        <View style={styles.statusRow}>
                            <View style={styles.statusLeft}>
                                <Text style={styles.statusLabel}>{t('driver.status')}</Text>
                                <View style={styles.statusValueContainer}>
                                    <Ionicons
                                        name={isOnline ? "checkmark-circle" : "close-circle"}
                                        size={18}
                                        color={isOnline ? "#22C55E" : "#EF4444"}
                                    />
                                    <Text style={styles.statusValue}>
                                        {isOnline ? t('driver.online') : t('driver.offline')}
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                value={isOnline}
                                onValueChange={toggleOnlineStatus}
                                trackColor={{ false: '#4B5563', true: '#FFD700' }}
                                thumbColor="#fff"
                            />
                        </View>

                        {/* Location Status */}
                        {isOnline && (
                            <View style={styles.locationStatusContainer}>
                                <View style={styles.locationHeader}>
                                    <Text style={styles.locationLabel}>{t('driver.liveLocation')}</Text>
                                    {isTracking && (
                                        <View style={styles.trackingBadge}>
                                            <ActivityIndicator size="small" color="#FFD700" />
                                            <Text style={styles.trackingText}>{t('driver.tracking')}</Text>
                                        </View>
                                    )}
                                </View>

                                {locationError ? (
                                    <Text style={styles.locationError}>{locationError}</Text>
                                ) : currentLocation ? (
                                    <Text style={styles.locationText}>
                                        {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
                                    </Text>
                                ) : (
                                    <Text style={styles.locationText}>{t('driver.gettingLocation')}</Text>
                                )}

                                {/* Manual Location Button */}
                                <TouchableOpacity
                                    style={styles.chooseLocationButton}
                                    onPress={() => setShowLocationModal(true)}
                                >
                                    <Ionicons name="location-outline" size={16} color="#FFD700" />
                                    <Text style={styles.chooseLocationText}>{t('driver.chooseLocation')}</Text>
                                </TouchableOpacity>
                            </View>
                        )}

                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                            <Ionicons
                                name={isOnline ? "location" : "eye-off"}
                                size={14}
                                color={isOnline ? "#22C55E" : "#EF4444"}
                            />
                            <Text style={[styles.statusMessage, { marginLeft: 6, marginTop: 0, textAlign: 'left' }]}>
                                {isOnline ? t('driver.sharingLocation') : t('driver.notVisible')}
                            </Text>
                        </View>
                    </View>

                    {/* Nearby Passengers Section */}
                    {isOnline && (
                        <View style={styles.statusSection}>
                            <Text style={styles.sectionTitle}>{t('driver.nearbyPassengers')}</Text>
                            {nearbyPassengers.length > 0 ? (
                                <View style={styles.passengersList}>
                                    {nearbyPassengers.map((passenger) => (
                                        <TouchableOpacity
                                            key={passenger.id}
                                            style={[
                                                styles.passengerCard,
                                                selectedPassenger?.id === passenger.id && styles.passengerCardSelected
                                            ]}
                                            onPress={() => followPassenger(passenger)}
                                        >
                                            <View style={styles.passengerInfo}>
                                                <Ionicons name="person" size={20} color="#FFD700" />
                                                <View style={styles.passengerDetails}>
                                                    <Text style={styles.passengerText}>
                                                        {passenger.distance_km ? passenger.distance_km.toFixed(1) : '0.0'} km {t('driver.passengerDistance', { distance: '' })}
                                                    </Text>
                                                    <Text style={styles.passengerCoords}>
                                                        Lat: {passenger.latitude.toFixed(4)}, Lon: {passenger.longitude.toFixed(4)}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={styles.buttonRow}>
                                                <TouchableOpacity
                                                    style={[styles.followButton, styles.navigateButton]}
                                                    onPress={() => openGoogleMaps(passenger)}
                                                >
                                                    <Ionicons name="navigate" size={14} color="#121212" />
                                                    <Text style={styles.followButtonText}> {t('driver.navigateToPassenger')}</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            ) : (
                                <Text style={styles.noPassengersText}>{t('driver.noPassengers')}</Text>
                            )}
                        </View>
                    )}


                </View>
            </ScrollView>

            {/* Manual Location Picker Modal */}
            {showLocationModal && (
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.mapModalHeader}>
                            <Text style={styles.modalTitle}>{t('driver.setManualLocation')}</Text>
                            <TouchableOpacity
                                onPress={() => setShowLocationModal(false)}
                                style={styles.closeButton}
                            >
                                <Ionicons name="close" size={24} color="#fff" />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.inputLabel}>{t('driver.enterLatitude')}</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g., 10.8505"
                            placeholderTextColor="#666"
                            value={manualLatitude}
                            onChangeText={setManualLatitude}
                            keyboardType="numeric"
                        />

                        <Text style={styles.inputLabel}>{t('driver.enterLongitude')}</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g., 76.2711"
                            placeholderTextColor="#666"
                            value={manualLongitude}
                            onChangeText={setManualLongitude}
                            keyboardType="numeric"
                        />

                        <Text style={styles.helperText}>
                            Tip: Open Google Maps, long press on your location, and copy the coordinates
                        </Text>

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.modalCancelButton}
                                onPress={() => {
                                    setShowLocationModal(false);
                                    setManualLatitude('');
                                    setManualLongitude('');
                                }}
                            >
                                <Text style={styles.modalCancelText}>{t('common.cancel')}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.modalConfirmButton}
                                onPress={async () => {
                                    const lat = parseFloat(manualLatitude);
                                    const lng = parseFloat(manualLongitude);

                                    if (isNaN(lat) || isNaN(lng)) {
                                        Alert.alert('Error', 'Please enter valid coordinates');
                                        return;
                                    }

                                    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
                                        Alert.alert('Error', 'Invalid coordinates');
                                        return;
                                    }

                                    try {
                                        const user = await authService.getCurrentUser();
                                        if (!user) return;

                                        // First check if location exists, then update or insert
                                        const { data: existingLocation } = await supabase
                                            .from('driver_locations')
                                            .select('id')
                                            .eq('driver_id', user.id)
                                            .single();

                                        let error;
                                        if (existingLocation) {
                                            // Update existing location
                                            const result = await supabase
                                                .from('driver_locations')
                                                .update({
                                                    latitude: lat,
                                                    longitude: lng,
                                                    timestamp: new Date().toISOString(),
                                                })
                                                .eq('driver_id', user.id);
                                            error = result.error;
                                        } else {
                                            // Insert new location
                                            const result = await supabase
                                                .from('driver_locations')
                                                .insert({
                                                    driver_id: user.id,
                                                    latitude: lat,
                                                    longitude: lng,
                                                    timestamp: new Date().toISOString(),
                                                });
                                            error = result.error;
                                        }

                                        if (error) throw error;

                                        setCurrentLocation({ latitude: lat, longitude: lng });
                                        setShowLocationModal(false);
                                        setManualLatitude('');
                                        setManualLongitude('');
                                        Alert.alert('Success', 'Location updated successfully');
                                    } catch (error) {
                                        console.error('Error updating location:', error);
                                        Alert.alert('Error', 'Failed to update location');
                                    }
                                }}
                            >
                                <Text style={styles.modalConfirmText}>{t('driver.selectLocation')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            )}

            <BottomTabs language={i18n.language as 'en' | 'ml'} />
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
        paddingHorizontal: scale(24),
        paddingTop: verticalScale(20),
        paddingBottom: verticalScale(16),
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#121212',
    },
    title: {
        fontSize: fontScale(28),
        fontWeight: 'bold',
        color: '#FFD700',
        textAlign: 'center',
        marginBottom: verticalScale(4),
    },
    subtitle: {
        fontSize: fontScale(16),
        color: '#9CA3AF',
        textAlign: 'center',
        marginBottom: verticalScale(24),
    },
    topBarRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    navButton: {
        padding: 4,
    },
    langDivider: {
        color: '#4B5563',
    },
    // Sections
    section: {
        marginBottom: 24,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#FFFFFF',
        marginBottom: 12,
    },
    editButton: {
        fontSize: 14,
        color: '#FFD700',
        fontWeight: '600',
    },
    // Form
    formCard: {
        backgroundColor: '#1E1E1E',
        padding: 20,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#333333',
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#D1D5DB',
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#2D2D2D',
        padding: 14,
        borderRadius: 10,
        fontSize: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#404040',
        color: '#FFFFFF',
    },
    saveButton: {
        backgroundColor: '#FFD700',
        padding: 14,
        borderRadius: 10,
        alignItems: 'center',
        marginTop: 8,
    },
    saveButtonDisabled: {
        opacity: 0.6,
    },
    saveButtonText: {
        color: '#121212',
        fontSize: 16,
        fontWeight: '600',
    },
    vehicleModel: {
        fontSize: 14,
        color: '#9CA3AF',
        marginTop: 4,
    },
    profileCard: {
        backgroundColor: '#1E1E1E',
        padding: 24,
        borderRadius: 16,
        alignItems: 'center',
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#333333',
    },
    avatar: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatarText: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#121212',
    },
    driverName: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    vehicleNumber: {
        fontSize: 14,
        color: '#9CA3AF',
        marginTop: 4,
    },
    phoneNumber: {
        fontSize: 14,
        color: '#9CA3AF',
        marginTop: 4,
    },
    statusCard: {
        backgroundColor: '#1E1E1E',
        padding: 20,
        borderRadius: 16,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#333333',
    },
    statusRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    statusLeft: {
        flex: 1,
    },
    statusValueContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
        gap: 6,
    },
    statusLabel: {
        fontSize: 14,
        color: '#9CA3AF',
    },
    statusValue: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        marginTop: 4,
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
    locationHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    locationLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#FFFFFF',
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
    locationText: {
        fontSize: 13,
        color: '#D1D5DB',
        fontFamily: 'monospace',
    },
    locationError: {
        fontSize: 12,
        color: '#EF4444',
    },
    signOutButton: {
        padding: 12,
        alignItems: 'center',
        marginTop: 16,
    },
    signOutText: {
        color: '#EF4444',
        fontSize: 16,
    },
    chooseLocationButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#2D2D2D',
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 8,
        marginTop: 12,
        borderWidth: 1,
        borderColor: '#FFD700',
    },
    chooseLocationText: {
        color: '#FFD700',
        fontSize: 14,
        fontWeight: '600',
        marginLeft: 6,
    },
    modalOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000,
    },
    modalContent: {
        backgroundColor: '#1E1E1E',
        padding: 24,
        borderRadius: 16,
        width: '85%',
        borderWidth: 1,
        borderColor: '#333333',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#fff',
        marginBottom: 20,
        textAlign: 'center',
    },
    modalInput: {
        backgroundColor: '#2D2D2D',
        borderRadius: 8,
        padding: 12,
        color: '#fff',
        fontSize: 14,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#444444',
    },
    modalButtons: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 8,
    },
    modalCancelButton: {
        flex: 1,
        padding: 12,
        borderRadius: 8,
        backgroundColor: '#2D2D2D',
        marginRight: 8,
        alignItems: 'center',
    },
    modalCancelText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    modalConfirmButton: {
        flex: 1,
        padding: 12,
        borderRadius: 8,
        backgroundColor: '#FFD700',
        marginLeft: 8,
        alignItems: 'center',
    },
    modalConfirmText: {
        color: '#121212',
        fontSize: 14,
        fontWeight: '600',
    },
    // Map Picker Styles
    mapModalContent: {
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        width: '95%',
        height: '80%',
        borderWidth: 1,
        borderColor: '#333333',
        overflow: 'hidden',
    },
    mapModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#333333',
    },
    closeButton: {
        padding: 4,
    },
    mapContainer: {
        flex: 1,
        borderRadius: 8,
        overflow: 'hidden',
    },
    map: {
        flex: 1,
    },
    markerContainer: {
        backgroundColor: 'transparent',
    },
    selectedCoords: {
        textAlign: 'center',
        color: '#FFD700',
        fontSize: 14,
        fontFamily: 'monospace',
        paddingVertical: 12,
        backgroundColor: '#2D2D2D',
    },
    modalButtonDisabled: {
        backgroundColor: '#4B5563',
    },
    inputLabel: {
        fontSize: 14,
        color: '#9CA3AF',
        marginBottom: 8,
        marginTop: 8,
    },
    helperText: {
        fontSize: 12,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 8,
        marginBottom: 16,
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
    passengerCard: {
        backgroundColor: '#2D2D2D',
        padding: 12,
        borderRadius: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#333333',
    },
    passengerCardSelected: {
        borderColor: '#FFD700',
    },
    passengerInfo: {
        flexDirection: 'row',
        alignItems: 'center',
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
    followButton: {
        backgroundColor: '#FFD700',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 6,
        marginTop: 8,
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 8,
        gap: 8,
    },
    navigateButton: {
        backgroundColor: '#22C55E',
        flexDirection: 'row',
        alignItems: 'center',
    },
    followButtonText: {
        color: '#121212',
        fontSize: 12,
        fontWeight: '600',
        textAlign: 'center',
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
