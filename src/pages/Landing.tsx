import { Link } from 'react-router-dom';
import { Sprout, Droplets, BarChart3, Brain, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

const features = [
  { icon: Droplets, title: 'Praćenje padavina', desc: 'Automatski meteo podaci za vaše parcele' },
  { icon: Brain, title: 'AI preporuke', desc: 'Pametne preporuke za navodnjavanje i đubrenje' },
  { icon: BarChart3, title: 'Izveštaji', desc: 'Vizuelni prikaz trendova i analitike' },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 max-w-6xl mx-auto">
        <div className="flex items-center gap-2">
          <Sprout className="h-7 w-7 text-primary" />
          <span className="font-display font-bold text-lg">AgroSense AI</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/login">
            <Button variant="ghost" size="sm">Prijava</Button>
          </Link>
          <Link to="/register">
            <Button size="sm">Registracija</Button>
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="px-6 py-20 max-w-4xl mx-auto text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-1.5 text-sm text-accent-foreground mb-6">
          <Sprout className="h-4 w-4" />
          Pametna poljoprivreda
        </div>
        <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight mb-6">
          Vaše polje,{' '}
          <span className="text-primary">naša inteligencija</span>
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10">
          AgroSense AI prati meteo uslove na vašim parcelama i daje preporuke za navodnjavanje i đubrenje — automatski, svaki dan.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link to="/register">
            <Button size="lg" className="gap-2">
              Počnite besplatno <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link to="/login">
            <Button variant="outline" size="lg">
              Prijavite se
            </Button>
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="px-6 py-16 max-w-5xl mx-auto">
        <div className="grid md:grid-cols-3 gap-6">
          {features.map((f) => (
            <div key={f.title} className="bg-card rounded-xl p-6 shadow-card border border-border animate-fade-in">
              <div className="h-10 w-10 rounded-lg bg-accent flex items-center justify-center mb-4">
                <f.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="font-display font-semibold text-lg mb-2">{f.title}</h3>
              <p className="text-sm text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="px-6 py-8 text-center text-sm text-muted-foreground border-t border-border">
        © 2026 AgroSense AI — Pametna poljoprivreda za održivu budućnost
      </footer>
    </div>
  );
}
