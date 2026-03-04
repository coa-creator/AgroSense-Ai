import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { AppLayout } from '@/components/AppLayout';
import { LoadingState } from '@/components/LoadingState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { RiskBadge } from '@/components/RiskBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RefreshCw, Brain, Loader2, MapPin } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { fetchDailyWeather } from '@/services/weather';
import { generateRulesRecommendation, computeWeatherSummary } from '@/services/recommendations';
import { format, subDays } from 'date-fns';
import { toast } from 'sonner';

export default function ParcelDetails() {
  const { id } = useParams<{ id: string }>();
  const [parcel, setParcel] = useState<any>(null);
  const [weather, setWeather] = useState<any[]>([]);
  const [recs, setRecs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [genRec, setGenRec] = useState(false);

  useEffect(() => { if (id) loadAll(); }, [id]);

  const loadAll = async () => {
    setLoading(true);
    const [pRes, wRes, rRes] = await Promise.all([
      supabase.from('parcels').select('*').eq('id', id!).single(),
      supabase.from('weather_daily').select('*').eq('parcel_id', id!).order('date', { ascending: true }),
      supabase.from('recommendations').select('*').eq('parcel_id', id!).order('created_at', { ascending: false }),
    ]);
    setParcel(pRes.data);
    setWeather(wRes.data || []);
    setRecs(rRes.data || []);
    setLoading(false);
  };

  const syncWeather = async () => {
    if (!parcel) return;
    setSyncing(true);
    try {
      const end = format(new Date(), 'yyyy-MM-dd');
      const start = format(subDays(new Date(), 13), 'yyyy-MM-dd');
      const data = await fetchDailyWeather(parcel.lat, parcel.lon, start, end);

      for (const d of data) {
        await supabase.from('weather_daily').upsert(
          { parcel_id: id!, date: d.date, precip_mm: d.precip_mm, temp_min: d.temp_min, temp_max: d.temp_max },
          { onConflict: 'parcel_id,date' }
        );
      }
      toast.success('Meteo podaci osveženi');
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Greška pri osvežavanju');
    } finally {
      setSyncing(false);
    }
  };

  const generateRecommendation = async () => {
    if (!parcel) return;
    setGenRec(true);
    try {
      const { data: w } = await supabase
        .from('weather_daily')
        .select('precip_mm, temp_min, temp_max')
        .eq('parcel_id', id!)
        .order('date', { ascending: false })
        .limit(7);

      if (!w || w.length === 0) {
        toast.error('Nema meteo podataka. Osvežite ih prvo.');
        return;
      }

      const summary = computeWeatherSummary(w);
      const rec = generateRulesRecommendation(parcel.culture_type || 'opšta kultura', parcel.area_ha, summary);

      await supabase.from('recommendations').insert({
        parcel_id: id!,
        source: rec.source,
        summary: rec.summary,
        details: rec.details,
        risk_level: rec.risk_level,
        inputs: { ...summary, culture_type: parcel.culture_type, area_ha: parcel.area_ha },
      });
      toast.success('Preporuka generisana');
      await loadAll();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setGenRec(false);
    }
  };

  if (loading) return <AppLayout><LoadingState /></AppLayout>;
  if (!parcel) return <AppLayout><ErrorBanner message="Parcela nije pronađena" /></AppLayout>;

  const chartData = weather.slice(-14).map(w => ({
    date: format(new Date(w.date), 'dd.MM'),
    padavine: Number(w.precip_mm),
    'temp min': Number(w.temp_min),
    'temp max': Number(w.temp_max),
  }));

  return (
    <AppLayout>
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">{parcel.name}</h1>
            <p className="text-sm text-muted-foreground flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> {parcel.culture_type || '—'} · {parcel.area_ha} ha · {parcel.lat}, {parcel.lon}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={syncWeather} disabled={syncing} className="gap-2">
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Osveži meteo
            </Button>
            <Button onClick={generateRecommendation} disabled={genRec} className="gap-2">
              {genRec ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
              Nova preporuka
            </Button>
          </div>
        </div>

        {/* Charts */}
        {chartData.length > 0 && (
          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-base font-display">Padavine (mm)</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(150 15% 88%)" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="padavine" fill="hsl(152 45% 28%)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base font-display">Temperatura (°C)</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(150 15% 88%)" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="temp max" stroke="hsl(0 72% 51%)" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="temp min" stroke="hsl(210 80% 50%)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Weather table */}
        <Card>
          <CardHeader><CardTitle className="text-base font-display">Meteo podaci (poslednjih 14 dana)</CardTitle></CardHeader>
          <CardContent>
            {weather.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Nema podataka. Kliknite "Osveži meteo".</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Datum</TableHead>
                      <TableHead>Padavine (mm)</TableHead>
                      <TableHead>Temp min (°C)</TableHead>
                      <TableHead>Temp max (°C)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {weather.slice(-14).reverse().map(w => (
                      <TableRow key={w.id}>
                        <TableCell>{format(new Date(w.date), 'dd.MM.yyyy')}</TableCell>
                        <TableCell>{Number(w.precip_mm).toFixed(1)}</TableCell>
                        <TableCell>{Number(w.temp_min).toFixed(1)}</TableCell>
                        <TableCell>{Number(w.temp_max).toFixed(1)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recommendations */}
        <Card>
          <CardHeader><CardTitle className="text-base font-display">Istorija preporuka</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {recs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Nema preporuka</p>
            ) : recs.map(r => (
              <div key={r.id} className="border border-border rounded-lg p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <RiskBadge level={r.risk_level} />
                  <span className="text-xs text-muted-foreground">{r.source} · {format(new Date(r.created_at), 'dd.MM.yyyy HH:mm')}</span>
                </div>
                <p className="text-sm font-medium">{r.summary}</p>
                {r.details && <p className="text-sm text-muted-foreground">{r.details}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
