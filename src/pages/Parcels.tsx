import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { AppLayout } from '@/components/AppLayout';
import { LoadingState } from '@/components/LoadingState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Pencil, Trash2, MapPin } from 'lucide-react';
import { toast } from 'sonner';

interface Parcel {
  id: string;
  name: string;
  area_ha: number;
  culture_type: string | null;
  lat: number;
  lon: number;
  created_at: string;
}

export default function Parcels() {
  const { profile } = useAuth();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Parcel | null>(null);
  const [form, setForm] = useState({ name: '', area_ha: '1', culture_type: '', lat: '', lon: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from('parcels').select('*').order('created_at', { ascending: false });
    setParcels(data || []);
    setLoading(false);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', area_ha: '1', culture_type: '', lat: '', lon: '' });
    setError('');
    setDialogOpen(true);
  };

  const openEdit = (p: Parcel) => {
    setEditing(p);
    setForm({
      name: p.name,
      area_ha: String(p.area_ha),
      culture_type: p.culture_type || '',
      lat: String(p.lat),
      lon: String(p.lon),
    });
    setError('');
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const lat = parseFloat(form.lat);
    const lon = parseFloat(form.lon);
    if (isNaN(lat) || isNaN(lon)) { setError('Unesite validne koordinate'); return; }

    setSaving(true);
    try {
      const payload = {
        name: form.name,
        area_ha: parseFloat(form.area_ha) || 1,
        culture_type: form.culture_type || null,
        lat,
        lon,
        user_id: profile!.user_id,
      };

      if (editing) {
        const { error: err } = await supabase.from('parcels').update(payload).eq('id', editing.id);
        if (err) throw err;
        toast.success('Parcela ažurirana');
      } else {
        const { error: err } = await supabase.from('parcels').insert(payload);
        if (err) throw err;
        toast.success('Parcela kreirana');
      }
      setDialogOpen(false);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Obrisati parcelu?')) return;
    await supabase.from('parcels').delete().eq('id', id);
    toast.success('Parcela obrisana');
    await load();
  };

  return (
    <AppLayout>
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl font-bold">Parcele</h1>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreate} className="gap-2"><Plus className="h-4 w-4" /> Nova parcela</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-display">{editing ? 'Izmeni parcelu' : 'Nova parcela'}</DialogTitle>
              </DialogHeader>
              {error && <ErrorBanner message={error} />}
              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-2">
                  <Label>Naziv</Label>
                  <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Površina (ha)</Label>
                    <Input type="number" step="0.01" value={form.area_ha} onChange={e => setForm(f => ({ ...f, area_ha: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Kultura</Label>
                    <Input value={form.culture_type} onChange={e => setForm(f => ({ ...f, culture_type: e.target.value }))} placeholder="npr. paprika" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Geografska širina</Label>
                    <Input type="number" step="any" value={form.lat} onChange={e => setForm(f => ({ ...f, lat: e.target.value }))} placeholder="45.2671" required />
                  </div>
                  <div className="space-y-2">
                    <Label>Geografska dužina</Label>
                    <Input type="number" step="any" value={form.lon} onChange={e => setForm(f => ({ ...f, lon: e.target.value }))} placeholder="19.8335" required />
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Čuvam...' : 'Sačuvaj'}</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {loading ? <LoadingState /> : parcels.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <MapPin className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">Nemate parcela. Kliknite "Nova parcela" da dodate.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {parcels.map(p => (
              <Card key={p.id} className="group">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <Link to={`/parcels/${p.id}`}>
                      <CardTitle className="text-base font-display hover:text-primary transition-colors">{p.name}</CardTitle>
                    </Link>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(p.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{p.culture_type || '—'} · {p.area_ha} ha</p>
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {p.lat}, {p.lon}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
