import { useState, useEffect } from 'react';
import { 
    View, 
    Text, 
    TextInput, 
    StyleSheet, 
    TouchableOpacity, 
    ActivityIndicator, 
    ScrollView,
    Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeInDown } from 'react-native-reanimated';
import { supabase } from '../../backend/lib/supabase';
import { AppBar } from '../../components/AppBar';
import { useTranslation } from 'react-i18next';
import { scale, verticalScale, fontScale } from '../../constants/dimensions';

const { width } = Dimensions.get('window');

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
            const pickupCoords = await Location.geocodeAsync(pickup);
            const dropoffCoords = await Location.geocodeAsync(dropoff);

            if (pickupCoords.length === 0 || dropoffCoords.length === 0) {
                setDistance(5);
                calculateFareAmount(5);
            } else {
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
            setDistance(5);
            calculateFareAmount(5);
        } finally {
            setLoading(false);
        }
    };

    const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 6371;
        const dLat = (lat2 - lat1) * (Math.PI / 180);
        const dLon = (lon2 - lon1) * (Math.PI / 180);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };

    const calculateFareAmount = (dist: number) => {
        if (!fareConfig) return;

        let fare = fareConfig.base_fare;
        if (dist > 2) {
            fare += (dist - 2) * fareConfig.per_km_rate;
        }
        if (fare < fareConfig.minimum_fare) {
            fare = fareConfig.minimum_fare;
        }
        const hour = new Date().getHours();
        if (hour >= 22 || hour < 5) {
            fare += fareConfig.night_surcharge;
        }
        setEstimatedFare(Math.round(fare));
    };

    return (
        <SafeAreaView style={styles.container}>
            <AppBar
                title={t('fare.title')}
                subtitle={t('fare.subtitle')}
            />
            <ScrollView 
                style={styles.content}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <Animated.View entering={FadeInUp.delay(200)} style={styles.formCard}>
                    <View style={styles.inputGroup}>
                        <View style={styles.iconContainer}>
                            <Ionicons name="location-outline" size={20} color="#FFD700" />
                            <View style={styles.dotLine} />
                            <Ionicons name="pin-outline" size={20} color="#EF4444" />
                        </View>
                        <View style={styles.inputsWrapper}>
                            <Text style={styles.label}>{t('fare.origin')}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Where from?"
                                placeholderTextColor="#555"
                                value={pickup}
                                onChangeText={setPickup}
                            />
                            <View style={styles.divider} />
                            <Text style={styles.label}>{t('fare.destination')}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Where to?"
                                placeholderTextColor="#555"
                                value={dropoff}
                                onChangeText={setDropoff}
                            />
                        </View>
                    </View>

                    <TouchableOpacity
                        style={[styles.calculateButton, loading && styles.buttonDisabled]}
                        onPress={calculateFare}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#121212" />
                        ) : (
                            <>
                                <Text style={styles.calculateButtonText}>{t('fare.calculate')}</Text>
                                <Ionicons name="calculator-outline" size={20} color="#121212" style={{marginLeft: 8}} />
                            </>
                        )}
                    </TouchableOpacity>
                </Animated.View>

                {estimatedFare !== null && (
                    <Animated.View 
                        entering={FadeInUp}
                        style={styles.resultCard}
                    >
                        <Text style={styles.resultTitle}>{t('fare.estimatedFare')}</Text>
                        <Text style={styles.fareAmount}>₹{estimatedFare}</Text>
                        
                        <View style={styles.statsRow}>
                            <View style={styles.statBox}>
                                <Text style={styles.statLabel}>{t('fare.distance')}</Text>
                                <Text style={styles.statValue}>{distance.toFixed(1)} km</Text>
                            </View>
                            <View style={styles.statDivider} />
                            <View style={styles.statBox}>
                                <Text style={styles.statLabel}>Min Fare</Text>
                                <Text style={styles.statValue}>₹{fareConfig?.minimum_fare}</Text>
                            </View>
                        </View>

                        <View style={styles.infoBox}>
                            <Ionicons name="information-circle-outline" size={16} color="#FFD700" />
                            <Text style={styles.infoText}>
                                Standard rates apply. Final fare may vary based on traffic.
                            </Text>
                        </View>
                    </Animated.View>
                )}

                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => router.back()}
                >
                    <Ionicons name="arrow-back" size={16} color="#9CA3AF" />
                    <Text style={styles.backButtonText}>{t('common.back')}</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    scrollContent: {
        paddingBottom: verticalScale(40),
    },
    content: {
        flex: 1,
    },
    formCard: {
        backgroundColor: '#1E1E1E',
        marginHorizontal: scale(24),
        marginTop: verticalScale(24),
        padding: scale(20),
        borderRadius: scale(28),
        borderWidth: 1,
        borderColor: '#262626',
    },
    inputGroup: {
        flexDirection: 'row',
    },
    iconContainer: {
        alignItems: 'center',
        paddingTop: 12,
        marginRight: 12,
    },
    dotLine: {
        width: 1,
        flex: 1,
        backgroundColor: '#333',
        marginVertical: 4,
        borderStyle: 'dashed',
    },
    inputsWrapper: {
        flex: 1,
    },
    label: {
        fontSize: fontScale(12),
        fontWeight: '700',
        color: '#9CA3AF',
        marginBottom: 4,
        textTransform: 'uppercase',
    },
    input: {
        fontSize: fontScale(16),
        color: '#fff',
        paddingVertical: 8,
    },
    divider: {
        height: 1,
        backgroundColor: '#262626',
        marginVertical: 12,
    },
    calculateButton: {
        backgroundColor: '#FFD700',
        flexDirection: 'row',
        paddingVertical: 16,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: verticalScale(20),
        shadowColor: '#FFD700',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    calculateButtonText: {
        color: '#121212',
        fontSize: fontScale(16),
        fontWeight: '900',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    resultCard: {
        backgroundColor: '#1E1E1E',
        marginHorizontal: scale(24),
        marginTop: verticalScale(24),
        padding: scale(24),
        borderRadius: scale(32),
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#262626',
    },
    resultTitle: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    fareAmount: {
        fontSize: fontScale(56),
        fontWeight: '900',
        color: '#FFD700',
        marginVertical: 12,
        letterSpacing: -2,
    },
    statsRow: {
        flexDirection: 'row',
        backgroundColor: '#262626',
        borderRadius: 20,
        padding: 16,
        width: '100%',
        marginTop: 8,
    },
    statBox: {
        flex: 1,
        alignItems: 'center',
    },
    statDivider: {
        width: 1,
        height: '100%',
        backgroundColor: '#333',
    },
    statLabel: {
        fontSize: fontScale(10),
        color: '#9CA3AF',
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 4,
    },
    statValue: {
        fontSize: fontScale(16),
        color: '#fff',
        fontWeight: '800',
    },
    infoBox: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 20,
        backgroundColor: 'rgba(255, 215, 0, 0.05)',
        padding: 12,
        borderRadius: 14,
    },
    infoText: {
        fontSize: fontScale(11),
        color: '#888',
        marginLeft: 8,
        flex: 1,
    },
    backButton: {
        flexDirection: 'row',
        marginTop: verticalScale(32),
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
    },
    backButtonText: {
        color: '#9CA3AF',
        fontSize: fontScale(14),
        fontWeight: '700',
        marginLeft: 8,
    },
});
