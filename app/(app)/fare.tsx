import { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../backend/lib/supabase';
import { AppBar } from '../../components/AppBar';
import { useTranslation } from 'react-i18next';

// Language translations
const translations = {
    en: {
        title: 'Calculate Fare',
        subtitle: 'Estimate your fare',
    },
    ml: {
        title: 'നിരക്ക് കണക്കാക്കുക',
        subtitle: 'നിരക്ക് കണക്കാക്കുക',
    },
};

interface FareConfig {
    base_fare: number;
    per_km_rate: number;
    per_minute_rate: number;
    minimum_fare: number;
    night_surcharge: number;
}

export default function FareScreen() {
    const [pickup, setPickup] = useState('');
    const [dropoff, setDropoff] = useState('');
    const [distance, setDistance] = useState(0);
    const [loading, setLoading] = useState(false);
    const [fareConfig, setFareConfig] = useState<FareConfig | null>(null);
    const [estimatedFare, setEstimatedFare] = useState<number | null>(null);
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const language = i18n.language as 'en' | 'ml';
    const langText = translations[language];

    useEffect(() => {
        loadFareConfig();
    }, []);

    const loadFareConfig = async () => {
        const { data } = await supabase
            .from('fare_config')
            .select('*')
            .eq('is_active', true)
            .limit(1)
            .single();

        if (data) {
            setFareConfig(data);
        }
    };

    const calculateFare = async () => {
        if (!pickup || !dropoff) {
            return;
        }

        setLoading(true);
        try {
            // Get coordinates for pickup location
            const pickupCoords = await Location.geocodeAsync(pickup);
            const dropoffCoords = await Location.geocodeAsync(dropoff);

            if (pickupCoords.length === 0 || dropoffCoords.length === 0) {
                // Use default distance if geocoding fails
                setDistance(5);
                calculateFareAmount(5);
            } else {
                // Calculate distance using Haversine formula
                const dist = calculateDistance(
                    pickupCoords[0].latitude,
                    pickupCoords[0].longitude,
                    dropoffCoords[0].latitude,
                    dropoffCoords[0].longitude
                );
                setDistance(dist);
                calculateFareAmount(dist);
            }
        } catch (error) {
            console.error('Error calculating fare:', error);
            // Use default distance
            setDistance(5);
            calculateFareAmount(5);
        } finally {
            setLoading(false);
        }
    };

    const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 6371; // Earth's radius in km
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };

    const toRad = (deg: number) => deg * (Math.PI / 180);

    const calculateFareAmount = (dist: number) => {
        if (!fareConfig) return;

        let fare = fareConfig.base_fare;

        if (dist > 2) { // First 2km included in base fare
            fare += (dist - 2) * fareConfig.per_km_rate;
        }

        // Apply minimum fare
        if (fare < fareConfig.minimum_fare) {
            fare = fareConfig.minimum_fare;
        }

        // Check if night time (10 PM - 5 AM)
        const hour = new Date().getHours();
        if (hour >= 22 || hour < 5) {
            fare += fareConfig.night_surcharge;
        }

        setEstimatedFare(Math.round(fare));
    };

    return (
        <SafeAreaView style={styles.container}>
            <AppBar
                title={langText.title}
                subtitle={langText.subtitle}
                rightComponent={
                    <TouchableOpacity
                        style={styles.langButton}
                        onPress={() => i18n.changeLanguage(language === 'en' ? 'ml' : 'en')}
                    >
                        <Text style={styles.langButtonText}>
                            {language === 'en' ? 'ML' : 'EN'}
                        </Text>
                    </TouchableOpacity>
                }
            />
            <ScrollView style={styles.content}>
                <View style={styles.form}>
                    <Text style={styles.label}>Pickup Location</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter pickup address"
                        placeholderTextColor="#999"
                        value={pickup}
                        onChangeText={setPickup}
                    />

                    <Text style={styles.label}>Drop-off Location</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter destination"
                        placeholderTextColor="#999"
                        value={dropoff}
                        onChangeText={setDropoff}
                    />

                    <TouchableOpacity
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={calculateFare}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#fff" />
                        ) : (
                            <Text style={styles.buttonText}>Calculate Fare</Text>
                        )}
                    </TouchableOpacity>
                </View>

                {estimatedFare !== null && (
                    <View style={styles.resultCard}>
                        <Text style={styles.resultTitle}>Estimated Fare</Text>
                        <Text style={styles.fareAmount}>₹{estimatedFare}</Text>
                        <Text style={styles.distanceText}>
                            Distance: {distance.toFixed(1)} km
                        </Text>
                        <View style={styles.breakdown}>
                            <Text style={styles.breakdownText}>
                                Base Fare (2km): ₹{fareConfig?.base_fare || 25}
                            </Text>
                            <Text style={styles.breakdownText}>
                                Per km: ₹{fareConfig?.per_km_rate || 10}/km
                            </Text>
                            <Text style={styles.breakdownText}>
                                Minimum: ₹{fareConfig?.minimum_fare || 25}
                            </Text>
                        </View>
                    </View>
                )}

                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => router.back()}
                >
                    <Text style={styles.backButtonText}>← Back to Map</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    content: {
        flex: 1,
        padding: 24,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1a1a1a',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 16,
        color: '#666',
        textAlign: 'center',
        marginBottom: 24,
    },
    form: {
        backgroundColor: '#f8f8f8',
        padding: 20,
        borderRadius: 16,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
        marginBottom: 8,
        marginTop: 12,
    },
    input: {
        backgroundColor: '#fff',
        padding: 16,
        borderRadius: 12,
        fontSize: 16,
        borderWidth: 1,
        borderColor: '#ddd',
    },
    button: {
        backgroundColor: '#22c55e',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 20,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    resultCard: {
        backgroundColor: '#22c55e',
        padding: 24,
        borderRadius: 16,
        alignItems: 'center',
        marginTop: 24,
    },
    resultTitle: {
        fontSize: 16,
        color: '#fff',
        opacity: 0.9,
    },
    fareAmount: {
        fontSize: 48,
        fontWeight: 'bold',
        color: '#fff',
        marginVertical: 8,
    },
    distanceText: {
        fontSize: 14,
        color: '#fff',
        opacity: 0.9,
    },
    breakdown: {
        marginTop: 16,
        paddingTop: 16,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.3)',
    },
    breakdownText: {
        fontSize: 12,
        color: '#fff',
        opacity: 0.9,
        marginBottom: 4,
    },
    backButton: {
        marginTop: 24,
        alignItems: 'center',
    },
    backButtonText: {
        color: '#22c55e',
        fontSize: 16,
    },
    langButton: {
        backgroundColor: '#333333',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FFD700',
    },
    langButtonText: {
        color: '#FFD700',
        fontSize: 10,
        fontWeight: '600',
    },
});
