import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AppLayout } from '@/components/AppLayout';
import { LoadingState } from '@/components/LoadingState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

export default function Reports() {
  const [loading, setLoading] = useState(true);
  const [precipByParcel, setPrecipByParcel] = useState<any[]>([]);
  const [recsByRisk, setRecsByRisk] = useState<any[]>([]);
  const [precipTrend, setPrecipTrend] = useState<any[]>([]);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    // Get all parcels
    const { data: parcels } = await supabase.from('parcels').select('id, name');

    if (parcels) {
      // Total precip per parcel (last 30 days)
      const precipData = [];
      for (const p of parcels) {
        const { data: w } = await supabase
          .from('weather_daily')
          .select('precip_mm')
          .eq('parcel_id', p.id)
          .gte('date', new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0]);

        const total = (w || []).reduce((sum, r) => sum + Number(r.precip_mm), 0);
        precipData.push({ name: p.name, ukupno: Math.round(total * 10) / 10 });
      }
      setPrecipByParcel(precipData.sort((a, b) => a.ukupno - b.ukupno));
    }

    // Recs by risk level
    const { data: recs } = await supabase.from('recommendations').select('risk_level');
    if (recs) {
      const counts = { green: 0, yellow: 0, red: 0 };
      recs.forEach(r => { counts[r.risk_level as keyof typeof counts]++; });
      setRecsByRisk([
        { level: 'Dobro', count: counts.green, fill: 'hsl(142 60% 40%)' },
        { level: 'Oprez', count: counts.yellow, fill: 'hsl(42 90% 50%)' },
        { level: 'Kritično', count: counts.red, fill: 'hsl(0 72% 51%)' },
      ]);
    }

    // Precip trend (aggregate by date, last 14 days)
    const { data: allWeather } = await supabase
      .from('weather_daily')
      .select('date, precip_mm')
      .gte('date', new Date(Date.now() - 14 * 86400000).toISOString().split('T')[0])
      .order('date');

    if (allWeather) {
      const byDate: Record<string, number> = {};
      allWeather.forEach(w => {
        byDate[w.date] = (byDate[w.date] || 0) + Number(w.precip_mm);
      });
      setPrecipTrend(Object.entries(byDate).map(([date, total]) => ({
        date: date.slice(5),
        ukupno: Math.round(total * 10) / 10,
      })));
    }

    setLoading(false);
  };

  return (
    <AppLayout>
      <div className="space-y-6 animate-fade-in">
        <h1 className="font-display text-2xl font-bold">Izveštaji</h1>

        {loading ? <LoadingState /> : (
          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle className="text-base font-display">Ukupne padavine po parceli (30 dana)</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={precipByParcel} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(150 15% 88%)" />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis dataKey="name" type="category" tick={{ fontSize: 12 }} width={100} />
                    <Tooltip />
                    <Bar dataKey="ukupno" fill="hsl(152 45% 28%)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base font-display">Preporuke po nivou rizika</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={recsByRisk}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(150 15% 88%)" />
                    <XAxis dataKey="level" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                      {recsByRisk.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-base font-display">Trend padavina (14 dana, sve parcele)</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={precipTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(150 15% 88%)" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="ukupno" stroke="hsl(152 45% 28%)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
