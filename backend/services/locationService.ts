import * as ExpoLocation from 'expo-location';
import { driverService } from './driverService';

// Location types
export interface LocationCoords {
    latitude: number;
    longitude: number;
}

export interface AddressResult {
    address: string;
    city: string | null;
    state: string | null;
    country: string | null;
    postalCode: string | null;
}

export interface GeocodingResult {
    latitude: number;
    longitude: number;
    address: string;
}

export type LocationSubscription = ExpoLocation.LocationSubscription;

/**
 * Location Service - Handles GPS, geocoding, and location permissions
 */
class LocationService {
    private locationSubscription: LocationSubscription | null = null;
    private watchPositionOptions: ExpoLocation.LocationOptions = {
        accuracy: ExpoLocation.Accuracy.High,
        timeInterval: 3000, // 3 seconds
        distanceInterval: 5, // 5 meters
    };

    /**
     * Request location permissions
     */
    async requestPermissions(): Promise<boolean> {
        try {
            const { status: foregroundStatus } = await ExpoLocation.requestForegroundPermissionsAsync();

            if (foregroundStatus !== 'granted') {
                console.log('Foreground location permission not granted');
                return false;
            }

            // Request background permissions for continuous tracking
            const { status: backgroundStatus } = await ExpoLocation.requestBackgroundPermissionsAsync();

            if (backgroundStatus !== 'granted') {
                console.log('Background location permission not granted, using foreground only');
            }

            return true;
        } catch (error) {
            console.error('Error requesting location permissions:', error);
            return false;
        }
    }

    /**
     * Check if location permissions are granted
     */
    async hasPermissions(): Promise<boolean> {
        try {
            const { status } = await ExpoLocation.getForegroundPermissionsAsync();
            return status === 'granted';
        } catch (error) {
            console.error('Error checking permissions:', error);
            return false;
        }
    }

    /**
     * Get current location
     */
    async getCurrentLocation(): Promise<LocationCoords | null> {
        try {
            const hasPermission = await this.hasPermissions();
            if (!hasPermission) {
                const granted = await this.requestPermissions();
                if (!granted) return null;
            }

            const location = await ExpoLocation.getCurrentPositionAsync({
                accuracy: ExpoLocation.Accuracy.High,
            });

            return {
                latitude: location.coords.latitude,
                longitude: location.coords.longitude,
            };
        } catch (error) {
            console.error('Error getting current location:', error);
            return null;
        }
    }

    /**
     * Watch location changes
     */
    async watchLocation(
        callback: (location: LocationCoords) => void,
        options?: ExpoLocation.LocationOptions
    ): Promise<boolean> {
        try {
            const hasPermission = await this.hasPermissions();
            if (!hasPermission) {
                const granted = await this.requestPermissions();
                if (!granted) return false;
            }

            // Clear existing subscription
            this.stopWatchingLocation();

            this.locationSubscription = await ExpoLocation.watchPositionAsync(
                options || this.watchPositionOptions,
                (location) => {
                    callback({
                        latitude: location.coords.latitude,
                        longitude: location.coords.longitude,
                    });
                }
            );

            return true;
        } catch (error) {
            console.error('Error watching location:', error);
            return false;
        }
    }

    /**
     * Stop watching location
     */
    stopWatchingLocation(): void {
        if (this.locationSubscription) {
            this.locationSubscription.remove();
            this.locationSubscription = null;
        }
    }

    /**
     * Reverse geocode coordinates to address
     */
    async reverseGeocode(latitude: number, longitude: number): Promise<AddressResult | null> {
        try {
            const results = await ExpoLocation.reverseGeocodeAsync({
                latitude,
                longitude,
            });

            if (results.length === 0) {
                return null;
            }

            const result = results[0];

            // Build address string
            const addressParts: string[] = [];
            if (result.street) addressParts.push(result.street);
            if (result.district) addressParts.push(result.district);
            if (result.city) addressParts.push(result.city);
            if (result.region) addressParts.push(result.region);
            if (result.country) addressParts.push(result.country);

            return {
                address: addressParts.join(', ') || 'Address unknown',
                city: result.city || null,
                state: result.region || null,
                country: result.country || null,
                postalCode: result.postalCode || null,
            };
        } catch (error) {
            console.error('Error reverse geocoding:', error);
            return null;
        }
    }

    /**
     * Geocode address to coordinates
     */
    async geocodeAddress(address: string): Promise<GeocodingResult | null> {
        try {
            const results = await ExpoLocation.geocodeAsync(address);

            if (results.length === 0) {
                return null;
            }

            const result = results[0];

            // Get the readable address
            const reverseResult = await this.reverseGeocode(result.latitude, result.longitude);

            return {
                latitude: result.latitude,
                longitude: result.longitude,
                address: reverseResult?.address || address,
            };
        } catch (error) {
            console.error('Error geocoding address:', error);
            return null;
        }
    }

