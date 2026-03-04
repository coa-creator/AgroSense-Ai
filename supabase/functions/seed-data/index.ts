import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const users = [
      { username: 'admin', password: 'Admin123!', full_name: 'Administrator', role: 'admin' },
      { username: 'marko', password: 'Marko123!', full_name: 'Marko Petrović', role: 'user' },
      { username: 'ana', password: 'Ana12345!', full_name: 'Ana Jovanović', role: 'user' },
      { username: 'nikola', password: 'Nikola123!', full_name: 'Nikola Stojanović', role: 'user' },
    ];

    // Get cities
    const { data: cities } = await supabase.from('cities').select('id, name');
    const cityMap: Record<string, string> = {};
    (cities || []).forEach(c => { cityMap[c.name] = c.id; });

    const createdUsers: Record<string, string> = {};

    for (const u of users) {
      const email = `${u.username}@agrosense.local`;
      
      // Check if user exists
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', u.username)
        .maybeSingle();

      if (existingProfile) {
        createdUsers[u.username] = existingProfile.id;
        continue;
      }

      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: u.password,
        email_confirm: true,
        user_metadata: { username: u.username, full_name: u.full_name, role: u.role },
      });

      if (error) {
        console.log(`User ${u.username} error:`, error.message);
        continue;
      }

      createdUsers[u.username] = data.user.id;

      // Assign city
      const cityName = u.username === 'admin' ? 'Beograd' : 
                       u.username === 'marko' ? 'Novi Sad' :
                       u.username === 'ana' ? 'Subotica' : 'Zrenjanin';
      
      await supabase.from('profiles').update({ 
        city_id: cityMap[cityName] || null 
      }).eq('id', data.user.id);
    }

    // Create parcels
    const parcelsData = [
      { user: 'marko', name: 'Njiva Futog', area_ha: 5.5, culture_type: 'paprika', lat: 45.2461, lon: 19.7131 },
      { user: 'marko', name: 'Vinograd Sremski', area_ha: 2.0, culture_type: 'vinograd', lat: 45.1167, lon: 19.8500 },
      { user: 'marko', name: 'Njiva Čenej', area_ha: 8.0, culture_type: 'kukuruz', lat: 45.3200, lon: 19.7800 },
      { user: 'ana', name: 'Parcela Palić', area_ha: 3.2, culture_type: 'paradajz', lat: 46.1000, lon: 19.7667 },
      { user: 'ana', name: 'Parcela Bajmok', area_ha: 6.0, culture_type: 'pšenica', lat: 46.0833, lon: 19.6000 },
      { user: 'nikola', name: 'Njiva Ečka', area_ha: 4.5, culture_type: 'suncokret', lat: 45.3167, lon: 20.4333 },
      { user: 'nikola', name: 'Parcela Melenci', area_ha: 7.0, culture_type: 'soja', lat: 45.5167, lon: 20.3167 },
      { user: 'nikola', name: 'Njiva Elemir', area_ha: 3.0, culture_type: 'paprika', lat: 45.4333, lon: 20.3000 },
    ];

    const createdParcels: { id: string; name: string; user: string }[] = [];

    for (const p of parcelsData) {
      const userId = createdUsers[p.user];
      if (!userId) continue;

      const { data: existing } = await supabase
        .from('parcels')
        .select('id')
        .eq('user_id', userId)
        .eq('name', p.name)
        .maybeSingle();

      if (existing) {
        createdParcels.push({ id: existing.id, name: p.name, user: p.user });
        continue;
      }

      const { data, error } = await supabase.from('parcels').insert({
        user_id: userId,
        name: p.name,
        area_ha: p.area_ha,
        culture_type: p.culture_type,
        lat: p.lat,
        lon: p.lon,
      }).select('id').single();

      if (data) createdParcels.push({ id: data.id, name: p.name, user: p.user });
    }

    // Seed weather data (14 days)
    const today = new Date();
    for (const parcel of createdParcels) {
      // Check if already has data
      const { count } = await supabase
        .from('weather_daily')
        .select('*', { count: 'exact', head: true })
        .eq('parcel_id', parcel.id);
      
      if ((count || 0) > 5) continue;

      for (let i = 13; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        const dateStr = date.toISOString().split('T')[0];
        
        // Realistic-ish random data
        const precip = Math.random() < 0.4 ? 0 : Math.round(Math.random() * 15 * 10) / 10;
        const tempMin = Math.round((10 + Math.random() * 10) * 10) / 10;
        const tempMax = Math.round((tempMin + 8 + Math.random() * 7) * 10) / 10;

        await supabase.from('weather_daily').upsert({
          parcel_id: parcel.id,
          date: dateStr,
          precip_mm: precip,
          temp_min: tempMin,
          temp_max: tempMax,
        }, { onConflict: 'parcel_id,date' });
      }
    }

    // Seed recommendations
    const recTemplates = [
      { source: 'rules', summary: 'Navodnjavanje preporučeno danas', risk_level: 'red', details: 'Niske padavine u poslednjih 7 dana.' },
      { source: 'rules', summary: 'Pratite stanje zemljišta', risk_level: 'yellow', details: 'Umerene padavine, moguće kratko zalivanje.' },
      { source: 'ai', summary: 'Odložite navodnjavanje', risk_level: 'green', details: 'Dovoljno padavina za naredna 3 dana.' },
      { source: 'rules', summary: 'Razmotrite đubrenje nakon kiše', risk_level: 'yellow', details: 'Jaka kiša može sprati hraniva.' },
    ];

    for (const parcel of createdParcels) {
      const { count } = await supabase
        .from('recommendations')
        .select('*', { count: 'exact', head: true })
        .eq('parcel_id', parcel.id);

      if ((count || 0) > 0) continue;

      // Add 2-3 recs per parcel
      const numRecs = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < numRecs; i++) {
        const template = recTemplates[Math.floor(Math.random() * recTemplates.length)];
        const date = new Date(today);
        date.setDate(date.getDate() - i * 3);
        
        await supabase.from('recommendations').insert({
          parcel_id: parcel.id,
          source: template.source as 'ai' | 'rules',
          summary: template.summary,
          details: template.details,
          risk_level: template.risk_level,
          created_at: date.toISOString(),
          inputs: { seeded: true },
        });
      }
    }

    return new Response(JSON.stringify({ 
      success: true, 
      users: Object.keys(createdUsers),
      parcels: createdParcels.length 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
