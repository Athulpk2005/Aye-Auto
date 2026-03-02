import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '../../backend/lib/supabase';

// Language translations
const translations = {
    en: {
        title: 'Aye Auto',
        subtitle: 'അയ് ഓട്ടോ',
        signIn: 'Sign In',
        signUp: 'Sign Up',
        signInSubtext: 'Welcome back! Please sign in',
        signUpSubtext: 'Create your account to get started',
        email: 'Email',
        emailPlaceholder: 'Enter your email',
        password: 'Password',
        passwordPlaceholder: 'Enter password',
        signInButton: 'Sign In',
        signUpButton: 'Sign Up',
        alreadyAccount: 'Already have an account? Sign In',
        noAccount: "Don't have an account? Sign Up",
        iAmA: 'I am a:',
        passenger: '🚶 Passenger',
        driver: '🚗 Driver',
    },
    ml: {
        title: 'അയ് ഓട്ടോയുടെ ആപ്പ്',
        subtitle: 'Aye Auto',
        signIn: 'സൈൻ ഇന്റെ',
        signUp: 'സൈൻ അപ്പ്',
        signInSubtext: 'തിരിച്ച് വരവിനായി സ്വാഗതം',
        signUpSubtext: 'അക്കൗണ്ട് സൃഷ്ടിക്കാനായി രജിസ്റ്റർ ചെയ്യുക',
        email: 'ഇമെയിൽ',
        emailPlaceholder: 'ഇമെയിൽ രജിസ്റ്റർ ചെയ്യുക',
        password: 'പാസ്‌വേഡ്',
        passwordPlaceholder: 'പാസ്‌വേഡ് നൽകുക',
        signInButton: 'പ്രവേശിക്കുക',
        signUpButton: 'രജിസ്റ്റർ ചെയ്യുക',
        alreadyAccount: 'ഇതിനകം അക്കൗണ്ട് ഉണ്ടോ? പ്രവേശിക്കുക',
        noAccount: 'അക്കൗണ്ട് ഇല്ലേ? രജിസ്റ്റർ ചെയ്യുക',
        iAmA: 'ഞാനൊരു:',
        passenger: '🚶 യാത്രക്കാരൻ',
        driver: '🚗 ഡ്രൈവറിന്റെ',
    },
};

