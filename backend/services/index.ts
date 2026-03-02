// Services index - Export all services
export { authService, profileService } from './authService';
export type { AuthService, ProfileService, AuthResult, SignUpData, UpdateProfileData } from './authService';

export { driverService } from './driverService';
export type { DriverService, LocationUpdate, NearbyDriver, LocationCallback, DriversCallback } from './driverService';

export { fareService } from './fareService';
export type { FareService, FareEstimate, FareCalculationParams } from './fareService';

export { locationService } from './locationService';
export type { LocationService, LocationCoords, AddressResult, GeocodingResult } from './locationService';

export { passengerService } from './passengerService';
export type { PassengerLocation, PassengerLocationCallback } from './passengerService';
