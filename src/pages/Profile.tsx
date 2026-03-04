import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { signOut } from '@/services/auth';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { LogOut, Save } from 'lucide-react';

export default function Profile() {
  const { profile, refreshProfile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [cityId, setCityId] = useState('');
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setCityId(profile.city_id || '');
    }
    supabase.from('cities').select('id, name').order('name').then(({ data }) => {
      if (data) setCities(data);
    });
  }, [profile]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await supabase.from('profiles').update({
        full_name: fullName,
        city_id: cityId || null,
      }).eq('id', profile!.user_id);
      await refreshProfile();
      toast.success('Profil ažuriran');
    } catch {
      toast.error('Greška pri čuvanju');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <AppLayout>
      <div className="max-w-lg mx-auto space-y-6 animate-fade-in">
        <h1 className="font-display text-2xl font-bold">Profil</h1>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-base">Informacije o nalogu</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-muted-foreground text-xs">Korisničko ime</Label>
              <p className="font-medium">{profile?.username}</p>
            </div>
            <div>
              <Label className="text-muted-foreground text-xs">Uloga</Label>
              <div className="mt-1">
                <Badge variant={isAdmin ? 'default' : 'secondary'}>{isAdmin ? 'Admin' : 'Korisnik'}</Badge>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fullName">Puno ime</Label>
              <Input id="fullName" value={fullName} onChange={e => setFullName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Grad</Label>
              <Select value={cityId} onValueChange={setCityId}>
                <SelectTrigger><SelectValue placeholder="Izaberite grad" /></SelectTrigger>
                <SelectContent>
                  {cities.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-3 pt-2">
              <Button onClick={handleSave} disabled={saving} className="gap-2">
                <Save className="h-4 w-4" /> Sačuvaj
              </Button>
              <Button variant="outline" onClick={handleLogout} className="gap-2">
                <LogOut className="h-4 w-4" /> Odjavi se
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