export default function LoginScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [isSignUp, setIsSignUp] = useState(false);
    const [language, setLanguage] = useState<'en' | 'ml'>('en');
    const router = useRouter();

    const t = translations[language];

    // User type state for signup
    const [userType, setUserType] = useState<'passenger' | 'driver'>('passenger');

    const handleLogin = async () => {
        if (!email || !password) {
            Alert.alert('Error', 'Please enter email and password');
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
            Alert.alert('Error', error.message || 'Login failed');
        } finally {
            setLoading(false);
        }
    };

    const handleSignUp = async () => {
        if (!email || !password) {
            Alert.alert('Error', 'Please enter email and password');
            return;
        }

        if (password.length < 6) {
            Alert.alert('Error', 'Password must be at least 6 characters');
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

            Alert.alert('Success', 'Account created! Please sign in.', [
                { text: 'OK', onPress: () => setIsSignUp(false) }
            ]);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Signup failed');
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

                    <Text style={styles.title}>{t.title}</Text>
                    <Text style={styles.subtitle}>{t.subtitle}</Text>

                    {/* Dynamic Heading for Sign In / Sign Up */}
                    <View style={styles.headingContainer}>
                        <Text style={styles.heading}>
                            {isSignUp ? t.signUp : t.signIn}
                        </Text>
                        <Text style={styles.headingSubtext}>
                            {isSignUp ? t.signUpSubtext : t.signInSubtext}
                        </Text>
                    </View>

                    {/* User Type Toggle - Only show for Sign Up */}
                    {isSignUp && (
                        <View style={styles.userTypeContainer}>
                            <Text style={styles.userTypeLabel}>{t.iAmA}</Text>
                            <View style={styles.userTypeButtons}>
                                <TouchableOpacity
                                    style={[styles.userTypeButton, userType === 'passenger' && styles.userTypeButtonActive]}
                                    onPress={() => setUserType('passenger')}
                                >
                                    <Text style={[styles.userTypeText, userType === 'passenger' && styles.userTypeTextActive]}>
                                        {t.passenger}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.userTypeButton, userType === 'driver' && styles.userTypeButtonActive]}
                                    onPress={() => setUserType('driver')}
                                >
                                    <Text style={[styles.userTypeText, userType === 'driver' && styles.userTypeTextActive]}>
                                        {t.driver}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}

                    <View style={styles.form}>
                        <Text style={styles.label}>{t.email}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder={t.emailPlaceholder}
                            placeholderTextColor="#6B7280"
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                        />

                        <Text style={styles.label}>{t.password}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder={t.passwordPlaceholder}
                            placeholderTextColor="#6B7280"
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry
                        />

                        <TouchableOpacity
                            style={[styles.button, loading && styles.buttonDisabled]}
                            onPress={isSignUp ? handleSignUp : handleLogin}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text style={styles.buttonText}>
                                    {isSignUp ? t.signUpButton : t.signInButton}
                                </Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.switchButton}
                            onPress={() => setIsSignUp(!isSignUp)}
                        >
                            <Text style={styles.switchText}>
                                {isSignUp ? t.alreadyAccount : t.noAccount}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.languageToggle}>
                        <TouchableOpacity
                            onPress={() => setLanguage('en')}
                            style={language === 'en' ? styles.langActive : null}
                        >
                            <Text style={[styles.langText, language === 'en' && styles.langTextActive]}>English</Text>
                        </TouchableOpacity>
                        <Text style={styles.langDivider}> | </Text>
                        <TouchableOpacity
                            onPress={() => setLanguage('ml')}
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
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingVertical: 24,
    },
    content: {
        flex: 1,
        paddingHorizontal: 24,
        paddingTop: 80,
        paddingBottom: 100,
        justifyContent: 'center',
    },
    logo: {
        width: 140,
        height: 140,
        alignSelf: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        textAlign: 'center',
        color: '#FFD700',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 18,
        textAlign: 'center',
        color: '#9CA3AF',
        marginBottom: 32,
    },
    headingContainer: {
        backgroundColor: '#1E1E1E',
        padding: 20,
        borderRadius: 16,
        marginBottom: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
    },
    heading: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#FFD700',
        marginBottom: 4,
    },
    headingSubtext: {
        fontSize: 14,
        color: '#9CA3AF',
    },
    form: {
        backgroundColor: '#1E1E1E',
        padding: 24,
        borderRadius: 20,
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
        padding: 16,
        borderRadius: 12,
        fontSize: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#404040',
        color: '#FFFFFF',
    },
    button: {
        backgroundColor: '#FFD700',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    // User Type Toggle Styles
    userTypeContainer: {
        marginBottom: 20,
    },
    userTypeLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#D1D5DB',
        marginBottom: 12,
        textAlign: 'center',
    },
    userTypeButtons: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 12,
    },
    userTypeButton: {
        flex: 1,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 12,
        backgroundColor: '#2D2D2D',
        borderWidth: 2,
        borderColor: '#404040',
        alignItems: 'center',
    },
    userTypeButtonActive: {
        backgroundColor: '#2D2D2D',
        borderColor: '#FFD700',
    },
    userTypeText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#9CA3AF',
    },
    userTypeTextActive: {
        color: '#FFD700',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#121212',
        fontSize: 16,
        fontWeight: '700',
    },
    switchButton: {
        marginTop: 20,
        alignItems: 'center',
    },
    switchText: {
        color: '#FFD700',
        fontSize: 14,
        fontWeight: '600',
    },
    languageToggle: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: 40,
    },
    langText: {
        fontSize: 14,
        color: '#9CA3AF',
        padding: 8,
    },
    langTextActive: {
        color: '#FFD700',
        fontWeight: 'bold',
    },
    langActive: {
        backgroundColor: '#2D2D2D',
        borderRadius: 8,
    },
    langDivider: {
        color: '#4B5563',
    },
});