    /**
     * Search for places
     */
    async searchPlaces(query: string): Promise<GeocodingResult[]> {
        try {
            const results = await ExpoLocation.geocodeAsync(query);

            // Get addresses for all results
            const geocodeResults: GeocodingResult[] = [];

            for (const result of results.slice(0, 5)) {
                const address = await this.reverseGeocode(result.latitude, result.longitude);
                geocodeResults.push({
                    latitude: result.latitude,
                    longitude: result.longitude,
                    address: address?.address || query,
                });
            }

            return geocodeResults;
        } catch (error) {
            console.error('Error searching places:', error);
            return [];
        }
    }

    /**
     * Calculate distance between two points
     */
    calculateDistance(
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number
    ): number {
        return driverService.calculateDistance(lat1, lon1, lat2, lon2);
    }

    /**
     * Calculate bearing between two points
     */
    calculateBearing(
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number
    ): number {
        const dLon = this.toRad(lon2 - lon1);
        const y = Math.sin(dLon) * Math.cos(this.toRad(lat2));
        const x =
            Math.cos(this.toRad(lat1)) * Math.sin(this.toRad(lat2)) -
            Math.sin(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) * Math.cos(dLon);
        const bearing = Math.atan2(y, x);
        return (this.toDeg(bearing) + 360) % 360;
    }

    /**
     * Get formatted distance string
     */
    formatDistance(distanceKm: number): string {
        if (distanceKm < 1) {
            return `${Math.round(distanceKm * 1000)} m`;
        }
        return `${distanceKm.toFixed(1)} km`;
    }

    /**
     * Get formatted duration string
     */
    formatDuration(minutes: number): string {
        if (minutes < 60) {
            return `${Math.round(minutes)} min`;
        }
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = Math.round(minutes % 60);
        return `${hours}h ${remainingMinutes}m`;
    }

    /**
     * Check if location is within a radius
     */
    isWithinRadius(
        centerLat: number,
        centerLon: number,
        pointLat: number,
        pointLon: number,
        radiusKm: number
    ): boolean {
        const distance = this.calculateDistance(centerLat, centerLon, pointLat, pointLon);
        return distance <= radiusKm;
    }

    /**
     * Get bounding box for a location and radius
     */
    getBoundingBox(
        latitude: number,
        longitude: number,
        radiusKm: number
    ): {
        minLat: number;
        maxLat: number;
        minLon: number;
        maxLon: number;
    } {
        // Approximate degrees per km
        const latDelta = radiusKm / 111.0;
        const lonDelta = radiusKm / (111.0 * Math.cos(this.toRad(latitude)));

        return {
            minLat: latitude - latDelta,
            maxLat: latitude + latDelta,
            minLon: longitude - lonDelta,
            maxLon: longitude + lonDelta,
        };
    }

    /**
     * Format coordinates for display
     */
    formatCoordinates(latitude: number, longitude: number): string {
        const latDir = latitude >= 0 ? 'N' : 'S';
        const lonDir = longitude >= 0 ? 'E' : 'W';
        return `${Math.abs(latitude).toFixed(4)}°${latDir}, ${Math.abs(longitude).toFixed(4)}°${lonDir}`;
    }

    /**
     * Helper: Convert degrees to radians
     */
    private toRad(deg: number): number {
        return deg * (Math.PI / 180);
    }

    /**
     * Helper: Convert radians to degrees
     */
    private toDeg(rad: number): number {
        return rad * (180 / Math.PI);
    }

    /**
     * Start continuous location tracking for driver
     */
    async startDriverTracking(
        driverId: string,
        callback?: (location: LocationCoords) => void
    ): Promise<boolean> {
        try {
            const hasPermission = await this.hasPermissions();
            if (!hasPermission) {
                const granted = await this.requestPermissions();
                if (!granted) return false;
            }

            await this.watchLocation(async (location) => {
                // Update in database
                await driverService.updateLocation(driverId, {
                    latitude: location.latitude,
                    longitude: location.longitude,
                });

                // Call optional callback
                if (callback) {
                    callback(location);
                }
            });

            return true;
        } catch (error) {
            console.error('Error starting driver tracking:', error);
            return false;
        }
    }

    /**
     * Stop driver location tracking
     */
    stopDriverTracking(driverId: string): void {
        this.stopWatchingLocation();
        // Optionally clear from database
        driverService.clearDriverLocation(driverId);
    }
}

// Export service instance
export const locationService = new LocationService();

export type { LocationService };
