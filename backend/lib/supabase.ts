import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Supabase configuration types
export interface Database {
    public: {
        Tables: {
            profiles: {
                Row: {
                    id: string;
                    phone: string;
                    user_type: 'passenger' | 'driver';
                    full_name: string | null;
                    vehicle_number: string | null;
                    vehicle_model: string | null;
                    is_available: boolean;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id: string;
                    phone: string;
                    user_type: 'passenger' | 'driver';
                    full_name?: string | null;
                    vehicle_number?: string | null;
                    vehicle_model?: string | null;
                    is_available?: boolean;
                    created_at?: string;
                    updated_at?: string;
                };
                Update: {
                    id?: string;
                    phone?: string;
                    user_type?: 'passenger' | 'driver';
                    full_name?: string | null;
                    vehicle_number?: string | null;
                    vehicle_model?: string | null;
                    is_available?: boolean;
                    created_at?: string;
                    updated_at?: string;
                };
            };
            driver_locations: {
                Row: {
                    id: string;
                    driver_id: string;
                    latitude: number;
                    longitude: number;
                    heading: number | null;
                    speed: number | null;
                    accuracy: number;
                    timestamp: string;
                };
                Insert: {
                    id?: string;
                    driver_id: string;
                    latitude: number;
                    longitude: number;
                    heading?: number | null;
                    speed?: number | null;
                    accuracy?: number;
                    timestamp?: string;
                };
                Update: {
                    id?: string;
                    driver_id?: string;
                    latitude?: number;
                    longitude?: number;
                    heading?: number | null;
                    speed?: number | null;
                    accuracy?: number;
                    timestamp?: string;
                };
            };
            fare_config: {
                Row: {
                    id: string;
                    base_fare: number;
                    per_km_rate: number;
                    per_minute_rate: number;
                    minimum_fare: number;
                    night_surcharge: number;
                    night_start_hour: number;
                    night_end_hour: number;
                    effective_from: string;
                    is_active: boolean;
                };
                Insert: {
                    id?: string;
                    base_fare: number;
                    per_km_rate: number;
                    per_minute_rate: number;
                    minimum_fare: number;
                    night_surcharge?: number;
                    night_start_hour?: number;
                    night_end_hour?: number;
                    effective_from?: string;
                    is_active?: boolean;
                };
                Update: {
                    id?: string;
                    base_fare?: number;
                    per_km_rate?: number;
                    per_minute_rate?: number;
                    minimum_fare?: number;
                    night_surcharge?: number;
                    night_start_hour?: number;
                    night_end_hour?: number;
                    effective_from?: string;
                    is_active?: boolean;
                };
            };
            trips: {
                Row: {
                    id: string;
                    passenger_id: string;
                    driver_id: string | null;
                    pickup_latitude: number;
                    pickup_longitude: number;
                    dropoff_latitude: number | null;
                    dropoff_longitude: number | null;
                    pickup_address: string | null;
                    dropoff_address: string | null;
                    estimated_fare: number | null;
                    actual_fare: number | null;
                    distance_km: number | null;
                    status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
                    created_at: string;
                    started_at: string | null;
                    completed_at: string | null;
                };
                Insert: {
                    id?: string;
                    passenger_id: string;
                    driver_id?: string | null;
                    pickup_latitude: number;
                    pickup_longitude: number;
                    dropoff_latitude?: number | null;
                    dropoff_longitude?: number | null;
                    pickup_address?: string | null;
                    dropoff_address?: string | null;
                    estimated_fare?: number | null;
                    actual_fare?: number | null;
                    distance_km?: number | null;
                    status?: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
                    created_at?: string;
                    started_at?: string | null;
                    completed_at?: string | null;
                };
                Update: {
                    id?: string;
                    passenger_id?: string;
                    driver_id?: string | null;
                    pickup_latitude?: number;
                    pickup_longitude?: number;
                    dropoff_latitude?: number | null;
                    dropoff_longitude?: number | null;
                    pickup_address?: string | null;
                    dropoff_address?: string | null;
                    estimated_fare?: number | null;
                    actual_fare?: number | null;
                    distance_km?: number | null;
                    status?: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
                    created_at?: string;
                    started_at?: string | null;
                    completed_at?: string | null;
                };
            };
        };
    };
}

// Supabase credentials - Aye Auto
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl
    || process.env.EXPO_PUBLIC_SUPABASE_URL;

const supabaseAnonKey = Constants.expoConfig?.extra?.supabaseAnonKey
    || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Supabase URL or Anon Key is missing. Check your environment variables.');
}

// Custom storage adapter for Expo SecureStore with Web Fallback
const ExpoSecureStoreAdapter = {
    getItem: async (key: string) => {
        if (Platform.OS === 'web') {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage.getItem(key);
            }
            return null;
        }
        return SecureStore.getItemAsync(key);
    },
    setItem: async (key: string, value: string) => {
        if (Platform.OS === 'web') {
            if (typeof window !== 'undefined' && window.localStorage) {
                window.localStorage.setItem(key, value);
            }
            return;
        }
        return SecureStore.setItemAsync(key, value);
    },
    removeItem: async (key: string) => {
        if (Platform.OS === 'web') {
            if (typeof window !== 'undefined' && window.localStorage) {
                window.localStorage.removeItem(key);
            }
            return;
        }
        return SecureStore.deleteItemAsync(key);
    },
};

// Create Supabase client
export const supabase = createClient(
    supabaseUrl || '',
    supabaseAnonKey || '',
    {
        auth: {
            storage: ExpoSecureStoreAdapter as any,
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: false,
        },
    }
) as any;

// Export types
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type DriverLocation = Database['public']['Tables']['driver_locations']['Row'];
export type FareConfig = Database['public']['Tables']['fare_config']['Row'];
export type Trip = Database['public']['Tables']['trips']['Row'];

export type UserType = 'passenger' | 'driver';
export type TripStatus = 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
