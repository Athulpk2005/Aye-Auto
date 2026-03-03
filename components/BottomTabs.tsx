import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, usePathname } from 'expo-router';

interface TabItem {
    name: string;
    label: string;
    labelMl: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
    route: string;
}

const driverTabs: TabItem[] = [
    {
        name: 'driver',
        label: 'Driver',
        labelMl: 'ഡ്രൈവർ',
        icon: 'car-outline',
        activeIcon: 'car',
        route: '/(app)/driver',
    },
    {
        name: 'driver-profile',
        label: 'Profile',
        labelMl: 'പ്രൊഫൈൽ',
        icon: 'person-outline',
        activeIcon: 'person',
        route: '/(app)/driver-profile',
    },
];

const passengerTabs: TabItem[] = [
    {
        name: 'home',
        label: 'Home',
        labelMl: 'ഹോം',
        icon: 'home-outline',
        activeIcon: 'home',
        route: '/(app)/home',
    },
    {
        name: 'passenger-profile',
        label: 'Profile',
        labelMl: 'പ്രൊഫൈൽ',
        icon: 'person-outline',
        activeIcon: 'person',
        route: '/(app)/passenger-profile',
    },
];

interface BottomTabsProps {
    language?: 'en' | 'ml';
    role?: 'passenger' | 'driver';
}

export function BottomTabs({ language = 'en', role = 'driver' }: BottomTabsProps) {
    const router = useRouter();
    const pathname = usePathname();

    const tabs = role === 'driver' ? driverTabs : passengerTabs;

    const isActive = (route: string) => {
        return pathname === route || pathname.startsWith(route + '/');
    };

    const handleTabPress = (route: string) => {
        router.push(route);
    };

    return (
        <View style={styles.container}>
            {tabs.map((tab) => {
                const active = isActive(tab.route);
                return (
                    <TouchableOpacity
                        key={tab.name}
                        style={styles.tab}
                        onPress={() => handleTabPress(tab.route)}
                        activeOpacity={0.7}
                    >
                        <Ionicons
                            name={active ? tab.activeIcon : tab.icon}
                            size={24}
                            color={active ? '#FFD700' : '#888'}
                        />
                        <Text
                            style={[
                                styles.tabLabel,
                                active && styles.tabLabelActive,
                            ]}
                        >
                            {language === 'ml' ? tab.labelMl : tab.label}
                        </Text>
                    </TouchableOpacity>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        backgroundColor: 'rgba(30, 30, 30, 0.95)',
        marginHorizontal: 24,
        marginBottom: 24,
        borderRadius: 24,
        paddingBottom: 8,
        paddingTop: 8,
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.05)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 10,
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
    },
    tabLabel: {
        fontSize: 12,
        color: '#888',
        marginTop: 4,
        fontWeight: '600',
    },
    tabLabelActive: {
        color: '#FFD700',
        fontWeight: '800',
    },
});

export default BottomTabs;
