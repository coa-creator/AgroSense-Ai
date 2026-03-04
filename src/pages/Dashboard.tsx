import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { AppLayout } from '@/components/AppLayout';
import { LoadingState } from '@/components/LoadingState';
import { RiskBadge } from '@/components/RiskBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Map, Droplets, Brain, ArrowRight, Loader2 } from 'lucide-react';
import { generateRulesRecommendation, computeWeatherSummary } from '@/services/recommendations';
import { toast } from 'sonner';

interface ParcelWithData {
  id: string;
  name: string;
  culture_type: string | null;
  area_ha: number;
  lat: number;
  lon: number;
  lastRec?: { summary: string; risk_level: string };
  recentPrecip: number[];
}

export default function Dashboard() {
  const { profile } = useAuth();
  const [parcels, setParcels] = useState<ParcelWithData[]>([]);
  const [recentRecs, setRecentRecs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data: parcelsData } = await supabase
        .from('parcels')
        .select('*')
        .order('created_at', { ascending: false });

      const enriched: ParcelWithData[] = [];
      for (const p of parcelsData || []) {
        // Get latest recommendation
        const { data: recs } = await supabase
          .from('recommendations')
          .select('summary, risk_level')
          .eq('parcel_id', p.id)
          .order('created_at', { ascending: false })
          .limit(1);

        // Get last 3 days precip
        const { data: weather } = await supabase
          .from('weather_daily')
          .select('precip_mm')
          .eq('parcel_id', p.id)
          .order('date', { ascending: false })
          .limit(3);

        enriched.push({
          ...p,
          lastRec: recs?.[0],
          recentPrecip: (weather || []).map(w => Number(w.precip_mm)),
        });
      }
      setParcels(enriched);

      // All recent recs
      const { data: allRecs } = await supabase
        .from('recommendations')
        .select('*, parcels(name)')
        .order('created_at', { ascending: false })
        .limit(10);
      setRecentRecs(allRecs || []);
    } finally {
      setLoading(false);
    }
  };

  const generateAllRecommendations = async () => {
    setGenerating(true);
    try {
      for (const p of parcels) {
        const { data: weather } = await supabase
          .from('weather_daily')
          .select('precip_mm, temp_min, temp_max')
          .eq('parcel_id', p.id)
          .order('date', { ascending: false })
          .limit(7);

        if (!weather || weather.length === 0) continue;

        const summary = computeWeatherSummary(weather);
        const rec = generateRulesRecommendation(p.culture_type || 'opšta kultura', p.area_ha, summary);

        await supabase.from('recommendations').insert({
          parcel_id: p.id,
          source: rec.source,
          summary: rec.summary,
          details: rec.details,
          risk_level: rec.risk_level,
          inputs: { ...summary, culture_type: p.culture_type, area_ha: p.area_ha },
        });
      }
      toast.success('Preporuke generisane za sve parcele');
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Greška');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Dashboard</h1>
            <p className="text-sm text-muted-foreground">Dobrodošli, {profile?.full_name || profile?.username}</p>
          </div>
          <Button onClick={generateAllRecommendations} disabled={generating} className="gap-2">
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
            Generiši preporuke za sve
          </Button>
        </div>

        {loading ? <LoadingState /> : (
          <>
            {/* Parcels grid */}
            <div>
              <h2 className="font-display font-semibold text-lg mb-3">Vaše parcele</h2>
              {parcels.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center">
                    <Map className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground mb-3">Nemate parcela</p>
                    <Link to="/parcels"><Button size="sm">Dodaj parcelu</Button></Link>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {parcels.map(p => (
                    <Link key={p.id} to={`/parcels/${p.id}`}>
                      <Card className="hover:shadow-elevated transition-shadow cursor-pointer h-full">
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <CardTitle className="text-base font-display">{p.name}</CardTitle>
                            {p.lastRec && <RiskBadge level={p.lastRec.risk_level} />}
                          </div>
                          <p className="text-xs text-muted-foreground">{p.culture_type || '—'} · {p.area_ha} ha</p>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          {p.lastRec && (
                            <p className="text-sm">{p.lastRec.summary}</p>
                          )}
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Droplets className="h-3.5 w-3.5" />
                            Poslednjih 3 dana: {p.recentPrecip.map(v => `${v}mm`).join(', ') || '—'}
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Recent recommendations */}
            <div>
              <h2 className="font-display font-semibold text-lg mb-3">Nedavne preporuke</h2>
              <div className="space-y-2">
                {recentRecs.length === 0 && <p className="text-sm text-muted-foreground">Nema preporuka</p>}
                {recentRecs.map(r => (
                  <Card key={r.id} className="py-0">
                    <CardContent className="flex items-center gap-3 py-3">
                      <RiskBadge level={r.risk_level} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{r.summary}</p>
                        <p className="text-xs text-muted-foreground">{(r as any).parcels?.name} · {r.source}</p>
                      </div>
                      <Link to={`/parcels/${r.parcel_id}`}>
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      </Link>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
