import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Image, KeyboardAvoidingView, Platform, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeInDown } from 'react-native-reanimated';
import { supabase } from '../../backend/lib/supabase';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { scale, verticalScale, fontScale } from '../../constants/dimensions';

const { width } = Dimensions.get('window');

export default function LoginScreen() {
    const { t } = useTranslation();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [isSignUp, setIsSignUp] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [language, setLanguage] = useState<'en' | 'ml'>(i18n.language as 'en' | 'ml');
    const router = useRouter();

    // User type state for signup
    const [userType, setUserType] = useState<'passenger' | 'driver'>('passenger');

    const handleLogin = async () => {
        if (!email || !password) {
            Alert.alert(t('common.error'), t('auth.enterEmailPassword'));
            return;
        }

        setLoading(true);
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (error) throw error;

            if (data.user) {
                // Check if profile exists
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', data.user.id)
                    .single();

                if (profile) {
                    // Navigate based on user type
                    if (profile.user_type === 'driver') {
                        router.replace('/(app)/driver');
                    } else {
                        router.replace('/(app)/home');
                    }
                } else {
                    router.replace('/(app)/profile');
                }
            }
        } catch (error: any) {
            Alert.alert(t('common.error'), error.message || t('auth.loginFailed'));
        } finally {
            setLoading(false);
        }
    };

    const handleSignUp = async () => {
        if (!email || !password) {
            Alert.alert(t('common.error'), t('auth.enterEmailPassword'));
            return;
        }

        if (password.length < 6) {
            Alert.alert(t('common.error'), t('auth.passwordLength'));
            return;
        }

        setLoading(true);
        try {
            // Sign up the user with user type in metadata
            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        user_type: userType,
                    }
                }
            });

            if (error) throw error;

            Alert.alert(t('common.success'), t('auth.accountCreated'), [
                { text: t('common.ok'), onPress: () => setIsSignUp(false) }
            ]);
        } catch (error: any) {
            Alert.alert(t('common.error'), error.message || t('auth.signupFailed'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardView}
            >
                <View style={styles.content}>
                    {/* Logo */}
                    <Image
                        source={require('../../assets/images/ayeauto-logo.png')}
                        style={styles.logo}
                        resizeMode="contain"
                    />

                    <Text style={styles.title}>{t('auth.title')}</Text>
                    {/* Dynamic Heading for Sign In / Sign Up */}
                    <View style={styles.headingContainer}>
                        <Text style={styles.heading}>
                            {isSignUp ? t('auth.signUp') : t('auth.signIn')}
                        </Text>
                        <Text style={styles.headingSubtext}>
                            {isSignUp ? t('auth.signUpSubtext') : t('auth.signInSubtext')}
                        </Text>
                    </View>

                    {/* User Type Toggle - Only show for Sign Up */}
                    {isSignUp && (
                        <View style={styles.userTypeContainer}>
                            <Text style={styles.userTypeLabel}>{t('auth.iAmA')}</Text>
                            <View style={styles.userTypeButtons}>
                                <TouchableOpacity
                                    style={[styles.userTypeButton, userType === 'passenger' && styles.userTypeButtonActive]}
                                    onPress={() => setUserType('passenger')}
                                >
                                    <Ionicons
                                        name="person-outline"
                                        size={18}
                                        color={userType === 'passenger' ? '#FFD700' : '#9CA3AF'}
                                        style={{ marginRight: 6 }}
                                    />
                                    <Text style={[styles.userTypeText, userType === 'passenger' && styles.userTypeTextActive]}>
                                        {t('auth.passenger')}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.userTypeButton, userType === 'driver' && styles.userTypeButtonActive]}
                                    onPress={() => setUserType('driver')}
                                >
                                    <Ionicons
                                        name="car-outline"
                                        size={18}
                                        color={userType === 'driver' ? '#FFD700' : '#9CA3AF'}
                                        style={{ marginRight: 6 }}
                                    />
                                    <Text style={[styles.userTypeText, userType === 'driver' && styles.userTypeTextActive]}>
                                        {t('auth.driver')}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}

                    <View style={styles.form}>
                        <Text style={styles.label}>{t('auth.email')}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder={t('auth.emailPlaceholder')}
                            placeholderTextColor="#6B7280"
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                        />

                        <Text style={styles.label}>{t('auth.password')}</Text>
                        <View style={styles.passwordContainer}>
                            <TextInput
                                style={styles.passwordInput}
                                placeholder={t('auth.passwordPlaceholder')}
                                placeholderTextColor="#6B7280"
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry={!showPassword}
                            />
                            <TouchableOpacity
                                style={styles.eyeButton}
                                onPress={() => setShowPassword(!showPassword)}
                            >
                                <Ionicons
                                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                                    size={22}
                                    color="#9CA3AF"
                                />
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={[styles.button, loading && styles.buttonDisabled]}
                            onPress={isSignUp ? handleSignUp : handleLogin}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text style={styles.buttonText}>
                                    {isSignUp ? t('auth.signUpButton') : t('auth.signInButton')}
                                </Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.switchButton}
                            onPress={() => setIsSignUp(!isSignUp)}
                        >
                            <Text style={styles.switchText}>
                                {isSignUp ? t('auth.alreadyAccount') : t('auth.noAccount').split('?')[0]}?
                            </Text>
                            <Text style={styles.switchButtonText}>
                                {isSignUp ? t('auth.signIn') : t('auth.signUp')}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.languageToggle}>
                        <TouchableOpacity
                            onPress={() => {
                                setLanguage('en');
                                i18n.changeLanguage('en');
                            }}
                            style={language === 'en' ? styles.langActive : null}
                        >
                            <Text style={[styles.langText, language === 'en' && styles.langTextActive]}>English</Text>
                        </TouchableOpacity>
                        <Text style={styles.langDivider}> | </Text>
                        <TouchableOpacity
                            onPress={() => {
                                setLanguage('ml');
                                i18n.changeLanguage('ml');
                            }}
                            style={language === 'ml' ? styles.langActive : null}
                        >
                            <Text style={[styles.langText, language === 'ml' && styles.langTextActive]}>മലയാളം</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    keyboardView: {
        flex: 1,
    },
    content: {
        flex: 1,
        paddingHorizontal: scale(28),
        paddingTop: verticalScale(40),
        paddingBottom: verticalScale(20),
    },
    logo: {
        width: scale(100),
        height: scale(100),
        alignSelf: 'center',
        marginBottom: verticalScale(8),
    },
    title: {
        fontSize: fontScale(32),
        fontWeight: '900',
        color: '#FFD700',
        textAlign: 'center',
        letterSpacing: -1,
    },
    subtitle: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        textAlign: 'center',
        marginTop: verticalScale(4),
        fontWeight: '500',
    },
    headingContainer: {
        marginTop: verticalScale(32),
        marginBottom: verticalScale(24),
    },
    heading: {
        fontSize: fontScale(24),
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: -0.5,
    },
    headingSubtext: {
        fontSize: fontScale(14),
        color: '#9CA3AF',
        marginTop: 4,
        fontWeight: '500',
    },
    form: {
        backgroundColor: '#1E1E1E',
        padding: scale(24),
        borderRadius: scale(28),
        borderWidth: 1,
        borderColor: '#262626',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 10,
    },
    userTypeContainer: {
        marginBottom: verticalScale(20),
    },
    userTypeLabel: {
        fontSize: fontScale(13),
        fontWeight: '700',
        color: '#9CA3AF',
        marginBottom: 10,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    userTypeButtons: {
        flexDirection: 'row',
        gap: scale(12),
    },
    userTypeButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#2D2D2D',
        paddingVertical: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#333',
    },
    userTypeButtonActive: {
        backgroundColor: 'rgba(255, 215, 0, 0.1)',
        borderColor: '#FFD700',
    },
    userTypeText: {
        fontSize: fontScale(14),
        fontWeight: '600',
        color: '#9CA3AF',
    },
    userTypeTextActive: {
        color: '#FFD700',
        fontWeight: '700',
    },
    label: {
        fontSize: fontScale(13),
        fontWeight: '700',
        color: '#9CA3AF',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: '#2D2D2D',
        borderRadius: 12,
        padding: 14,
        color: '#fff',
        fontSize: fontScale(15),
        marginBottom: verticalScale(20),
        borderWidth: 1,
        borderColor: '#333',
    },
    passwordContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#2D2D2D',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#333',
        marginBottom: verticalScale(24),
    },
    passwordInput: {
        flex: 1,
        padding: 14,
        color: '#fff',
        fontSize: fontScale(15),
    },
    eyeButton: {
        paddingHorizontal: 14,
    },
    button: {
        backgroundColor: '#FFD700',
        paddingVertical: 16,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#FFD700',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#121212',
        fontSize: fontScale(16),
        fontWeight: '900',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    switchContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: verticalScale(24),
    },
    switchText: {
        color: '#9CA3AF',
        fontSize: fontScale(16),
        fontWeight: '600',
    },
    switchButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: verticalScale(24),
    },
    switchButtonText: {
        color: '#FFD700',
        fontSize: fontScale(16),
        fontWeight: '900',
    },
    footer: {
        marginTop: 'auto',
        alignItems: 'center',
        paddingVertical: 20,
    },
    footerText: {
        color: '#4B5563',
        fontSize: fontScale(12),
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    languageToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: verticalScale(32),
        backgroundColor: '#1E1E1E',
        padding: 4,
        borderRadius: 12,
        alignSelf: 'center',
        borderWidth: 1,
        borderColor: '#262626',
    },
    langActive: {
        backgroundColor: '#FFD700',
        borderRadius: 8,
    },
    langText: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        fontSize: fontScale(13),
        fontWeight: '700',
        color: '#9CA3AF',
    },
    langTextActive: {
        color: '#121212',
    },
    langDivider: {
        color: '#333',
        fontSize: fontScale(13),
    },
});
