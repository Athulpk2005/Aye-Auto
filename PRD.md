# Product Requirements Document (PRD): Local Auto-Rickshaw Finder

## 1. Project Overview

A mobile application platform connecting local auto-rickshaw drivers with passengers in real-time. The app aims to solve the unpredictability of finding an auto-rickshaw by showing live availability, estimated fares, and contact details.

## 2. Target Audience

- **Passengers**: Daily commuters, tourists, and locals looking for immediate transport.
- **Drivers**: Independent auto-rickshaw drivers looking to increase their daily trips without wandering aimlessly for passengers.

## 3. Key Features & Functionality

### A. Driver Module

- **Profile Management**: Drivers can upload their name, photo, vehicle number, and phone number.
- **Availability Toggle**: An "Online/Offline" switch to show if they are ready for a trip.
- **Live Location Streaming**: Real-time GPS updates when the driver is "Online."
- **Malayalam Interface**: Complete app UI in Malayalam for ease of use.

### B. Passenger Module

- **Nearby Discovery**: A map view showing available autos within a specific radius (e.g., 2km - 5km).
- **List View**: A list of nearby drivers sorted by distance.
- **Fare Estimator**: Users enter their destination; the app calculates the distance via Google Maps API and shows the estimated fare based on local government rates.
- **One-Click Call**: A button to directly call the driver from the app.

### C. Core System

- **Multilingual Support**: Support for English and Malayalam.
- **Real-time Synchronization**: Ensures the map updates instantly when a driver moves or goes offline.

## 4. User Flow

| Step | Passenger Action | Driver Action |
|------|------------------|---------------|
| 1 | Opens app, detects current location. | Switches status to "Online." |
| 2 | Views available autos on the map. | Drives/Waits at a stand; GPS updates. |
| 3 | Enters destination to check Fare Estimate. | — |
| 4 | Selects a driver and clicks "Call." | Receives a direct call from the passenger. |
| 5 | Reaches destination and pays (Offline). | Switches to "Offline" if taking a break. |

## 5. Technical Requirements

### Stack

- **Frontend**: React Native with Expo (Cross-platform Android/iOS)
- **Backend**: Supabase (PostgreSQL, Authentication, Realtime)
- **Maps/Location**: 
  - Google Maps SDK: For displaying the map
  - Google Directions API: To calculate distance for the Fare Estimate
- **Localization**: i18n (Internationalization) library to handle Malayalam/English toggles

### Database Schema

#### Tables

- **profiles**: User profiles (id, email, full_name, phone, user_type, vehicle_number, created_at)
- **driver_locations**: Real-time driver locations (id, driver_id, latitude, longitude, is_online, updated_at)
- **fare_config**: Fare configuration (id, base_fare, per_km_rate, minimum_fare)
- **trips**: Trip records (id, passenger_id, driver_id, pickup_location, dropoff_location, estimated_fare, status, created_at)

## 6. Success Metrics (KPIs)

- **Driver Retention**: How many drivers stay "Online" daily
- **User Engagement**: Number of "Call" clicks per day
- **Accuracy**: Percentage difference between the Fare Estimate and actual charged fare
