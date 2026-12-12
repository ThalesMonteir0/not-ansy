import type { IconName } from "@/components/Icon";

// Tabela reduzida dos códigos WMO usados pela Open-Meteo.
const WEATHER_CODES: Record<number, { label: string; icon: IconName }> = {
  0: { label: "Céu limpo", icon: "sun" },
  1: { label: "Poucas nuvens", icon: "cloudSun" },
  2: { label: "Parcialmente nublado", icon: "cloudSun" },
  3: { label: "Nublado", icon: "cloud" },
  45: { label: "Névoa", icon: "fog" },
  48: { label: "Névoa com geada", icon: "fog" },
  51: { label: "Garoa fraca", icon: "drizzle" },
  53: { label: "Garoa", icon: "drizzle" },
  55: { label: "Garoa forte", icon: "drizzle" },
  61: { label: "Chuva fraca", icon: "rain" },
  63: { label: "Chuva", icon: "rain" },
  65: { label: "Chuva forte", icon: "rain" },
  71: { label: "Neve fraca", icon: "snow" },
  73: { label: "Neve", icon: "snow" },
  75: { label: "Neve forte", icon: "snow" },
  80: { label: "Pancadas de chuva", icon: "drizzle" },
  81: { label: "Pancadas de chuva", icon: "rain" },
  82: { label: "Pancadas de chuva fortes", icon: "rain" },
  95: { label: "Trovoada", icon: "storm" },
  96: { label: "Trovoada com granizo", icon: "storm" },
  99: { label: "Trovoada com granizo forte", icon: "storm" },
};

export function weatherCodeInfo(code: number) {
  return WEATHER_CODES[code] ?? { label: "Sem dados", icon: "thermometer" };
}
