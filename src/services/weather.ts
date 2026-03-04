// Open-Meteo weather service - no API key needed

interface DailyWeatherData {
  date: string;
  precip_mm: number;
  temp_min: number;
  temp_max: number;
}

export async function fetchDailyWeather(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
): Promise<DailyWeatherData[]> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=precipitation_sum,temperature_2m_max,temperature_2m_min&start_date=${startDate}&end_date=${endDate}&timezone=Europe%2FBelgrade`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch weather data');

  const data = await res.json();
  const dates: string[] = data.daily.time;
  const precip: number[] = data.daily.precipitation_sum;
  const tempMax: number[] = data.daily.temperature_2m_max;
  const tempMin: number[] = data.daily.temperature_2m_min;

  return dates.map((date, i) => ({
    date,
    precip_mm: precip[i] ?? 0,
    temp_min: tempMin[i] ?? 0,
    temp_max: tempMax[i] ?? 0,
  }));
}
