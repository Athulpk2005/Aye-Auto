import { supabase, Profile, UserType } from '../lib/supabase';
import { AuthError, Session, User } from '@supabase/supabase-js';

// Auth service types
export interface AuthResult {
    success: boolean;
    data?: Session | null;
    error?: AuthError | Error | null;
}

export interface SignUpData {
    phone: string;
    userType: UserType;
    fullName?: string;
    vehicleNumber?: string;
    vehicleModel?: string;
}

export interface UpdateProfileData {
    fullName?: string;
    vehicleNumber?: string;
    vehicleModel?: string;
    isAvailable?: boolean;
}

/**
 * Auth Service - Handles phone-based authentication for passengers and drivers
 */
class AuthService {
    /**
     * Send a phone verification code (OTP)
     */
    async sendOTP(phone: string): Promise<AuthResult> {
        try {
            const { data, error } = await supabase.auth.signInWithOtp({
                phone,
                options: {
                    // Custom data can be stored here
                    data: {
                        phone,
                    },
                },
            });

            if (error) {
                return { success: false, error, data: null };
            }

            return { success: true, data };
        } catch (error) {
            return { success: false, error: error as Error, data: null };
        }
    }

    /**
     * Verify the OTP and sign in
     */
    async verifyOTP(phone: string, token: string): Promise<AuthResult> {
        try {
            const { data, error } = await supabase.auth.verifyOTP({
                phone,
                token,
            });

            if (error) {
                return { success: false, error, data: null };
            }

            return { success: true, data };
        } catch (error) {
            return { success: false, error: error as Error, data: null };
        }
    }

    /**
     * Sign up with phone and create profile
     */
    async signUp(phone: string, userType: UserType, fullName?: string): Promise<AuthResult> {
        try {
            // First, trigger OTP to sign up
            const { data, error } = await supabase.auth.signUp({
                phone,
                options: {
                    data: {
                        phone,
                        user_type: userType,
                        full_name: fullName || '',
                    },
                },
            });

            if (error) {
                return { success: false, error, data: null };
            }

            return { success: true, data };
        } catch (error) {
            return { success: false, error: error as Error, data: null };
        }
    }

    /**
     * Sign in with phone (auto-sends OTP)
     */
    async signIn(phone: string): Promise<AuthResult> {
        try {
            const { data, error } = await supabase.auth.signInWithOtp({
                phone,
            });

            if (error) {
                return { success: false, error, data: null };
            }

            return { success: true, data };
        } catch (error) {
            return { success: false, error: error as Error, data: null };
        }
    }

    /**
     * Sign out the current user
     */
    async signOut(): Promise<AuthResult> {
        try {
            const { error } = await supabase.auth.signOut();

            if (error) {
                return { success: false, error, data: null };
            }

            return { success: true, data: null };
        } catch (error) {
            return { success: false, error: error as Error, data: null };
        }
    }

    /**
     * Get the current session
     */
    async getSession(): Promise<Session | null> {
        try {
            const { data, error } = await supabase.auth.getSession();

            if (error) {
                console.error('Error getting session:', error);
                return null;
            }

            return data.session;
        } catch (error) {
            console.error('Error getting session:', error);
            return null;
        }
    }

    /**
     * Get the current user
     */
    async getCurrentUser(): Promise<User | null> {
        try {
            // First check if there's a session
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                return null;
            }
            
            const { data, error } = await supabase.auth.getUser();

            if (error) {
                console.log('Error getting user:', error.message);
                return null;
            }

            return data.user;
        } catch (error) {
            console.log('Error getting user:', error);
            return null;
        }
    }

    /**
     * Listen for auth state changes
     */
    onAuthStateChange(callback: (event: string, session: Session | null) => void): () => void {
        const { data: { subscription } } = supabase.auth.onAuthStateChange(callback);

        return () => {
            subscription.unsubscribe();
        };
    }
}

/**
 * Profile Service - Manages user profiles
 */
class ProfileService {
    /**
     * Get profile by user ID
     */
    async getProfile(userId: string): Promise<Profile | null> {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', userId)
                .single();

            if (error) {
                console.error('Error fetching profile:', error);
                return null;
            }

            return data;
        } catch (error) {
            console.error('Error fetching profile:', error);
            return null;
        }
    }

    /**
     * Get profile by phone number
     */
    async getProfileByPhone(phone: string): Promise<Profile | null> {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('phone', phone)
                .single();

            if (error) {
                console.error('Error fetching profile by phone:', error);
                return null;
            }

            return data;
        } catch (error) {
            console.error('Error fetching profile by phone:', error);
            return null;
        }
    }

    /**
     * Update profile
     */
    async updateProfile(userId: string, updates: UpdateProfileData): Promise<Profile | null> {
        try {
            const updateData: Record<string, unknown> = {};

            if (updates.fullName !== undefined) updateData.full_name = updates.fullName;
            if (updates.vehicleNumber !== undefined) updateData.vehicle_number = updates.vehicleNumber;
            if (updates.vehicleModel !== undefined) updateData.vehicle_model = updates.vehicleModel;
            if (updates.isAvailable !== undefined) updateData.is_available = updates.isAvailable;

            const { data, error } = await supabase
                .from('profiles')
                .update(updateData)
                .eq('id', userId)
                .select()
                .single();

            if (error) {
                console.error('Error updating profile:', error);
                return null;
            }

            return data;
        } catch (error) {
            console.error('Error updating profile:', error);
            return null;
        }
    }

    /**
     * Get all available drivers
     */
    async getAvailableDrivers(): Promise<Profile[]> {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('user_type', 'driver')
                .eq('is_available', true);

            if (error) {
                console.error('Error fetching available drivers:', error);
                return [];
            }

            return data || [];
        } catch (error) {
            console.error('Error fetching available drivers:', error);
            return [];
        }
    }

    /**
     * Set driver availability status
     */
    async setDriverAvailability(userId: string, isAvailable: boolean): Promise<boolean> {
        try {
            const { error } = await supabase
                .from('profiles')
                .update({ is_available: isAvailable })
                .eq('id', userId)
                .eq('user_type', 'driver');

            if (error) {
                console.error('Error setting driver availability:', error);
                return false;
            }

            return true;
        } catch (error) {
            console.error('Error setting driver availability:', error);
            return false;
        }
    }
}

// Export service instances
export const authService = new AuthService();
export const profileService = new ProfileService();

// Export types
export type { AuthService, ProfileService };
