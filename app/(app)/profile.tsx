import { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '../../backend/lib/supabase';
import { authService } from '../../backend/services/authService';
import { AppBar } from '../../components/AppBar';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

// Language translations
const translations = {
    en: {
        title: 'Profile',
        subtitle: 'Profile Settings',
    },
    ml: {
        title: 'പ്രൊഫൈൽ',
        subtitle: 'പ്രൊഫൈൽ സജ്ജമാക്കലുകൾ',
    },
};

export default function ProfileScreen() {
    const { profile: cachedProfile, loading: authLoading, refreshProfile } = useAuth();
    const [loading, setLoading] = useState(false);
    const [userType, setUserType] = useState<'passenger' | 'driver'>('passenger');
    const [fullName, setFullName] = useState('');
    const [vehicleNumber, setVehicleNumber] = useState('');
    const [vehicleModel, setVehicleModel] = useState('');
    const [existingProfile, setExistingProfile] = useState<any>(null);
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const language = i18n.language as 'en' | 'ml';
    const langText = translations[language];

    // Use cached profile data when available
    useEffect(() => {
        if (cachedProfile) {
            setExistingProfile(cachedProfile);
            setUserType(cachedProfile.user_type || 'passenger');
            setFullName(cachedProfile.full_name || '');
            setVehicleNumber(cachedProfile.vehicle_number || '');
            setVehicleModel(cachedProfile.vehicle_model || '');
        }
    }, [cachedProfile]);

    const handleSaveProfile = async () => {
        if (!fullName.trim()) {
            Alert.alert('Error', 'Please enter your name');
            return;
        }

        if (userType === 'driver' && !vehicleNumber.trim()) {
            Alert.alert('Error', 'Please enter your vehicle number');
            return;
        }

        setLoading(true);
        try {
            if (!existingProfile) {
                Alert.alert('Error', 'User not found');
                return;
            }

            // Update existing profile
            await (supabase
                .from('profiles')
                .update({
                    full_name: fullName,
                    user_type: userType,
                    vehicle_number: userType === 'driver' ? vehicleNumber : null,
                    vehicle_model: userType === 'driver' ? vehicleModel : null,
                })
                .eq('id', existingProfile.id) as any);

            // Refresh the cached profile
            await refreshProfile();

            Alert.alert('Success', 'Profile updated!', [
                { text: 'OK' }
            ]);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to save profile');
        } finally {
            setLoading(false);
        }
    };

    const switchToDriver = () => {
        setUserType('driver');
    };

    const switchToPassenger = () => {
        setUserType('passenger');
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
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.avatarContainer}>
                        <Text style={styles.avatarText}>
                            {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
                        </Text>
                    </View>
                </View>

                {/* User Type Toggle */}
                <View style={styles.userTypeContainer}>
                    <Text style={styles.sectionLabel}>I am a:</Text>
                    <View style={styles.userTypeButtons}>
                        <TouchableOpacity
                            style={[
                                styles.userTypeButton,
                                userType === 'passenger' && styles.userTypeButtonActive
                            ]}
                            onPress={switchToPassenger}
                        >
                            <Text style={styles.userTypeIcon}>🚶</Text>
                            <Text style={[
                                styles.userTypeText,
                                userType === 'passenger' && styles.userTypeTextActive
                            ]}>
                                Passenger
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                styles.userTypeButton,
                                userType === 'driver' && styles.userTypeButtonActive
                            ]}
                            onPress={switchToDriver}
                        >
                            <Text style={styles.userTypeIcon}>🚗</Text>
                            <Text style={[
                                styles.userTypeText,
                                userType === 'driver' && styles.userTypeTextActive
                            ]}>
                                Driver
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Form */}
                <View style={styles.form}>
                    <Text style={styles.label}>Full Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter your name"
                        placeholderTextColor="#888"
                        value={fullName}
                        onChangeText={setFullName}
                    />

                    {userType === 'driver' && (
                        <>
                            <Text style={styles.label}>Vehicle Number</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="KL 01 AB 1234"
                                placeholderTextColor="#888"
                                value={vehicleNumber}
                                onChangeText={setVehicleNumber}
                                autoCapitalize="characters"
                            />

                            <Text style={styles.label}>Vehicle Model (Optional)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g., Bajaj RE"
                                placeholderTextColor="#888"
                                value={vehicleModel}
                                onChangeText={setVehicleModel}
                            />
                        </>
                    )}

                    <TouchableOpacity
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleSaveProfile}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#121212" />
                        ) : (
                            <Text style={styles.buttonText}>
                                Save Profile
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* Continue Button */}
                <TouchableOpacity
                    style={styles.moduleButton}
                    onPress={() => {
                        if (userType === 'driver') {
                            router.push('/(app)/driver');
                        } else {
                            router.push('/(app)/home');
                        }
                    }}
                >
                    <Text style={styles.moduleButtonText}>
                        Continue →
                    </Text>
                </TouchableOpacity>

                {/* Sign Out */}
                <TouchableOpacity
                    style={styles.signOutButton}
                    onPress={handleSignOut}
                >
                    <Text style={styles.signOutText}>Sign Out</Text>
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
    content: {
        flex: 1,
        padding: 24,
    },
    header: {
        alignItems: 'center',
        marginBottom: 32,
    },
    avatarContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    avatarText: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#121212',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#fff',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 16,
        color: '#FFD700',
        textAlign: 'center',
        marginTop: 4,
    },
    userTypeContainer: {
        marginBottom: 24,
    },
    sectionLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#888',
        marginBottom: 12,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    userTypeButtons: {
        flexDirection: 'row',
        gap: 12,
    },
    userTypeButton: {
        flex: 1,
        padding: 20,
        borderRadius: 16,
        backgroundColor: '#1e1e1e',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    userTypeButtonActive: {
        backgroundColor: '#2d2a1a',
        borderColor: '#FFD700',
    },
    userTypeIcon: {
        fontSize: 28,
        marginBottom: 8,
    },
    userTypeText: {
        fontSize: 14,
        color: '#888',
        fontWeight: '500',
    },
    userTypeTextActive: {
        color: '#FFD700',
        fontWeight: '700',
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#aaa',
        marginBottom: 8,
    },
    form: {
        backgroundColor: '#1e1e1e',
        padding: 20,
        borderRadius: 16,
    },
    input: {
        backgroundColor: '#2D2D2D',
        padding: 16,
        borderRadius: 12,
        fontSize: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#404040',
        color: '#fff',
    },
    button: {
        backgroundColor: '#FFD700',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#121212',
        fontSize: 16,
        fontWeight: '600',
    },
    moduleButton: {
        backgroundColor: '#FFD700',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 24,
    },
    moduleButtonText: {
        color: '#121212',
        fontSize: 16,
        fontWeight: '600',
    },
    signOutButton: {
        marginTop: 24,
        alignItems: 'center',
        padding: 12,
    },
    signOutText: {
        color: '#EF4444',
        fontSize: 16,
        fontWeight: '500',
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
