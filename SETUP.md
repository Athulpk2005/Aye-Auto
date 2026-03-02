# Aye Auto - Supabase Backend Setup Guide

This guide provides step-by-step instructions for setting up the Supabase backend for the Aye Auto app.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Supabase Project Setup](#supabase-project-setup)
3. [Database Schema Setup](#database-schema-setup)
4. [Environment Configuration](#environment-configuration)
5. [Frontend Dependencies](#frontend-dependencies)
6. [Phone Authentication Setup](#phone-authentication-setup)
7. [Testing the Setup](#testing-the-setup)

---

## Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [npm](https://www.npmjs.com/) or [yarn](https://yarnpkg.com/)
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- [Supabase Account](https://supabase.com/)

---

## Supabase Project Setup

### Step 1: Create a New Supabase Project

1. Go to [supabase.com](https://supabase.com/) and sign in
2. Click **"New Project"**
3. Enter project details:
   - **Name**: `auto-rickshaw-finder`
   - **Database Password**: Create a strong password (save this!)
   - **Region**: Select closest to your users
4. Click **"Create new project"**
5. Wait for the project to be provisioned (~2 minutes)

### Step 2: Get Your Supabase Credentials

1. Go to **Project Settings** → **API**
2. Copy the following:
   - **Project URL**: `https://your-project-ref.supabase.co`
   - **anon public key**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`

---

## Database Schema Setup

### Step 1: Run the SQL Schema

1. Go to **SQL Editor** in Supabase dashboard
2. Click **"New query"**
3. Copy and paste the contents of [`database/schema.sql`](database/schema.sql)
4. Click **"Run"** to execute

### Step 2: Verify Tables Created

Check the following tables exist in **Table Editor**:
- [ ] `profiles` - User profiles
- [ ] `driver_locations` - Real-time driver locations
- [ ] `fare_config` - Fare configuration
- [ ] `trips` - Trip records

### Step 3: Verify Functions Created

Check the following functions in **Database** → **Functions**:
- [ ] `calculate_distance` - Distance calculation
- [ ] `find_nearby_drivers` - Find nearby available drivers
- [ ] `calculate_fare` - Fare calculation

---

## Environment Configuration

### Step 1: Create Environment Variables

Create a `.env` file in the project root:

```env
# Supabase Configuration
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

### Step 2: Update Existing Configuration

The Supabase client is configured in [`lib/supabase.ts`](lib/supabase.ts):

```typescript
// Replace these with your actual credentials
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'YOUR_SUPABASE_URL';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'YOUR_SUPABASE_ANON_KEY';
```

---

## Frontend Dependencies

### Step 1: Install Required Packages

```bash
cd aeiauto
npm install @supabase/supabase-js expo-location expo-linking expo-status-bar
```

Or with Expo:

```bash
npx expo install @supabase/supabase-js expo-location expo-linking expo-status-bar
```

### Step 2: Verify Dependencies

Check [`package.json`](package.json) includes:

```json
{
  "dependencies": {
    "@supabase/supabase-js": "^2.39.0",
    "expo-location": "~17.0.0"
  }
}
```

---

## Phone Authentication Setup

### Step 1: Configure Auth Providers

1. Go to **Authentication** → **Providers** in Supabase dashboard
2. Enable **Phone** provider:
   - Click **"Enable Phone provider"**
   - Leave defaults (Twilio will be used by default)
   - Click **"Save"**

### Step 2: Configure Auth Settings

1. Go to **Authentication** → **Settings**
2. Under **Site URL**, add: `https://yourproject.exp.direct` (or your custom domain)
3. Under **Redirect URLs**, add:
   - `exp://localhost:8081`
   - `https://yourproject.exp.direct`
4. Click **"Save"**

### Step 3: Enable Phone Sign-Up

Users can now sign up with their phone number. The OTP will be sent via SMS.

---

## Database Schema Overview

### Tables

| Table | Description |
|-------|-------------|
| `profiles` | User profiles (passengers and drivers) |
| `driver_locations` | Real-time GPS coordinates of drivers |
| `fare_config` | Fare rates and configuration |
| `trips` | Trip records between passengers and drivers |

### Row Level Security (RLS)

- Users can only view/edit their own profiles
- Driver locations are visible to all authenticated users
- Fare config is publicly readable
- Trips can only be viewed by involved parties

### Key Functions

| Function | Description |
|----------|-------------|
| `calculate_distance` | Haversine formula for distance |
| `find_nearby_drivers` | Find available drivers within radius |
| `calculate_fare` | Calculate fare based on distance/time |

---

## Service Modules

### Auth Service ([`services/authService.ts`](services/authService.ts))

```typescript
import { authService, profileService } from './services';

// Send OTP
const result = await authService.sendOTP('+1234567890');

// Verify OTP
const { data, error } = await authService.verifyOTP('+1234567890', '123456');

// Get current user
const user = await authService.getCurrentUser();

// Get profile
const profile = await profileService.getProfile(user.id);

// Update profile
await profileService.updateProfile(user.id, { fullName: 'John Doe' });

// Set driver availability
await profileService.setDriverAvailability(user.id, true);
```

### Driver Service ([`services/driverService.ts`](services/driverService.ts))

```typescript
import { driverService } from './services';

// Update driver location
await driverService.updateLocation(driverId, {
  latitude: 12.9716,
  longitude: 77.5946,
  heading: 180,
  speed: 30,
  accuracy: 10
});

// Find nearby drivers
const drivers = await driverService.findNearbyDrivers(
  12.9716,  // pickup latitude
  77.5946,  // pickup longitude
  5,        // radius in km
  10        // limit results
);

// Subscribe to driver location updates
const unsubscribe = driverService.subscribeToDriverLocation(
  driverId,
  (location) => console.log('New location:', location)
);
```

### Fare Service ([`services/fareService.ts`](services/fareService.ts))

```typescript
import { fareService } from './services';

// Calculate fare estimate
const fare = await fareService.calculateFareEstimate({
  pickupLatitude: 12.9716,
  pickupLongitude: 77.5946,
  dropoffLatitude: 12.9352,
  dropoffLongitude: 77.6245,
});

// Format fare for display
const displayFare = fareService.formatFare(fare.estimatedFare); // "₹125.00"
```

### Location Service ([`services/locationService.ts`](services/locationService.ts))

```typescript
import { locationService } from './services';

// Request permissions
const hasPermission = await locationService.requestPermissions();

// Get current location
const location = await locationService.getCurrentLocation();

// Reverse geocode
const address = await locationService.reverseGeocode(12.9716, 77.5946);

// Geocode address
const coords = await locationService.geocodeAddress('MG Road, Bangalore');

// Watch location
await locationService.watchLocation((location) => {
  console.log('New location:', location);
});

// Format distance
const distance = locationService.formatDistance(2.5); // "2.5 km"
```

---

## Testing the Setup

### Step 1: Test Database Connection

Run this in the SQL Editor:

```sql
-- Test fare calculation
SELECT calculate_fare(5.0, 15, NOW());

-- Test distance calculation
SELECT calculate_distance(12.9716, 77.5946, 12.9352, 77.6245);
```

### Step 2: Test API

1. Create a test user with phone auth
2. Check the `profiles` table has the new user
3. Insert a test driver location
4. Query nearby drivers

### Step 3: Run the App

```bash
cd aeiauto
npx expo start
```

---

## Project Structure

```
aeiauto/
├── lib/
│   └── supabase.ts           # Supabase client & types
├── services/
│   ├── index.ts              # Service exports
│   ├── authService.ts        # Authentication service
│   ├── driverService.ts      # Driver location service
│   ├── fareService.ts        # Fare calculation service
│   └── locationService.ts   # Location & geocoding service
├── database/
│   └── schema.sql           # Database schema
├── SETUP.md                  # This file
└── app/                      # Expo app screens
```

---

## Default Fare Configuration

The database includes default fare settings:

| Parameter | Value |
|-----------|-------|
| Base Fare | ₹25.00 |
| Per Km Rate | ₹10.00 |
| Per Minute Rate | ₹1.00 |
| Minimum Fare | ₹25.00 |
| Night Surcharge | ₹10.00 |
| Night Hours | 10 PM - 5 AM |

---

## Troubleshooting

### Common Issues

1. **OTP not received**: Check phone number format (+country code)
2. **Location permission denied**: Enable in device settings
3. **Realtime not working**: Verify `supabase_realtime` publication
4. **RLS errors**: Check policy configurations

### Enable Console Logging

Add to your code for debugging:

```typescript
// In development
const supabase = createClient(url, key, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
```

---

## Next Steps

1. [ ] Implement login screen with phone input
2. [ ] Add map view with driver markers
3. [ ] Implement trip booking flow
4. [ ] Add driver online/offline toggle
5. [ ] Implement fare calculation UI

---

## Support

- [Supabase Documentation](https://supabase.com/docs)
- [Expo Location Docs](https://docs.expo.dev/versions/latest/sdk/location/)
- [GitHub Issues](https://github.com/your-repo/issues)
