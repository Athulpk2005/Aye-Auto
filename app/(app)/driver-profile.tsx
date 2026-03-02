import { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../../backend/lib/supabase';
import { authService } from '../../backend/services/authService';
import { locationService } from '../../backend/services/locationService';
import { driverService } from '../../backend/services/driverService';
import { BottomTabs } from '../../components/BottomTabs';
import { AppBar } from '../../components/AppBar';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

// Language translations
const translations = {
    en: {
        title: 'My Profile',
        subtitle: 'Driver Details',
        fullName: 'Full Name',
        fullNamePlaceholder: 'Enter your name',
        vehicleNumber: 'Vehicle Number',
        vehicleNumberPlaceholder: 'KL 01 AB 1234',
        vehicleModel: 'Vehicle Model',
        vehicleModelPlaceholder: 'e.g., Bajaj RE',
        phone: 'Phone Number',
        phonePlaceholder: 'Enter phone number',
        saveProfile: 'Save Profile',
        profileSaved: 'Profile saved successfully!',
        signOut: 'Sign Out',
    },
    ml: {
        title: 'എന്റെ പ്രൊഫൈൽ',
        subtitle: 'ഡ്രൈവറിന്റെ വിവരങ്ങൾ',
        fullName: 'പേര്',
        fullNamePlaceholder: 'പേര് നൽകുക',
        vehicleNumber: 'വാഹനത്തിന്റെ നമ്പർ',
        vehicleNumberPlaceholder: 'KL 01 AB 1234',
        vehicleModel: 'വാഹനത്തിന്റെ മോഡൽ',
        vehicleModelPlaceholder: 'ഉദാ: Bajaj RE',
        phone: 'ഫോൺ നമ്പർ',
        phonePlaceholder: 'ഫോൺ നമ്പർ നൽകുക',
        saveProfile: 'പ്രൊഫൈൽ സംരക്ഷിക്കുക',
        profileSaved: 'പ്രൊഫൈൽ വിജയകരമായി സംരക്ഷിച്ചു!',
        signOut: 'പുറത്തിറങ്ങുക',
    },
};

export default function DriverProfileScreen() {
    const { loading: authLoading, profile: cachedProfile, refreshProfile } = useAuth();
    const [loading, setLoading] = useState(false); // Use cached data initially
    const [saving, setSaving] = useState(false);
    const [fullName, setFullName] = useState('');
    const [vehicleNumber, setVehicleNumber] = useState('');
    const [vehicleModel, setVehicleModel] = useState('');
    const [phone, setPhone] = useState('');
    const [existingProfile, setExistingProfile] = useState<any>(null);
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const language = i18n.language as 'en' | 'ml';
    const langText = translations[language];

    // Use cached profile data when available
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
            Alert.alert('Error', 'Please enter your name');
            return;
        }

        if (!vehicleNumber.trim()) {
            Alert.alert('Error', 'Please enter your vehicle number');
            return;
        }

        setSaving(true);
        try {
            if (!existingProfile) {
                Alert.alert('Error', 'User not found');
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

            // Refresh the cached profile
            await refreshProfile();

            Alert.alert('Success', langText.profileSaved);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to save profile');
        } finally {
            setSaving(false);
        }
    };

    const handleSignOut = async () => {
        Alert.alert(
            langText.signOut,
            'Are you sure you want to sign out?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: langText.signOut,
                    style: 'destructive',
                    onPress: async () => {
                        // Stop location tracking before signing out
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
                {/* Avatar Section */}
                <View style={styles.avatarSection}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                            {fullName ? fullName.charAt(0).toUpperCase() : 'D'}
                        </Text>
                    </View>
                    <Text style={styles.avatarSubtext}>
                        {language === 'en' ? 'Driver' : 'ഡ്രൈവറിന്റെ പ്രൊഫൈൽ'}
                    </Text>
                </View>

                {/* Form */}
                <View style={styles.form}>
                    <Text style={styles.label}>{langText.fullName}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder={langText.fullNamePlaceholder}
                        placeholderTextColor="#888"
                        value={fullName}
                        onChangeText={setFullName}
                    />

                    <Text style={styles.label}>{langText.vehicleNumber}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder={langText.vehicleNumberPlaceholder}
                        placeholderTextColor="#888"
                        value={vehicleNumber}
                        onChangeText={setVehicleNumber}
                        autoCapitalize="characters"
                    />

                    <Text style={styles.label}>{langText.vehicleModel}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder={langText.vehicleModelPlaceholder}
                        placeholderTextColor="#888"
                        value={vehicleModel}
                        onChangeText={setVehicleModel}
                    />

                    <Text style={styles.label}>{langText.phone}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder={langText.phonePlaceholder}
                        placeholderTextColor="#888"
                        value={phone}
                        onChangeText={setPhone}
                        keyboardType="phone-pad"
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
                                {langText.saveProfile}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* Sign Out */}
                <TouchableOpacity
                    style={styles.signOutButton}
                    onPress={handleSignOut}
                >
                    <Ionicons name="log-out-outline" size={20} color="#EF4444" />
                    <Text style={styles.signOutText}>{langText.signOut}</Text>
                </TouchableOpacity>
            </ScrollView>

            <BottomTabs language={language} />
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
    content: {
        flex: 1,
        paddingHorizontal: 20,
        paddingTop: 16,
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
    avatarSection: {
        alignItems: 'center',
        marginBottom: 24,
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: '#FFD700',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatarText: {
        fontSize: 40,
        fontWeight: 'bold',
        color: '#121212',
    },
    avatarSubtext: {
        fontSize: 16,
        color: '#888',
    },
    form: {
        backgroundColor: '#1E1E1E',
        padding: 20,
        borderRadius: 16,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#aaa',
        marginBottom: 8,
        marginTop: 8,
    },
    input: {
        backgroundColor: '#2D2D2D',
        padding: 16,
        borderRadius: 12,
        fontSize: 16,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#404040',
        color: '#fff',
    },
    saveButton: {
        backgroundColor: '#FFD700',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 16,
    },
    saveButtonDisabled: {
        opacity: 0.6,
    },
    saveButtonText: {
        color: '#121212',
        fontSize: 16,
        fontWeight: '600',
    },
    signOutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 24,
        marginBottom: 24,
        padding: 12,
        gap: 8,
    },
    signOutText: {
        color: '#EF4444',
        fontSize: 16,
        fontWeight: '500',
    },
});
