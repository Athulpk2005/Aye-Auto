import { supabase, FareConfig } from '../lib/supabase';
import { driverService } from './driverService';

// Fare calculation types
export interface FareEstimate {
    estimatedFare: number;
    distanceKm: number;
    durationMinutes: number;
    baseFare: number;
    perKmRate: number;
    perMinuteRate: number;
    minimumFare: number;
    nightSurcharge: number;
    isNightRate: boolean;
}

export interface FareCalculationParams {
    pickupLatitude: number;
    pickupLongitude: number;
    dropoffLatitude: number;
    dropoffLongitude: number;
    pickupTime?: Date;
}

/**
 * Fare Service - Handles fare calculation and configuration
 */
class FareService {
    private cachedFareConfig: FareConfig | null = null;
    private configCacheTime: number = 0;
    private configCacheTTL: number = 5 * 60 * 1000; // 5 minutes

    /**
     * Get active fare configuration
     */
    async getFareConfig(): Promise<FareConfig | null> {
        const now = Date.now();

        // Return cached config if still valid
        if (this.cachedFareConfig && (now - this.configCacheTime) < this.configCacheTTL) {
            return this.cachedFareConfig;
        }

        try {
            const { data, error } = await supabase
                .from('fare_config')
                .select('*')
                .eq('is_active', true)
                .order('effective_from', { ascending: false })
                .limit(1)
                .single();

            if (error) {
                console.error('Error fetching fare config:', error);
                return this.getDefaultFareConfig();
            }

            this.cachedFareConfig = data;
            this.configCacheTime = now;

            return data;
        } catch (error) {
            console.error('Error fetching fare config:', error);
            return this.getDefaultFareConfig();
        }
    }

    /**
     * Get default fare configuration
     */
    private getDefaultFareConfig(): FareConfig {
        return {
            id: 'default',
            base_fare: 25.00,
            per_km_rate: 10.00,
            per_minute_rate: 1.00,
            minimum_fare: 25.00,
            night_surcharge: 10.00,
            night_start_hour: 22,
            night_end_hour: 5,
            effective_from: new Date().toISOString(),
            is_active: true,
        };
    }

    /**
     * Calculate fare estimate based on distance
     */
    async calculateFareEstimate(params: FareCalculationParams): Promise<FareEstimate | null> {
        try {
            // Calculate distance between pickup and dropoff
            const distanceKm = driverService.calculateDistance(
                params.pickupLatitude,
                params.pickupLongitude,
                params.dropoffLatitude,
                params.dropoffLongitude
            );

            // Estimate duration (assume average speed of 20 km/h for auto-rickshaw in city)
            const durationMinutes = Math.ceil((distanceKm / 20) * 60);

            // Get fare config
            const config = await this.getFareConfig();
            if (!config) {
                console.error('No fare configuration found');
                return null;
            }

            // Calculate fare
            const pickupTime = params.pickupTime || new Date();
            const fare = this.calculateFare(distanceKm, durationMinutes, pickupTime, config);

            return {
                estimatedFare: fare,
                distanceKm: Math.round(distanceKm * 100) / 100,
                durationMinutes,
                baseFare: config.base_fare,
                perKmRate: config.per_km_rate,
                perMinuteRate: config.per_minute_rate,
                minimumFare: config.minimum_fare,
                nightSurcharge: config.night_surcharge,
                isNightRate: this.isNightRate(pickupTime, config),
            };
        } catch (error) {
            console.error('Error calculating fare estimate:', error);
            return null;
        }
    }

    /**
     * Calculate fare based on distance, time, and fare config
     */
    calculateFare(
        distanceKm: number,
        durationMinutes: number,
        pickupTime: Date,
        config: FareConfig
    ): number {
        // Calculate base fare
        let fare = config.base_fare + (distanceKm * config.per_km_rate) + (durationMinutes * config.per_minute_rate);

        // Apply minimum fare
        if (fare < config.minimum_fare) {
            fare = config.minimum_fare;
        }

        // Apply night surcharge if applicable
        if (this.isNightRate(pickupTime, config)) {
            fare += config.night_surcharge;
        }

        // Round to 2 decimal places
        return Math.round(fare * 100) / 100;
    }

    /**
     * Check if the given time is in night rate period
     */
    isNightRate(time: Date, config: FareConfig): boolean {
        const hour = time.getHours();
        return hour >= config.night_start_hour || hour < config.night_end_hour;
    }

