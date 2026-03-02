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

const tabs: TabItem[] = [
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

interface PassengerBottomTabsProps {
    language?: 'en' | 'ml';
}

export function PassengerBottomTabs({ language = 'en' }: PassengerBottomTabsProps) {
    const router = useRouter();
    const pathname = usePathname();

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
        backgroundColor: '#1a1a1a',
        borderTopWidth: 1,
        borderTopColor: '#333',
        paddingBottom: 20,
        paddingTop: 8,
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
    },
    tabLabel: {
        fontSize: 11,
        color: '#888',
        marginTop: 4,
    },
    tabLabelActive: {
        color: '#FFD700',
        fontWeight: '600',
    },
});

export default PassengerBottomTabs;
