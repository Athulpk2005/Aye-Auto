import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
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
        paddingHorizontal: scale(16),
        paddingTop: verticalScale(40),
        paddingBottom: verticalScale(8),
        borderBottomWidth: 1,
        borderBottomColor: '#333',
        minHeight: verticalScale(70),
    },
    leftSection: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    backButton: {
        marginRight: scale(8),
        padding: scale(4),
    },
    menuButton: {
        marginRight: scale(8),
        padding: scale(4),
    },
    titleContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    title: {
        fontSize: fontScale(24),
        fontWeight: 'bold',
    },
    subtitle: {
        fontSize: fontScale(12),
        color: '#888',
        marginTop: verticalScale(1),
    },
    rightSection: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: scale(12),
    },
});

export default AppBar;