    /**
     * Calculate fare using database function (RPC)
     */
    async calculateFareRPC(
        distanceKm: number,
        durationMinutes: number,
        pickupTime: Date = new Date()
    ): Promise<number | null> {
        try {
            const { data, error } = await supabase.rpc('calculate_fare', {
                distance_km: distanceKm,
                duration_minutes: durationMinutes,
                pickup_time: pickupTime.toISOString(),
            });

            if (error) {
                console.error('Error calculating fare via RPC:', error);
                // Fallback to local calculation
                const config = await this.getFareConfig();
                if (config) {
                    return this.calculateFare(distanceKm, durationMinutes, pickupTime, config);
                }
                return null;
            }

            return data;
        } catch (error) {
            console.error('Error in calculateFareRPC:', error);
            return null;
        }
    }

    /**
     * Get fare breakdown
     */
    async getFareBreakdown(params: FareCalculationParams): Promise<FareEstimate | null> {
        return this.calculateFareEstimate(params);
    }

    /**
     * Update fare configuration (admin function)
     */
    async updateFareConfig(
        configId: string,
        updates: Partial<FareConfig>
    ): Promise<FareConfig | null> {
        try {
            // Deactivate all existing configs first
            await supabase
                .from('fare_config')
                .update({ is_active: false })
                .eq('is_active', true);

            // Insert new config
            const { data, error } = await supabase
                .from('fare_config')
                .insert({
                    ...updates,
                    is_active: true,
                    effective_from: new Date().toISOString(),
                })
                .select()
                .single();

            if (error) {
                console.error('Error updating fare config:', error);
                return null;
            }

            // Clear cache
            this.cachedFareConfig = null;

            return data;
        } catch (error) {
            console.error('Error updating fare config:', error);
            return null;
        }
    }

    /**
     * Get fare history (for analytics)
     */
    async getFareHistory(limit: number = 10): Promise<FareConfig[]> {
        try {
            const { data, error } = await supabase
                .from('fare_config')
                .select('*')
                .order('effective_from', { ascending: false })
                .limit(limit);

            if (error) {
                console.error('Error fetching fare history:', error);
                return [];
            }

            return data || [];
        } catch (error) {
            console.error('Error fetching fare history:', error);
            return [];
        }
    }

    /**
     * Format fare for display
     */
    formatFare(amount: number): string {
        return `₹${amount.toFixed(2)}`;
    }

    /**
     * Calculate fare for a trip (actual fare after completion)
     */
    async calculateTripFare(
        pickupLat: number,
        pickupLon: number,
        dropoffLat: number,
        dropoffLon: number,
        startTime: Date,
        endTime: Date
    ): Promise<number | null> {
        try {
            // Calculate distance
            const distanceKm = driverService.calculateDistance(
                pickupLat,
                pickupLon,
                dropoffLat,
                dropoffLon
            );

            // Calculate duration in minutes
            const durationMinutes = Math.ceil((endTime.getTime() - startTime.getTime()) / 60000);

            // Calculate fare
            return this.calculateFareRPC(distanceKm, durationMinutes, startTime);
        } catch (error) {
            console.error('Error calculating trip fare:', error);
            return null;
        }
    }

    /**
     * Validate fare configuration
     */
    validateFareConfig(config: Partial<FareConfig>): { valid: boolean; errors: string[] } {
        const errors: string[] = [];

        if (!config.base_fare || config.base_fare < 0) {
            errors.push('Base fare must be a positive number');
        }

        if (!config.per_km_rate || config.per_km_rate < 0) {
            errors.push('Per km rate must be a positive number');
        }

        if (!config.per_minute_rate || config.per_minute_rate < 0) {
            errors.push('Per minute rate must be a positive number');
        }

        if (!config.minimum_fare || config.minimum_fare < 0) {
            errors.push('Minimum fare must be a positive number');
        }

        if (config.night_surcharge && config.night_surcharge < 0) {
            errors.push('Night surcharge must be a positive number');
        }

        if (config.night_start_hour !== undefined && (config.night_start_hour < 0 || config.night_start_hour > 23)) {
            errors.push('Night start hour must be between 0 and 23');
        }

        if (config.night_end_hour !== undefined && (config.night_end_hour < 0 || config.night_end_hour > 23)) {
            errors.push('Night end hour must be between 0 and 23');
        }

        return {
            valid: errors.length === 0,
            errors,
        };
    }
}

// Export service instance
export const fareService = new FareService();

export type { FareService };
