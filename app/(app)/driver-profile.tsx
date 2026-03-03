import { useState, useEffect } from 'react';
import { 
    View, 
    Text, 
    TextInput, 
    StyleSheet, 
    TouchableOpacity, 
    ScrollView, 
    Alert, 
    ActivityIndicator,
    Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { FadeInUp, FadeInDown } from 'react-native-reanimated';
import { supabase } from '../../backend/lib/supabase';
import { authService } from '../../backend/services/authService';
import { locationService } from '../../backend/services/locationService';
import { driverService } from '../../backend/services/driverService';
import { BottomTabs } from '../../components/BottomTabs';
import { AppBar } from '../../components/AppBar';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { scale, verticalScale, fontScale } from '../../constants/dimensions';

export default function DriverProfileScreen() {
    const { loading: authLoading, profile: cachedProfile, refreshProfile } = useAuth();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [fullName, setFullName] = useState('');
    const [vehicleNumber, setVehicleNumber] = useState('');
    const [vehicleModel, setVehicleModel] = useState('');
    const [phone, setPhone] = useState('');
    const [existingProfile, setExistingProfile] = useState<any>(null);
    const router = useRouter();
    const { t, i18n } = useTranslation();

    const changeLanguage = (lng: string) => {
        i18n.changeLanguage(lng);
    };

    useEffect(() => {
        if (cachedProfile) {
            setExistingProfile(cachedProfile);
            setFullName(cachedProfile.full_name || '');
            setVehicleNumber(cachedProfile.vehicle_number || '');
            setVehicleModel(cachedProfile.vehicle_model || '');
            setPhone(cachedProfile.phone || '');
        }
    }, [cachedProfile]);

    const handleSaveProfile = async () => {
        if (!fullName.trim()) {
            Alert.alert(t('common.error'), 'Please enter your name');
            return;
        }

        if (!vehicleNumber.trim()) {
            Alert.alert(t('common.error'), 'Please enter your auto number');
            return;
        }

        if (phone.trim() && phone.trim().length !== 10) {
            Alert.alert(t('common.error'), 'Phone number must be exactly 10 digits');
            return;
        }

        setSaving(true);
        try {
            if (!existingProfile) {
                Alert.alert(t('common.error'), 'User not found');
                return;
            }

            await supabase
                .from('profiles')
                .update({
                    full_name: fullName,
                    vehicle_number: vehicleNumber,
                    vehicle_model: vehicleModel || null,
                    phone: phone || null,
                    user_type: 'driver',
                })
                .eq('id', existingProfile.id);

            await refreshProfile();
            Alert.alert(t('common.success'), t('profile.profileSaved') || 'Profile saved!');
        } catch (error: any) {
            Alert.alert(t('common.error'), error.message || 'Failed to save profile');
        } finally {
            setSaving(false);
        }
    };

    const handleSignOut = async () => {
        Alert.alert(
            t('common.signOut'),
            t('common.signOutConfirm'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.signOut'),
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            locationService.stopWatchingLocation();
                            if (cachedProfile) {
                                await driverService.clearDriverLocation(cachedProfile.id);
                            }
                        } catch (error) {
                            console.error('Error stopping location tracking:', error);
                        }
                        await authService.signOut();
                        router.replace('/(auth)/login');
                    }
                },
            ]
        );
    };

    if (loading || authLoading) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#FFD700" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <AppBar
                title={t('profile.title')}
                subtitle={t('profile.subtitle')}
            />
            <ScrollView 
                style={styles.content}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <Animated.View entering={FadeInUp.delay(200)} style={styles.avatarSection}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                            {fullName ? fullName.charAt(0).toUpperCase() : 'D'}
                        </Text>
                    </View>
                    <Text style={styles.avatarSubtext}>
                        {t('auth.driver')}
                    </Text>
                </Animated.View>

                <Animated.View entering={FadeInUp.delay(400)} style={styles.formCard}>
                    <Text style={styles.formLabel}>{t('profile.fullName')}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="John Doe"
                        placeholderTextColor="#555"
                        value={fullName}
                        onChangeText={setFullName}
                    />

                    <Text style={styles.formLabel}>{t('profile.autoNumber')}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="KL 01 AB 1234"
                        placeholderTextColor="#555"
                        value={vehicleNumber}
                        onChangeText={setVehicleNumber}
                        autoCapitalize="characters"
                    />

                    <Text style={styles.formLabel}>{t('profile.autoModel')}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Bajaj RE"
                        placeholderTextColor="#555"
                        value={vehicleModel}
                        onChangeText={setVehicleModel}
                    />

                    <Text style={styles.formLabel}>{t('profile.phone')} (10 Digits)</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Phone Number"
                        placeholderTextColor="#555"
                        value={phone}
                        onChangeText={setPhone}
                        keyboardType="phone-pad"
                        maxLength={10}
                    />

                    <TouchableOpacity
                        style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                        onPress={handleSaveProfile}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#121212" />
                        ) : (
                            <Text style={styles.saveButtonText}>
                                {t('profile.saveProfile')}
                            </Text>
                        )}
                    </TouchableOpacity>
                </Animated.View>

                <Animated.View entering={FadeInUp.delay(600)} style={styles.settingsCard}>
                    <Text style={styles.formLabel}>{t('common.language') || 'Language'}</Text>
                    <View style={styles.languageToggle}>
                        <TouchableOpacity
                            style={[styles.langButton, i18n.language === 'en' && styles.langButtonActive]}
                            onPress={() => changeLanguage('en')}
                        >
                            <Text style={[styles.langText, i18n.language === 'en' && styles.langTextActive]}>English</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.langButton, i18n.language === 'ml' && styles.langButtonActive]}
                            onPress={() => changeLanguage('ml')}
                        >
                            <Text style={[styles.langText, i18n.language === 'ml' && styles.langTextActive]}>മലയാളം</Text>
                        </TouchableOpacity>
                    </View>
                </Animated.View>

                <Animated.View entering={FadeInUp.delay(700)} style={styles.actionsContainer}>
                    <TouchableOpacity
                        style={styles.signOutButton}
                        onPress={handleSignOut}
                    >
                        <Ionicons name="log-out-outline" size={20} color="#EF4444" />
                        <Text style={styles.signOutText}>{t('common.signOut')}</Text>
                    </TouchableOpacity>
                </Animated.View>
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
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollContent: {
        paddingBottom: verticalScale(120),
    },
    content: {
        flex: 1,
    },
    avatarSection: {
        alignItems: 'center',
        marginTop: verticalScale(32),
        marginBottom: verticalScale(24),
    },
    avatar: {
        width: scale(100),
        height: scale(100),
        borderRadius: scale(50),
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
        shadowColor: '#FFD700',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 12,
        elevation: 8,
    },
    avatarText: {
        fontSize: fontScale(40),
        fontWeight: '900',
        color: '#121212',
    },
    avatarSubtext: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    formCard: {
        backgroundColor: '#1E1E1E',
        marginHorizontal: scale(24),
        padding: scale(24),
        borderRadius: scale(28),
        borderWidth: 1,
        borderColor: '#262626',
    },
    formLabel: {
        fontSize: fontScale(12),
        fontWeight: '700',
        color: '#9CA3AF',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: '#2D2D2D',
        borderRadius: 14,
        padding: 14,
        color: '#fff',
        fontSize: fontScale(15),
        marginBottom: verticalScale(20),
        borderWidth: 1,
        borderColor: '#333',
    },
    saveButton: {
        backgroundColor: '#FFD700',
        paddingVertical: 16,
        borderRadius: 16,
        alignItems: 'center',
        marginTop: verticalScale(8),
        shadowColor: '#FFD700',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    saveButtonDisabled: {
        opacity: 0.6,
    },
    saveButtonText: {
        color: '#121212',
        fontSize: fontScale(16),
        fontWeight: '900',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    actionsContainer: {
        marginTop: verticalScale(24),
        paddingHorizontal: scale(24),
    },
    signOutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
    },
    signOutText: {
        color: '#EF4444',
        fontSize: fontScale(16),
        fontWeight: '700',
        marginLeft: 8,
    },
    settingsCard: {
        backgroundColor: '#1E1E1E',
        marginHorizontal: scale(24),
        marginTop: verticalScale(20),
        padding: scale(24),
        borderRadius: scale(28),
        borderWidth: 1,
        borderColor: '#262626',
    },
    languageToggle: {
        flexDirection: 'row',
        backgroundColor: '#2D2D2D',
        borderRadius: 14,
        padding: 4,
        marginTop: 8,
    },
    langButton: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 10,
    },
    langButtonActive: {
        backgroundColor: '#FFD700',
    },
    langText: {
        fontSize: fontScale(14),
        fontWeight: '700',
        color: '#fff',
    },
    langTextActive: {
        color: '#121212',
    },
});
