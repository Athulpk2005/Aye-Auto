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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeInDown } from 'react-native-reanimated';
import { supabase } from '../../backend/lib/supabase';
import { authService } from '../../backend/services/authService';
import { AppBar } from '../../components/AppBar';
import { BottomTabs } from '../../components/BottomTabs';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { scale, verticalScale, fontScale } from '../../constants/dimensions';

export default function ProfileScreen() {
    const { profile: cachedProfile, loading: authLoading, refreshProfile } = useAuth();
    const [loading, setLoading] = useState(false);
    const [userType, setUserType] = useState<'passenger' | 'driver'>('passenger');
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
            setUserType(cachedProfile.user_type || 'passenger');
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

        if (userType === 'driver' && !vehicleNumber.trim()) {
            Alert.alert(t('common.error'), 'Please enter your auto number');
            return;
        }

        if (phone.trim() && phone.trim().length !== 10) {
            Alert.alert(t('common.error'), 'Phone number must be exactly 10 digits');
            return;
        }

        setLoading(true);
        try {
            if (!existingProfile) {
                Alert.alert(t('common.error'), 'User not found');
                return;
            }

            await (supabase
                .from('profiles')
                .update({
                    full_name: fullName,
                    user_type: userType,
                    phone: phone || null,
                    vehicle_number: userType === 'driver' ? vehicleNumber : null,
                    vehicle_model: userType === 'driver' ? vehicleModel : null,
                })
                .eq('id', existingProfile.id) as any);

            await refreshProfile();
            Alert.alert(t('common.success'), 'Profile updated!');
        } catch (error: any) {
            Alert.alert(t('common.error'), error.message || 'Failed to save profile');
        } finally {
            setLoading(false);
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
                        await authService.signOut();
                        router.replace('/(auth)/login');
                    }
                },
            ]
        );
    };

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
                {/* Header Avatar */}
                <Animated.View entering={FadeInUp.delay(200)} style={styles.header}>
                    <View style={styles.avatarContainer}>
                        <Text style={styles.avatarText}>
                            {fullName ? fullName.charAt(0).toUpperCase() : '?'}
                        </Text>
                    </View>
                    <Text style={styles.displayName}>{fullName || t('profile.title')}</Text>
                    <Text style={styles.displayRole}>{userType === 'driver' ? t('auth.driver') : t('auth.passenger')}</Text>
                </Animated.View>

                {/* User Type Toggle */}
                <Animated.View entering={FadeInUp.delay(400)} style={styles.sectionContainer}>
                    <Text style={styles.sectionLabel}>{t('auth.iAmA')}</Text>
                    <View style={styles.userTypeButtons}>
                        <TouchableOpacity
                            style={[
                                styles.userTypeButton,
                                userType === 'passenger' && styles.userTypeButtonActive
                            ]}
                            onPress={() => setUserType('passenger')}
                        >
                            <Ionicons 
                                name="person-outline" 
                                size={scale(24)} 
                                color={userType === 'passenger' ? '#FFD700' : '#888'} 
                            />
                            <Text style={[
                                styles.userTypeText,
                                userType === 'passenger' && styles.userTypeTextActive
                            ]}>
                                {t('auth.passenger')}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                styles.userTypeButton,
                                userType === 'driver' && styles.userTypeButtonActive
                            ]}
                            onPress={() => setUserType('driver')}
                        >
                            <Ionicons 
                                name="car-outline" 
                                size={scale(24)} 
                                color={userType === 'driver' ? '#FFD700' : '#888'} 
                            />
                            <Text style={[
                                styles.userTypeText,
                                userType === 'driver' && styles.userTypeTextActive
                            ]}>
                                {t('auth.driver')}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </Animated.View>

                {/* Form */}
                <Animated.View entering={FadeInUp.delay(600)} style={styles.formCard}>
                    <Text style={styles.formLabel}>{t('profile.fullName')}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="John Doe"
                        placeholderTextColor="#555"
                        value={fullName}
                        onChangeText={setFullName}
                    />

                    {userType === 'driver' && (
                        <Animated.View entering={FadeInDown}>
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
                                placeholder="Bajaj RE / Ape City"
                                placeholderTextColor="#555"
                                value={vehicleModel}
                                onChangeText={setVehicleModel}
                            />
                        </Animated.View>
                    )}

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
                        style={[styles.saveButton, loading && styles.buttonDisabled]}
                        onPress={handleSaveProfile}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#121212" />
                        ) : (
                            <Text style={styles.saveButtonText}>
                                {t('profile.saveProfile')}
                            </Text>
                        )}
                    </TouchableOpacity>
                </Animated.View>

                <Animated.View entering={FadeInUp.delay(700)} style={styles.settingsCard}>
                    <Text style={styles.formLabel}>{t('Choose Language') || 'Language'}</Text>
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

                {/* Navigation Actions */}
                <Animated.View entering={FadeInUp.delay(800)} style={styles.actionsContainer}>
                    <TouchableOpacity
                        style={styles.navButton}
                        onPress={() => {
                            if (userType === 'driver') {
                                router.push('/(app)/driver');
                            } else {
                                router.push('/(app)/home');
                            }
                        }}
                    >
                        <Text style={styles.navButtonText}>
                            {t('common.back')} {t('common.to')} {userType === 'driver' ? t('auth.driver') : t('auth.passenger')} {t('driver.title')}
                        </Text>
                        <Ionicons name="arrow-forward" size={18} color="#FFD700" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.signOutButton}
                        onPress={handleSignOut}
                    >
                        <Ionicons name="log-out-outline" size={20} color="#EF4444" />
                        <Text style={styles.signOutText}>{t('common.signOut')}</Text>
                    </TouchableOpacity>
                </Animated.View>
            </ScrollView>

            <BottomTabs language={i18n.language as 'en' | 'ml'} role={userType} />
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
    header: {
        alignItems: 'center',
        marginTop: verticalScale(32),
        marginBottom: verticalScale(24),
    },
    avatarContainer: {
        width: scale(90),
        height: scale(90),
        borderRadius: scale(45),
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
        shadowColor: '#FFD700',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 12,
        elevation: 8,
    },
    avatarText: {
        fontSize: fontScale(36),
        fontWeight: '900',
        color: '#121212',
    },
    displayName: {
        fontSize: fontScale(22),
        fontWeight: '800',
        color: '#fff',
        letterSpacing: -0.5,
    },
    displayRole: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        marginTop: 4,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    sectionContainer: {
        paddingHorizontal: scale(24),
        marginBottom: verticalScale(28),
    },
    sectionLabel: {
        fontSize: fontScale(13),
        fontWeight: '700',
        color: '#9CA3AF',
        marginBottom: 12,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    userTypeButtons: {
        flexDirection: 'row',
        gap: scale(12),
    },
    userTypeButton: {
        flex: 1,
        paddingVertical: verticalScale(16),
        borderRadius: scale(20),
        backgroundColor: '#1E1E1E',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#262626',
    },
    userTypeButtonActive: {
        backgroundColor: 'rgba(255, 215, 0, 0.1)',
        borderColor: '#FFD700',
    },
    userTypeText: {
        fontSize: fontScale(14),
        color: '#888',
        fontWeight: '600',
        marginTop: 8,
    },
    userTypeTextActive: {
        color: '#FFD700',
        fontWeight: '800',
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
    buttonDisabled: {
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
        marginTop: verticalScale(32),
        paddingHorizontal: scale(24),
    },
    navButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#262626',
    },
    navButtonText: {
        color: '#FFD700',
        fontSize: fontScale(14),
        fontWeight: '700',
        marginRight: 8,
    },
    signOutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: verticalScale(24),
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
