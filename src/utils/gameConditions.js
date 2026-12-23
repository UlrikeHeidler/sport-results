const cleanText = value => {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 100) : null;
};

const finiteNumber = value => (
  typeof value === 'number' && Number.isFinite(value) ? value : null
);

const ACCUWEATHER_CONDITIONS = {
  1: 'Sunny',
  2: 'Mostly sunny',
  3: 'Partly sunny',
  4: 'Intermittent clouds',
  5: 'Hazy sunshine',
  6: 'Mostly cloudy',
  7: 'Cloudy',
  8: 'Overcast',
  11: 'Fog',
  12: 'Showers',
  13: 'Mostly cloudy with showers',
  14: 'Partly sunny with showers',
  15: 'Thunderstorms',
  16: 'Mostly cloudy with thunderstorms',
  17: 'Partly sunny with thunderstorms',
  18: 'Rain',
  19: 'Flurries',
  20: 'Mostly cloudy with flurries',
  21: 'Partly sunny with flurries',
  22: 'Snow',
  23: 'Mostly cloudy with snow',
  24: 'Ice',
  25: 'Sleet',
  26: 'Freezing rain',
  29: 'Rain and snow',
  30: 'Hot',
  31: 'Cold',
  32: 'Windy',
  33: 'Clear',
  34: 'Mostly clear',
  35: 'Partly cloudy',
  36: 'Intermittent clouds',
  37: 'Hazy moonlight',
  38: 'Mostly cloudy',
  39: 'Partly cloudy with showers',
  40: 'Mostly cloudy with showers',
  41: 'Partly cloudy with thunderstorms',
  42: 'Mostly cloudy with thunderstorms',
  43: 'Mostly cloudy with flurries',
  44: 'Mostly cloudy with snow',
};

const getConditionText = value => {
  const text = cleanText(value);
  if (!text) return null;
  if (!/^\d+$/.test(text)) return text;
  return ACCUWEATHER_CONDITIONS[Number(text)] ?? null;
};

const getWeatherIcon = (weather) => {
  const condition = getConditionText(weather?.conditionId)?.toLowerCase() ?? '';
  const temperature = finiteNumber(weather?.temperature);
  const gust = finiteNumber(weather?.gust);
  const precipitation = finiteNumber(weather?.precipitation);

  if (/thunder|lightning/.test(condition)) return '⛈️';
  if (/snow|sleet|ice|freez/.test(condition)) return '🌨️';
  if (/rain|shower|drizzle/.test(condition)) return '🌧️';
  if (gust !== null && gust >= 25) return '💨';
  if (temperature !== null && temperature <= 32) return '🥶';
  if (precipitation !== null && precipitation >= 60) return '🌧️';
  if (/wind|breez|gust/.test(condition)) return '💨';
  if (temperature !== null && temperature <= 40) return '🥶';
  if (temperature !== null && temperature >= 90) return '☀️';
  if (/sun|clear|fair/.test(condition)) return '☀️';
  if (/cloud|overcast/.test(condition)) return '☁️';
  return null;
};

/**
 * Create compact, display-ready location and outdoor weather for the detail header.
 * Weather icons are shown only when ESPN explicitly marks the venue as outdoors.
 */
export function getGameHeaderConditions(game, gameInfo) {
  const venue = gameInfo?.venue;
  const city = cleanText(venue?.address?.city);
  const region = cleanText(venue?.address?.state);
  const venueName = cleanText(venue?.fullName) || cleanText(game?.venue);
  const cityRegion = [city, region].filter(Boolean).join(', ');
  const location = game?.indoor === true
    ? [venueName, cityRegion].filter(Boolean).join(', ') || null
    : cityRegion || venueName;
  const weather = game?.indoor === false ? gameInfo?.weather : null;
  const icon = weather ? getWeatherIcon(weather) : null;
  const condition = getConditionText(weather?.conditionId);
  const temperature = finiteNumber(weather?.temperature);
  const gust = finiteNumber(weather?.gust);
  const precipitation = finiteNumber(weather?.precipitation);
  const weatherText = [
    condition,
    temperature === null ? null : `${temperature}°F`,
    gust !== null && gust >= 20 ? `gusts ${gust} mph` : null,
    precipitation !== null && precipitation >= 60 ? `${precipitation}% precipitation` : null,
  ].filter(Boolean).join(', ');

  if (!location && !weatherText) return null;
  return {
    location,
    icon,
    weatherText,
    venueName,
  };
}
