const fields = 'weather_code,cloud_cover,precipitation';
const campusTime = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const dayMs = 86400000;

export function campusClock(now = new Date()) {
  const t = Object.fromEntries(campusTime.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${t.year}-${t.month}-${t.day}`, hour: Number(t.hour) + Number(t.minute) / 60 };
}

export function weatherCondition(code, cover) {
  if (!Number.isFinite(code)) return null;
  if (code >= 95) return 'storm';
  if (code >= 51) return 'rain';
  if (code === 45 || code === 48) return 'marine';
  if (code === 3 || cover >= 84) return 'overcast';
  if (code === 2 || cover >= 21) return 'cloudy';
  return 'clear';
}

export const weatherNames = {
  clear: 'Clear', cloudy: 'Partly cloudy', overcast: 'Overcast', marine: 'Coastal fog',
  rain: 'Rain', storm: 'Thunderstorm',
};

export function makeCampusWeather([longitude, latitude]) {
  const cache = new Map();
  async function load(key, endpoint, query) {
    const saved = cache.get(key);
    if (saved && saved.expires > Date.now()) return saved.promise;
    const parameters = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      timezone: 'America/Los_Angeles',
      ...query,
    });
    const promise = fetch(`${endpoint}?${parameters}`, { signal: AbortSignal.timeout(8500) })
      .then((response) => {
        if (!response.ok) throw new Error(`Weather source returned ${response.status}`);
        return response.json();
      })
      .catch((error) => {
        cache.delete(key);
        throw error;
      });
    cache.set(key, { promise, expires: Date.now() + 10 * 60_000 });
    return promise;
  }

  return async function weather(mode, date, hour) {
    const currentEndpoint = 'https://api.open-meteo.com/v1/forecast';
    let sample;
    let basis;
    if (mode === 'live') {
      const { current } = await load('live', currentEndpoint, { current: fields });
      sample = current;
      basis = 'Current estimate';
    } else {
      const today = campusClock().date;
      const daysAgo = Math.round((Date.parse(today) - Date.parse(date)) / dayMs);
      if (daysAgo < -15) throw new RangeError('Forecasts extend up to 15 days ahead.');
      const archive = daysAgo > 7;
      const endpoint = archive ? 'https://archive-api.open-meteo.com/v1/archive' : currentEndpoint;
      const { hourly } = await load(date, endpoint, { hourly: fields, start_date: date, end_date: date });
      const key = `${date}T${String(Math.min(23, Math.floor(hour))).padStart(2, '0')}:00`;
      const i = hourly?.time?.indexOf(key) ?? -1;
      if (i >= 0) sample = Object.fromEntries(fields.split(',').map((field) => [field, hourly[field]?.[i]]));
      basis = archive ? 'Historical estimate' : 'Hourly estimate';
    }
    const preset = weatherCondition(sample?.weather_code, sample?.cloud_cover);
    if (!preset) throw new Error('No weather estimate available for that hour.');
    return { preset, cover: sample.cloud_cover, precipitation: sample.precipitation, basis };
  };
}
