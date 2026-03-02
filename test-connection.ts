// Test Supabase Database Connectivity
// Run this to verify your database connection

import { supabase } from './backend/lib/supabase';

async function testConnection() {
    console.log('🧪 Testing Supabase Connection...\n');

    // Test 1: Check profiles table
    console.log('1️⃣ Testing profiles table...');
    const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('*');

    if (profilesError) {
        console.error('❌ Profiles table error:', profilesError.message);
    } else {
        console.log('✅ Profiles table connected!', `(${profiles.length} rows)`);
    }

    // Test 2: Check driver_locations table
    console.log('\n2️⃣ Testing driver_locations table...');
    const { data: locations, error: locationsError } = await supabase
        .from('driver_locations')
        .select('*');

    if (locationsError) {
        console.error('❌ driver_locations table error:', locationsError.message);
    } else {
        console.log('✅ driver_locations table connected!', `(${locations.length} rows)`);
    }

    // Test 3: Check fare_config table
    console.log('\n3️⃣ Testing fare_config table...');
    const { data: fareConfig, error: fareError } = await supabase
        .from('fare_config')
        .select('*')
        .eq('is_active', true)
        .limit(1);

    if (fareError) {
        console.error('❌ fare_config table error:', fareError.message);
    } else {
        console.log('✅ fare_config table connected!');
        if (fareConfig && fareConfig.length > 0) {
            console.log('   Base fare:', fareConfig[0].base_fare);
            console.log('   Per km rate:', fareConfig[0].per_km_rate);
        }
    }

    // Test 4: Check trips table
    console.log('\n4️⃣ Testing trips table...');
    const { data: trips, error: tripsError } = await supabase
        .from('trips')
        .select('*');

    if (tripsError) {
        console.error('❌ trips table error:', tripsError.message);
    } else {
        console.log('✅ trips table connected!', `(${trips.length} rows)`);
    }

    // Test 5: Test realtime subscription
    console.log('\n5️⃣ Testing Realtime subscription...');
    const channel = supabase
        .channel('test-channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload: any) => {
            console.log('📡 Realtime change received:', payload);
        })
        .subscribe((status: any) => {
            if (status === 'SUBSCRIBED') {
                console.log('✅ Realtime connected!');
            } else {
                console.log('❌ Realtime subscription status:', status);
            }
        });

    console.log('\n🎉 Connection tests complete!\n');
}

testConnection().catch(console.error);
