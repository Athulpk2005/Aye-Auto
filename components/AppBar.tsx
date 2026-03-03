import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { scale, fontScale, verticalScale } from '../constants/dimensions';

interface AppBarProps {
    title: string;
    subtitle?: string;
    showBackButton?: boolean;
    showMenuButton?: boolean;
    onMenuPress?: () => void;
    rightComponent?: React.ReactNode;
    backgroundColor?: string;
    titleColor?: string;
}

export function AppBar({
    title,
    subtitle,
    showBackButton = false,
    showMenuButton = false,
    onMenuPress,
    rightComponent,
    backgroundColor = '#1a1a1a',
    titleColor = '#FFD700',
}: AppBarProps) {
    const router = useRouter();

    return (
        <>
            <StatusBar barStyle="light-content" backgroundColor={backgroundColor} />
            <View style={[styles.container, { backgroundColor }]}>
                <View style={styles.leftSection}>
                    {showBackButton && (
                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={() => router.back()}
                        >
                            <Ionicons name="arrow-back" size={scale(24)} color="#fff" />
                        </TouchableOpacity>
                    )}
                    {showMenuButton && (
                        <TouchableOpacity
                            style={styles.menuButton}
                            onPress={onMenuPress}
                        >
                            <Ionicons name="menu" size={scale(28)} color="#fff" />
                        </TouchableOpacity>
                    )}
                    <View style={styles.titleContainer}>
                        <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>{title}</Text>
                        {subtitle && <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>}
                    </View>
                </View>

                <View style={styles.rightSection}>
                    {rightComponent}
                </View>
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: scale(24),
        paddingTop: Platform.OS === 'ios' ? verticalScale(48) : verticalScale(24),
        paddingBottom: verticalScale(20),
        borderBottomWidth: 1,
        borderBottomColor: '#262626',
        backgroundColor: '#121212',
    },
    leftSection: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    backButton: {
        marginRight: scale(16),
        width: scale(44),
        height: scale(44),
        borderRadius: scale(14),
        backgroundColor: '#1E1E1E',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#262626',
    },
    menuButton: {
        marginRight: scale(16),
        width: scale(44),
        height: scale(44),
        borderRadius: scale(14),
        backgroundColor: '#1E1E1E',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#262626',
    },
    titleContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    title: {
        fontSize: fontScale(24),
        fontWeight: '900',
        letterSpacing: -0.8,
    },
    subtitle: {
        fontSize: fontScale(13),
        color: '#FFD700',
        opacity: 0.9,
        fontWeight: '700',
        marginTop: verticalScale(2),
        letterSpacing: 0.2,
    },
    rightSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(12),
    },
});

export default AppBar;
