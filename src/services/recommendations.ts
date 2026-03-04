// Recommendation engine: rules-based fallback (AI would go through edge function)

interface WeatherSummary {
  totalPrecip7d: number;
  avgTempMin: number;
  avgTempMax: number;
}

interface RecommendationResult {
  source: 'rules' | 'ai';
  summary: string;
  details: string;
  risk_level: 'green' | 'yellow' | 'red';
}

export function generateRulesRecommendation(
  cultureType: string,
  areaHa: number,
  weather: WeatherSummary
): RecommendationResult {
  const { totalPrecip7d, avgTempMin, avgTempMax } = weather;

  let risk_level: 'green' | 'yellow' | 'red';
  let summary: string;
  let details: string;

  if (totalPrecip7d < 5) {
    risk_level = 'red';
    summary = 'Navodnjavanje preporučeno danas ili sutra ujutru';
    details = `Za kulturu "${cultureType}" na ${areaHa} ha: Ukupne padavine za poslednjih 7 dana su samo ${totalPrecip7d.toFixed(1)} mm, što je ispod kritičnog praga. ` +
      `Preporučuje se intenzivno navodnjavanje. ` +
      `Temperature su bile ${avgTempMin.toFixed(1)}–${avgTempMax.toFixed(1)}°C. ` +
      (avgTempMax > 30 ? 'Visoke temperature dodatno povećavaju potrebu za vodom. ' : '') +
      `Đubrenje: Primenite đubrivo uz navodnjavanje za bolju apsorpciju.`;
  } else if (totalPrecip7d <= 15) {
    risk_level = 'yellow';
    summary = 'Pratite stanje, moguće kratko zalivanje';
    details = `Za kulturu "${cultureType}" na ${areaHa} ha: Padavine za 7 dana iznose ${totalPrecip7d.toFixed(1)} mm — umerene. ` +
      `Preporučuje se praćenje vlažnosti zemljišta i kratko zalivanje ako je potrebno. ` +
      `Temperature: ${avgTempMin.toFixed(1)}–${avgTempMax.toFixed(1)}°C. ` +
      `Đubrenje: Standardna doza, obratite pažnju na prognozu — ako se očekuje jaka kiša, odložite primenu.`;
  } else {
    risk_level = 'green';
    summary = 'Odložite navodnjavanje, dovoljno padavina';
    details = `Za kulturu "${cultureType}" na ${areaHa} ha: Padavine za 7 dana su ${totalPrecip7d.toFixed(1)} mm — dovoljno. ` +
      `Nema potrebe za dodatnim navodnjavanjem u naredna 2–3 dana. ` +
      `Temperature: ${avgTempMin.toFixed(1)}–${avgTempMax.toFixed(1)}°C. ` +
      `Đubrenje: Ako je bila jaka kiša, razmotrite manju dozu ili odlaganje zbog mogućeg spiranja hraniva.`;
  }

  return { source: 'rules', summary, details, risk_level };
}

export function computeWeatherSummary(
  weatherData: { precip_mm: number; temp_min: number | null; temp_max: number | null }[]
): WeatherSummary {
  const last7 = weatherData.slice(-7);
  const totalPrecip7d = last7.reduce((sum, d) => sum + Number(d.precip_mm), 0);
  const avgTempMin = last7.reduce((sum, d) => sum + Number(d.temp_min ?? 0), 0) / (last7.length || 1);
  const avgTempMax = last7.reduce((sum, d) => sum + Number(d.temp_max ?? 0), 0) / (last7.length || 1);
  return { totalPrecip7d, avgTempMin, avgTempMax };
}
