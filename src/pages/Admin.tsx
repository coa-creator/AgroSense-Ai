import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AppLayout } from '@/components/AppLayout';
import { LoadingState } from '@/components/LoadingState';
import { RiskBadge } from '@/components/RiskBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Users, Map, Eye, Pencil, Trash2, Plus } from 'lucide-react';
import { toast } from 'sonner';

export default function Admin() {
  const [users, setUsers] = useState<any[]>([]);
  const [allRecs, setAllRecs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [userParcels, setUserParcels] = useState<any[]>([]);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [riskFilter, setRiskFilter] = useState('all');

  // Parcel dialog state
  const [parcelDialogOpen, setParcelDialogOpen] = useState(false);
  const [editingParcel, setEditingParcel] = useState<any>(null);
  const [parcelForm, setParcelForm] = useState({ name: '', area_ha: '1', culture_type: '', lat: '', lon: '' });

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    const [uRes, rRes, cRes] = await Promise.all([
      supabase.from('profiles').select('*, cities(name)'),
      supabase.from('recommendations').select('*, parcels(name, user_id)').order('created_at', { ascending: false }).limit(50),
      supabase.from('cities').select('id, name').order('name'),
    ]);

    // Get user roles
    const { data: rolesData } = await supabase.from('user_roles').select('user_id, role');
    const rolesMap: Record<string, string> = {};
    (rolesData || []).forEach(r => { rolesMap[r.user_id] = r.role; });

    // Count parcels per user
    const { data: parcels } = await supabase.from('parcels').select('user_id');
    const parcelCounts: Record<string, number> = {};
    (parcels || []).forEach(p => { parcelCounts[p.user_id] = (parcelCounts[p.user_id] || 0) + 1; });

    setUsers((uRes.data || []).map(u => ({
      ...u,
      role: rolesMap[u.id] || 'user',
      parcel_count: parcelCounts[u.id] || 0,
    })));
    setAllRecs(rRes.data || []);
    setCities(cRes.data || []);
    setLoading(false);
  };

  const viewUser = async (user: any) => {
    setSelectedUser(user);
    const { data } = await supabase.from('parcels').select('*').eq('user_id', user.id);
    setUserParcels(data || []);
  };

  const openParcelCreate = () => {
    setEditingParcel(null);
    setParcelForm({ name: '', area_ha: '1', culture_type: '', lat: '', lon: '' });
    setParcelDialogOpen(true);
  };

  const openParcelEdit = (p: any) => {
    setEditingParcel(p);
    setParcelForm({ name: p.name, area_ha: String(p.area_ha), culture_type: p.culture_type || '', lat: String(p.lat), lon: String(p.lon) });
    setParcelDialogOpen(true);
  };

  const saveParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: parcelForm.name,
      area_ha: parseFloat(parcelForm.area_ha) || 1,
      culture_type: parcelForm.culture_type || null,
      lat: parseFloat(parcelForm.lat),
      lon: parseFloat(parcelForm.lon),
      user_id: selectedUser.id,
    };
    if (editingParcel) {
      await supabase.from('parcels').update(payload).eq('id', editingParcel.id);
      toast.success('Parcela ažurirana');
    } else {
      await supabase.from('parcels').insert(payload);
      toast.success('Parcela kreirana');
    }
    setParcelDialogOpen(false);
    viewUser(selectedUser);
    load();
  };

  const deleteParcel = async (id: string) => {
    if (!confirm('Obrisati parcelu?')) return;
    await supabase.from('parcels').delete().eq('id', id);
    toast.success('Obrisano');
    viewUser(selectedUser);
    load();
  };

  const filteredRecs = riskFilter === 'all' ? allRecs : allRecs.filter(r => r.risk_level === riskFilter);

  return (
    <AppLayout>
      <div className="space-y-6 animate-fade-in">
        <h1 className="font-display text-2xl font-bold">Admin Panel</h1>

        {loading ? <LoadingState /> : (
          <Tabs defaultValue="users">
            <TabsList>
              <TabsTrigger value="users" className="gap-2"><Users className="h-4 w-4" /> Korisnici</TabsTrigger>
              <TabsTrigger value="recs" className="gap-2"><Map className="h-4 w-4" /> Preporuke</TabsTrigger>
            </TabsList>

            <TabsContent value="users" className="space-y-4">
              <div className="grid lg:grid-cols-2 gap-6">
                {/* Users list */}
                <Card>
                  <CardHeader><CardTitle className="text-base font-display">Korisnici</CardTitle></CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Korisnik</TableHead>
                          <TableHead>Grad</TableHead>
                          <TableHead>Parcele</TableHead>
                          <TableHead>Uloga</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {users.map(u => (
                          <TableRow key={u.id} className={selectedUser?.id === u.id ? 'bg-accent' : ''}>
                            <TableCell className="font-medium">{u.username}</TableCell>
                            <TableCell>{u.cities?.name || '—'}</TableCell>
                            <TableCell>{u.parcel_count}</TableCell>
                            <TableCell><Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role}</Badge></TableCell>
                            <TableCell>
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => viewUser(u)}>
                                <Eye className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                {/* User detail */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base font-display">
                      {selectedUser ? `Parcele: ${selectedUser.username}` : 'Izaberite korisnika'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {!selectedUser ? (
                      <p className="text-sm text-muted-foreground text-center py-8">Kliknite na korisnika da vidite detalje</p>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <p className="text-sm text-muted-foreground">{selectedUser.full_name} · {selectedUser.cities?.name || '—'}</p>
                          <Button size="sm" variant="outline" onClick={openParcelCreate} className="gap-1">
                            <Plus className="h-3.5 w-3.5" /> Dodaj
                          </Button>
                        </div>
                        {userParcels.length === 0 ? (
                          <p className="text-sm text-muted-foreground py-4 text-center">Nema parcela</p>
                        ) : userParcels.map(p => (
                          <div key={p.id} className="flex items-center justify-between border border-border rounded-lg p-3">
                            <div>
                              <p className="text-sm font-medium">{p.name}</p>
                              <p className="text-xs text-muted-foreground">{p.culture_type || '—'} · {p.area_ha} ha</p>
                            </div>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openParcelEdit(p)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteParcel(p.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Parcel dialog */}
              <Dialog open={parcelDialogOpen} onOpenChange={setParcelDialogOpen}>
                <DialogContent>
                  <DialogHeader><DialogTitle className="font-display">{editingParcel ? 'Izmeni parcelu' : 'Nova parcela'}</DialogTitle></DialogHeader>
                  <form onSubmit={saveParcel} className="space-y-4">
                    <div className="space-y-2"><Label>Naziv</Label><Input value={parcelForm.name} onChange={e => setParcelForm(f => ({ ...f, name: e.target.value }))} required /></div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2"><Label>Površina (ha)</Label><Input type="number" step="0.01" value={parcelForm.area_ha} onChange={e => setParcelForm(f => ({ ...f, area_ha: e.target.value }))} /></div>
                      <div className="space-y-2"><Label>Kultura</Label><Input value={parcelForm.culture_type} onChange={e => setParcelForm(f => ({ ...f, culture_type: e.target.value }))} /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2"><Label>Lat</Label><Input type="number" step="any" value={parcelForm.lat} onChange={e => setParcelForm(f => ({ ...f, lat: e.target.value }))} required /></div>
                      <div className="space-y-2"><Label>Lon</Label><Input type="number" step="any" value={parcelForm.lon} onChange={e => setParcelForm(f => ({ ...f, lon: e.target.value }))} required /></div>
                    </div>
                    <Button type="submit" className="w-full">Sačuvaj</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </TabsContent>

            <TabsContent value="recs" className="space-y-4">
              <div className="flex items-center gap-3">
                <Label>Filter:</Label>
                <Select value={riskFilter} onValueChange={setRiskFilter}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Sve</SelectItem>
                    <SelectItem value="green">Dobro</SelectItem>
                    <SelectItem value="yellow">Oprez</SelectItem>
                    <SelectItem value="red">Kritično</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Card>
                <CardContent className="pt-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Status</TableHead>
                        <TableHead>Parcela</TableHead>
                        <TableHead>Preporuka</TableHead>
                        <TableHead>Izvor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRecs.map(r => (
                        <TableRow key={r.id}>
                          <TableCell><RiskBadge level={r.risk_level} /></TableCell>
                          <TableCell className="font-medium">{(r as any).parcels?.name || '—'}</TableCell>
                          <TableCell className="max-w-xs truncate">{r.summary}</TableCell>
                          <TableCell><Badge variant="secondary">{r.source}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </AppLayout>
  );
}
