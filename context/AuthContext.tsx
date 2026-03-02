import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '../backend/lib/supabase';
import { authService } from '../backend/services/authService';
import { User } from '@supabase/supabase-js';

interface Profile {
    id: string;
    full_name: string;
    phone: string;
    vehicle_number: string;
    vehicle_model: string;
    user_type: 'passenger' | 'driver';
    is_available: boolean;
    [key: string]: any;
}

interface AuthContextType {
    user: User | null;
    profile: Profile | null;
    loading: boolean;
    refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);

    const loadProfile = async (currentUser: User) => {
        try {
            const { data: profileData } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', currentUser.id)
                .single() as any;

            if (profileData) {
                setProfile(profileData);
            }
        } catch (error) {
            console.error('Error loading profile in context:', error);
        }
    };

    const refreshProfile = async () => {
        if (user) {
            await loadProfile(user);
        }
    };

    useEffect(() => {
        const initializeAuth = async () => {
            try {
                // First check if there's a session
                const { data: { session } } = await supabase.auth.getSession();
                if (session?.user) {
                    setUser(session.user);
                    await loadProfile(session.user);
                }
            } catch (error) {
                console.error('Error initializing auth:', error);
            } finally {
                setLoading(false);
            }
        };

        initializeAuth();

        // Listen for auth changes
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event: string, session: any) => {
            if (session?.user) {
                setUser(session.user);
                await loadProfile(session.user);
            } else {
                setUser(null);
                setProfile(null);
            }
        });

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    return (
        <AuthContext.Provider value={{ user, profile, loading, refreshProfile }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
