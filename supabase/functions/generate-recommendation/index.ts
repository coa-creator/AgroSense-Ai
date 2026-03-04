import "https://deno.land/x/xhr@0.1.0/mod.ts";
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
    const { parcel_id } = await req.json();
    if (!parcel_id) throw new Error('parcel_id required');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const geminiKey = Deno.env.get('GEMINI_API_KEY');

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get parcel
    const { data: parcel } = await supabase.from('parcels').select('*').eq('id', parcel_id).single();
    if (!parcel) throw new Error('Parcel not found');

    // Get last 7 days weather
    const { data: weather } = await supabase
      .from('weather_daily')
      .select('precip_mm, temp_min, temp_max, date')
      .eq('parcel_id', parcel_id)
      .order('date', { ascending: false })
      .limit(7);

    if (!weather || weather.length === 0) {
      throw new Error('No weather data available');
    }

    const totalPrecip = weather.reduce((s, w) => s + Number(w.precip_mm), 0);
    const avgTempMin = weather.reduce((s, w) => s + Number(w.temp_min || 0), 0) / weather.length;
    const avgTempMax = weather.reduce((s, w) => s + Number(w.temp_max || 0), 0) / weather.length;

    let result: any;

    if (geminiKey) {
      // Try Gemini AI
      try {
        const prompt = `Ti si AI agronomski savetnik. Na osnovu sledećih podataka, daj preporuku na srpskom jeziku za navodnjavanje i đubrenje.

Kultura: ${parcel.culture_type || 'opšta'}
Površina: ${parcel.area_ha} ha
Padavine poslednjih 7 dana: ukupno ${totalPrecip.toFixed(1)} mm
Prosečna min temperatura: ${avgTempMin.toFixed(1)}°C
Prosečna max temperatura: ${avgTempMax.toFixed(1)}°C

Odgovori u JSON formatu:
{"summary": "kratka preporuka do 100 karaktera", "details": "detaljnija preporuka do 500 karaktera", "risk_level": "green/yellow/red"}

Samo JSON, bez dodatnog teksta.`;

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
            }),
          }
        );

        const geminiData = await geminiRes.json();
        const text = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '';
        
        // Try to parse JSON from response
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          result = { source: 'ai', ...parsed };
        }
      } catch (e) {
        console.log('Gemini failed, falling back to rules:', e);
      }
    }

    // Fallback rules-based
    if (!result) {
      if (totalPrecip < 5) {
        result = {
          source: 'rules',
          summary: 'Navodnjavanje preporučeno danas ili sutra ujutru',
          details: `Padavine za 7 dana: ${totalPrecip.toFixed(1)} mm (kritično nisko). Temp: ${avgTempMin.toFixed(1)}–${avgTempMax.toFixed(1)}°C. Preporučuje se intenzivno navodnjavanje za ${parcel.culture_type || 'kulturu'} na ${parcel.area_ha} ha.`,
          risk_level: 'red',
        };
      } else if (totalPrecip <= 15) {
        result = {
          source: 'rules',
          summary: 'Pratite stanje, moguće kratko zalivanje',
          details: `Padavine za 7 dana: ${totalPrecip.toFixed(1)} mm (umerene). Temp: ${avgTempMin.toFixed(1)}–${avgTempMax.toFixed(1)}°C. Pratite vlažnost i zalivajte po potrebi.`,
          risk_level: 'yellow',
        };
      } else {
        result = {
          source: 'rules',
          summary: 'Odložite navodnjavanje, dovoljno padavina',
          details: `Padavine za 7 dana: ${totalPrecip.toFixed(1)} mm (dovoljno). Temp: ${avgTempMin.toFixed(1)}–${avgTempMax.toFixed(1)}°C. Nema potrebe za dodatnim navodnjavanjem.`,
          risk_level: 'green',
        };
      }
    }

    // Save to DB
    const { data: rec, error } = await supabase.from('recommendations').insert({
      parcel_id,
      source: result.source,
      summary: result.summary,
      details: result.details,
      risk_level: result.risk_level,
      inputs: { totalPrecip, avgTempMin, avgTempMax, culture_type: parcel.culture_type, area_ha: parcel.area_ha },
    }).select().single();

    if (error) throw error;

    return new Response(JSON.stringify(rec), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
