import { supabase, DriverLocation, Profile } from '../lib/supabase';
import { RealtimeChannel } from '@supabase/supabase-js';

// Driver location update types
export interface LocationUpdate {
    latitude: number;
    longitude: number;
    heading?: number;
    speed?: number;
    accuracy?: number;
}

export interface NearbyDriver {
    driver_id: string;
    distance_km: number;
    latitude: number;
    longitude: number;
    profile?: Profile;
}

export type LocationCallback = (location: DriverLocation) => void;
export type DriversCallback = (drivers: NearbyDriver[]) => void;

/**
 * Driver Service - Handles driver location tracking and availability
 */
class DriverService {
    private locationChannel: RealtimeChannel | null = null;
    private nearbyDriversChannel: RealtimeChannel | null = null;

    /**
     * Update driver location
     */
    async updateLocation(
        driverId: string,
        location: LocationUpdate
    ): Promise<DriverLocation | null> {
        console.log('driverService.updateLocation called with:', driverId, location);
        try {
            // Try to upsert the location - this handles both insert and update
            console.log('Attempting to upsert location for driver:', driverId);
            const { data, error } = await supabase
                .from('driver_locations')
                .upsert({
                    driver_id: driverId,
                    latitude: location.latitude,
                    longitude: location.longitude,
                    heading: location.heading || null,
                    speed: location.speed || null,
                    accuracy: location.accuracy || 0,
                    timestamp: new Date().toISOString(),
                }, {
                    onConflict: 'driver_id',
                    ignoreDuplicates: false
                })
                .select()
                .single();

            if (error) {
                console.error('Error upserting location:', error);
                console.error('Error details:', JSON.stringify(error));
                return null;
            }

            console.log('Location upserted successfully:', data);
            return data;
        } catch (error) {
            console.error('Error in updateLocation:', error);
            return null;
        }
    }

    /**
     * Get driver's current location
     */
    async getDriverLocation(driverId: string): Promise<DriverLocation | null> {
        try {
            const { data, error } = await supabase
                .from('driver_locations')
                .select('*')
                .eq('driver_id', driverId)
                .order('timestamp', { ascending: false })
                .limit(1)
                .single();

            if (error) {
                console.error('Error getting driver location:', error);
                return null;
            }

            return data;
        } catch (error) {
            console.error('Error getting driver location:', error);
            return null;
        }
    }

    /**
     * Find nearby available drivers
     */
    async findNearbyDrivers(
        latitude: number,
        longitude: number,
        radiusKm: number = 5,
        limit: number = 10
    ): Promise<NearbyDriver[]> {
        // Always use fallback for reliable filtering
        return this.findNearbyDriversFallback(latitude, longitude, radiusKm, limit);
    }

    /**
     * Fallback method for finding nearby drivers (client-side calculation)
     */
    private async findNearbyDriversFallback(
        latitude: number,
        longitude: number,
        radiusKm: number,
        limit: number
    ): Promise<NearbyDriver[]> {
        try {
            // Get all available drivers with their latest locations
            const { data: drivers, error } = await supabase
                .from('profiles')
                .select(`
          id,
          full_name,
          vehicle_number,
          vehicle_model,
          driver_locations (
            latitude,
            longitude,
            timestamp
          )
        `)
                .eq('user_type', 'driver')
                .eq('is_available', true);

            if (error || !drivers) {
                console.error('Error fetching drivers:', error);
                return [];
            }

            // Calculate distance and filter
            const nearbyDrivers: NearbyDriver[] = [];

            for (const driver of drivers) {
                if (driver.driver_locations && driver.driver_locations.length > 0) {
                    const location = driver.driver_locations[0];
                    const distance = this.calculateDistance(
                        latitude,
                        longitude,
                        location.latitude,
                        location.longitude
                    );

                    if (distance <= radiusKm) {
                        nearbyDrivers.push({
                            driver_id: driver.id,
                            distance_km: Math.round(distance * 100) / 100,
                            latitude: location.latitude,
                            longitude: location.longitude,
                            profile: {
                                id: driver.id,
                                phone: '',
                                user_type: 'driver',
                                full_name: driver.full_name,
                                vehicle_number: driver.vehicle_number,
                                vehicle_model: driver.vehicle_model,
                                is_available: true,
                                created_at: '',
                                updated_at: '',
                            } as Profile,
                        });
                    }
                }
            }

            // Sort by distance and return limited results
            return nearbyDrivers
                .sort((a, b) => a.distance_km - b.distance_km)
                .slice(0, limit);
        } catch (error) {
            console.error('Error in fallback:', error);
            return [];
        }
    }

