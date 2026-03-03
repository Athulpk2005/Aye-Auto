import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, Image, StyleSheet, Platform } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { authService } from '../backend/services/authService';
import { AuthProvider } from '../context/AuthContext';
import '../i18n';

// Keep splash screen visible
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    prepareApp();
  }, []);

  const prepareApp = async () => {
    try {
      // Check auth (but don't block on it)
      await authService.getSession();
    } catch (error) {
      console.error('Auth check error:', error);
    } finally {
      // Short delay for splash
      await new Promise(resolve => setTimeout(resolve, 1000));
      await SplashScreen.hideAsync();
      setReady(true);
    }
  };

  if (!ready) {
    return (
      <View style={styles.loading}>
        <StatusBar style="light" />
        <Image
          source={require('../assets/images/ayeauto-logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <AuthProvider>
        <Stack
          screenOptions={{
            headerShown: false,
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
          <Stack.Screen name="(app)" options={{ headerShown: false }} />
        </Stack>
      </AuthProvider>
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#121212',
  },
  logo: {
    width: 200,
    height: 200,
  },
});
