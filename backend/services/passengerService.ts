import { supabase } from '../lib/supabase';
import { LocationCoords } from './locationService';

/**
 * Passenger location type
 */
export interface PassengerLocation {
    id: string;
    passenger_id: string;
    driver_id: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: string;
    is_sharing: boolean;
    distance_km?: number;
    profile?: any;
}

export type PassengerLocationCallback = (location: PassengerLocation | null) => void;

/**
 * Passenger Service - Handles passenger location sharing with drivers
 */
class PassengerService {
    private locationSubscription: any = null;

    /**
     * Update or insert passenger location for a specific driver
     */
    async updateLocation(
        passengerId: string,
        driverId: string,
        latitude: number,
        longitude: number,
        accuracy: number = 0
    ): Promise<void> {
        try {
            // Check if passenger already has a location entry for this driver
            const { data: existing } = await supabase
                .from('passenger_locations')
                .select('id')
                .eq('passenger_id', passengerId)
                .eq('driver_id', driverId)
                .order('timestamp', { ascending: false })
                .limit(1)
                .single();

            if (existing) {
                // Update existing location
                const { error } = await supabase
                    .from('passenger_locations')
                    .update({
                        latitude,
                        longitude,
                        accuracy,
                        timestamp: new Date().toISOString(),
                        is_sharing: true,
                    })
                    .eq('passenger_id', passengerId)
                    .eq('driver_id', driverId);

                if (error) throw error;
            } else {
                // Insert new location
                const { error } = await supabase
                    .from('passenger_locations')
                    .insert({
                        passenger_id: passengerId,
                        driver_id: driverId,
                        latitude,
                        longitude,
                        accuracy,
                        timestamp: new Date().toISOString(),
                        is_sharing: true,
                    });

                if (error) throw error;
            }
        } catch (error) {
            console.error('Error updating passenger location:', error);
            throw error;
        }
    }

    /**
     * Stop sharing location with a specific driver
     */
    async stopSharing(passengerId: string, driverId: string): Promise<void> {
        try {
            const { error } = await supabase
                .from('passenger_locations')
                .update({ is_sharing: false })
                .eq('passenger_id', passengerId)
                .eq('driver_id', driverId);

            if (error) throw error;
        } catch (error) {
            console.error('Error stopping passenger location sharing:', error);
            throw error;
        }
    }

    /**
     * Get current passenger location for a specific driver
     */
    async getLocation(passengerId: string, driverId: string): Promise<PassengerLocation | null> {
        try {
            const { data, error } = await supabase
                .from('passenger_locations')
                .select('*')
                .eq('passenger_id', passengerId)
                .eq('driver_id', driverId)
                .eq('is_sharing', true)
                .order('timestamp', { ascending: false })
                .limit(1)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    // No location found
                    return null;
                }
                throw error;
            }

            return data as PassengerLocation;
        } catch (error) {
            console.error('Error getting passenger location:', error);
            return null;
        }
    }

    /**
     * Get all passengers sharing location with a specific driver
     */
    async getPassengersForDriver(driverId: string): Promise<PassengerLocation[]> {
        try {
            const { data, error } = await supabase
                .from('passenger_locations')
                .select(`
                    *,
                    profile:profiles!passenger_id(
                        full_name,
                        phone
                    )
                `)
                .eq('driver_id', driverId)
                .eq('is_sharing', true)
                .order('timestamp', { ascending: false });

            if (error) throw error;

            return data as PassengerLocation[];
        } catch (error) {
            console.error('Error getting passengers for driver:', error);
            return [];
        }
    }

    /**
     * Subscribe to passenger location updates for a specific driver
     */
    subscribeToPassengerLocation(
        driverId: string,
        callback: PassengerLocationCallback
    ): () => void {
        // Initial fetch
        this.getPassengersForDriver(driverId).then((locations) => {
            if (locations.length > 0) {
                callback(locations[0]);
            }
        });

        // Subscribe to real-time updates
        const subscription = supabase
            .channel(`passenger-location-driver-${driverId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'passenger_locations',
                    filter: `driver_id=eq.${driverId}`,
                },
                (payload: any) => {
                    if (payload.eventType === 'UPDATE') {
                        const updatedLocation = payload.new as PassengerLocation;
                        if (updatedLocation.is_sharing) {
                            callback(updatedLocation);
                        } else {
                            callback(null);
                        }
                    }
                }
            )
            .subscribe();

        return () => {
            subscription.unsubscribe();
        };
    }

    /**
     * Delete passenger location for a specific driver
     */
    async deleteLocation(passengerId: string, driverId: string): Promise<void> {
        try {
            const { error } = await supabase
                .from('passenger_locations')
                .delete()
                .eq('passenger_id', passengerId)
                .eq('driver_id', driverId);

            if (error) throw error;
        } catch (error) {
            console.error('Error deleting passenger location:', error);
            throw error;
        }
    }
}

export const passengerService = new PassengerService();