    /**
     * Calculate distance between two GPS coordinates using Haversine formula
     */
    calculateDistance(
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number
    ): number {
        const R = 6371; // Earth's radius in km
        const dLat = this.toRad(lat2 - lat1);
        const dLon = this.toRad(lon2 - lon1);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(this.toRad(lat1)) *
            Math.cos(this.toRad(lat2)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    private toRad(deg: number): number {
        return deg * (Math.PI / 180);
    }

    /**
     * Subscribe to real-time location updates for a specific driver
     */
    subscribeToDriverLocation(
        driverId: string,
        callback: LocationCallback
    ): () => void {
        this.locationChannel = supabase
            .channel(`driver-location:${driverId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'driver_locations',
                    filter: `driver_id=eq.${driverId}`,
                },
                (payload: any) => {
                    if (payload.new) {
                        callback(payload.new as DriverLocation);
                    }
                }
            )
            .subscribe();

        return () => {
            if (this.locationChannel) {
                supabase.removeChannel(this.locationChannel);
                this.locationChannel = null;
            }
        };
    }

    /**
     * Subscribe to all nearby driver location updates (for passengers)
     */
    subscribeToNearbyDrivers(
        latitude: number,
        longitude: number,
        radiusKm: number,
        callback: DriversCallback
    ): () => void {
        this.nearbyDriversChannel = supabase
            .channel('nearby-drivers')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'driver_locations',
                },
                async () => {
                    // Refresh nearby drivers on any location update
                    const drivers = await this.findNearbyDrivers(latitude, longitude, radiusKm);
                    callback(drivers);
                }
            )
            .subscribe();

        // Initial fetch
        this.findNearbyDrivers(latitude, longitude, radiusKm).then(callback);

        return () => {
            if (this.nearbyDriversChannel) {
                supabase.removeChannel(this.nearbyDriversChannel);
                this.nearbyDriversChannel = null;
            }
        };
    }

    /**
     * Broadcast location update to nearby passengers
     */
    async broadcastLocation(
        driverId: string,
        location: LocationUpdate
    ): Promise<void> {
        try {
            // Update in database
            await this.updateLocation(driverId, location);

            // Also broadcast via realtime channel
            if (this.locationChannel) {
                this.locationChannel.send({
                    type: 'broadcast',
                    event: 'location_update',
                    payload: {
                        driver_id: driverId,
                        ...location,
                        timestamp: new Date().toISOString(),
                    },
                });
            }
        } catch (error) {
            console.error('Error broadcasting location:', error);
        }
    }

    /**
     * Clean up driver location when going offline
     */
    async clearDriverLocation(driverId: string): Promise<boolean> {
        try {
            const { error } = await supabase
                .from('driver_locations')
                .delete()
                .eq('driver_id', driverId);

            if (error) {
                console.error('Error clearing driver location:', error);
                return false;
            }

            return true;
        } catch (error) {
            console.error('Error clearing driver location:', error);
            return false;
        }
    }

    /**
     * Get driver's last known locations (for history)
     */
    async getDriverLocationHistory(
        driverId: string,
        limit: number = 100
    ): Promise<DriverLocation[]> {
        try {
            const { data, error } = await supabase
                .from('driver_locations')
                .select('*')
                .eq('driver_id', driverId)
                .order('timestamp', { ascending: false })
                .limit(limit);

            if (error) {
                console.error('Error getting location history:', error);
                return [];
            }

            return data || [];
        } catch (error) {
            console.error('Error getting location history:', error);
            return [];
        }
    }
}

// Export service instance
export const driverService = new DriverService();

export type { DriverService };
