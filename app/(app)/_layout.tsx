import { Tabs, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, StyleSheet } from 'react-native';

export default function AppLayout() {
    const pathname = usePathname();

    // Hide bottom tabs on driver and utility paths
    const shouldHideTabs =
        pathname.includes('driver') ||
        pathname.includes('fare') ||
        (pathname.includes('profile') && !pathname.includes('passenger-profile'));

    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarStyle: {
                    display: shouldHideTabs ? 'none' : 'flex',
                    backgroundColor: '#1a1a1a',
                    borderTopColor: '#333',
                    borderTopWidth: 1,
                    height: shouldHideTabs ? 0 : 65,
                    paddingBottom: shouldHideTabs ? 0 : 8,
                    paddingTop: shouldHideTabs ? 0 : 8,
                },
                tabBarActiveTintColor: '#FFD700',
                tabBarInactiveTintColor: '#888',
                tabBarLabelStyle: {
                    fontSize: 11,
                    fontWeight: '500',
                },
            }}
        >
            <Tabs.Screen
                name="home"
                options={{
                    title: 'Home',
                    tabBarLabel: 'Home',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="home" size={size} color={color} />
                    ),
                }}
            />
            <Tabs.Screen
                name="passenger-profile"
                options={{
                    title: 'Profile',
                    tabBarLabel: 'Profile',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="person" size={size} color={color} />
                    ),
                }}
            />
            <Tabs.Screen
                name="fare"
                options={{
                    href: null,
                    tabBarStyle: { display: 'none' },
                }}
            />
            <Tabs.Screen
                name="driver"
                options={{
                    href: null,
                    tabBarStyle: { display: 'none' },
                }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    href: null,
                    tabBarStyle: { display: 'none' },
                }}
            />
            <Tabs.Screen
                name="driver-profile"
                options={{
                    href: null,
                    tabBarStyle: { display: 'none' },
                }}
            />
        </Tabs>
    );
}
