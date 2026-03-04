import { Badge } from '@/components/ui/badge';

export function RiskBadge({ level }: { level: string }) {
  const config = {
    green: { label: 'Dobro', className: 'risk-badge-green' },
    yellow: { label: 'Oprez', className: 'risk-badge-yellow' },
    red: { label: 'Kritično', className: 'risk-badge-red' },
  };
  const c = config[level as keyof typeof config] ?? config.green;
  return <Badge variant="outline" className={c.className}>{c.label}</Badge>;
}
