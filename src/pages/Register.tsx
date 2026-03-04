import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signUp } from '@/services/auth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Sprout, Loader2 } from 'lucide-react';

export default function Register() {
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [cityId, setCityId] = useState('');
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.from('cities').select('id, name').order('name').then(({ data }) => {
      if (data) setCities(data);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (username.length < 3) { setError('Korisničko ime mora imati bar 3 karaktera'); return; }
    if (password.length < 6) { setError('Lozinka mora imati bar 6 karaktera'); return; }
    setLoading(true);
    try {
      await signUp(username, password, fullName);
      // Update city after signup
      if (cityId) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('profiles').update({ city_id: cityId }).eq('id', user.id);
        }
      }
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Greška pri registraciji');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Sprout className="h-8 w-8 text-primary" />
            <span className="font-display font-bold text-xl">AgroSense AI</span>
          </div>
          <h1 className="font-display text-2xl font-bold">Registracija</h1>
          <p className="text-sm text-muted-foreground mt-1">Kreirajte novi nalog</p>
        </div>

        {error && <ErrorBanner message={error} />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">Korisničko ime</Label>
            <Input id="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="npr. marko" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fullName">Puno ime</Label>
            <Input id="fullName" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Marko Marković" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="city">Grad</Label>
            <Select value={cityId} onValueChange={setCityId}>
              <SelectTrigger><SelectValue placeholder="Izaberite grad" /></SelectTrigger>
              <SelectContent>
                {cities.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Lozinka</Label>
            <Input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Registrujte se
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          Već imate nalog?{' '}
          <Link to="/login" className="text-primary font-medium hover:underline">Prijavite se</Link>
        </p>
      </div>
    </div>
  );
}
