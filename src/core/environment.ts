import { TAGS, type GenerationContext, type Tag, type WeatherCacheEntry } from "../types";
import { WEATHER_CACHE_KEY } from "./constants";

const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

export function hourBucket(hour: number): GenerationContext["hourBucket"] {
  return (Math.floor(hour / 4) * 4) as GenerationContext["hourBucket"];
}

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function encodeGeohash(latitude: number, longitude: number, precision = 3): string {
  let latRange: [number, number] = [-90, 90];
  let lonRange: [number, number] = [-180, 180];
  let even = true;
  let bit = 0;
  let charValue = 0;
  let output = "";
  while (output.length < precision) {
    const range = even ? lonRange : latRange;
    const value = even ? longitude : latitude;
    const midpoint = (range[0] + range[1]) / 2;
    if (value >= midpoint) {
      charValue = (charValue << 1) | 1;
      range[0] = midpoint;
    } else {
      charValue <<= 1;
      range[1] = midpoint;
    }
    even = !even;
    bit += 1;
    if (bit === 5) {
      output += BASE32[charValue];
      bit = 0;
      charValue = 0;
    }
  }
  return output;
}

export function geohashCenter(hash: string): { latitude: number; longitude: number } {
  let latRange: [number, number] = [-90, 90];
  let lonRange: [number, number] = [-180, 180];
  let even = true;
  for (const char of hash) {
    const charIndex = BASE32.indexOf(char);
    if (charIndex < 0) throw new Error("Invalid geohash");
    for (let mask = 16; mask > 0; mask >>= 1) {
      const range = even ? lonRange : latRange;
      const midpoint = (range[0] + range[1]) / 2;
      if (charIndex & mask) range[0] = midpoint;
      else range[1] = midpoint;
      even = !even;
    }
  }
  return { latitude: (latRange[0] + latRange[1]) / 2, longitude: (lonRange[0] + lonRange[1]) / 2 };
}

export function environmentTags(context: GenerationContext): Tag[] {
  const tags: Tag[] = [];
  if (context.weatherCode !== "fallback") {
    const code = context.weatherCode;
    if (code === 0) tags.push("熱");
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) tags.push("錆");
    if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) tags.push("磁力");
  }
  if (context.wind === "strong") tags.push("風");
  if (context.hourBucket === 20 || context.hourBucket === 0) tags.push("電気");
  return [...new Set(tags)].filter((tag): tag is Tag => TAGS.includes(tag));
}

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 });
  });
}

function loadWeatherCache(): WeatherCacheEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? (parsed as WeatherCacheEntry[]) : [];
  } catch {
    return [];
  }
}

function saveWeatherCache(entries: WeatherCacheEntry[]): void {
  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(entries.slice(-24)));
  } catch {
    // The game can still continue with a non-cached environment.
  }
}

function fallbackContext(now: Date): GenerationContext {
  return {
    version: 1,
    localDate: formatLocalDate(now),
    hourBucket: hourBucket(now.getHours()),
    weatherCode: "fallback",
    wind: "normal",
    source: "fallback",
  };
}

export async function resolveEnvironment(now = new Date()): Promise<GenerationContext> {
  let position: GeolocationPosition;
  try {
    position = await getPosition();
  } catch {
    return fallbackContext(now);
  }

  const geohash = encodeGeohash(position.coords.latitude, position.coords.longitude, 3);
  const center = geohashCenter(geohash);
  const browserDate = formatLocalDate(now);
  const browserBucket = hourBucket(now.getHours());
  const browserKey = `${browserDate}|${browserBucket}|${geohash}`;
  const cache = loadWeatherCache();

  try {
    const endpoint = new URL("https://api.open-meteo.com/v1/forecast");
    endpoint.searchParams.set("latitude", String(center.latitude));
    endpoint.searchParams.set("longitude", String(center.longitude));
    endpoint.searchParams.set("hourly", "weather_code,wind_speed_10m");
    endpoint.searchParams.set("forecast_days", "1");
    endpoint.searchParams.set("timezone", "auto");
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error("Weather unavailable");
    const data = await response.json() as {
      utc_offset_seconds?: number;
      hourly?: { time?: string[]; weather_code?: number[]; wind_speed_10m?: number[] };
    };
    const offset = data.utc_offset_seconds ?? -now.getTimezoneOffset() * 60;
    const localNow = new Date(now.getTime() + offset * 1000);
    const localDate = `${localNow.getUTCFullYear()}-${String(localNow.getUTCMonth() + 1).padStart(2, "0")}-${String(localNow.getUTCDate()).padStart(2, "0")}`;
    const bucket = hourBucket(localNow.getUTCHours());
    const target = `${localDate}T${String(bucket).padStart(2, "0")}:00`;
    const index = data.hourly?.time?.indexOf(target) ?? -1;
    const code = index >= 0 ? data.hourly?.weather_code?.[index] : undefined;
    const windSpeed = index >= 0 ? data.hourly?.wind_speed_10m?.[index] : undefined;
    if (typeof code !== "number" || typeof windSpeed !== "number") throw new Error("Incomplete weather data");
    const entry: WeatherCacheEntry = {
      key: `${localDate}|${bucket}|${geohash}`,
      localDate,
      hourBucket: bucket,
      weatherCode: code,
      wind: windSpeed >= 30 ? "strong" : "normal",
      geohash,
      savedAt: Date.now(),
    };
    saveWeatherCache([...cache.filter((item) => item.key !== entry.key), entry]);
    return { version: 1, localDate, hourBucket: bucket, weatherCode: code, wind: entry.wind, geohash, source: "live" };
  } catch {
    const cached = cache.find((entry) => entry.key === browserKey);
    if (cached) {
      return { version: 1, localDate: cached.localDate, hourBucket: cached.hourBucket, weatherCode: cached.weatherCode, wind: cached.wind, geohash, source: "cached" };
    }
    return { ...fallbackContext(now), geohash };
  }
}

export function environmentLabel(context: GenerationContext): string {
  const tags = environmentTags(context);
  const condition = tags.length ? tags.join("・") : "中立";
  const source = context.source === "live" ? "現在地の天候" : context.source === "cached" ? "天候キャッシュ" : "簡易生成";
  return `${condition} / ${context.hourBucket}:00– / ${source}`;
}
