// Tabela reduzida dos códigos WMO usados pela Open-Meteo.
const WEATHER_CODES: Record<number, { label: string; emoji: string }> = {
  0: { label: "Céu limpo", emoji: "☀️" },
  1: { label: "Poucas nuvens", emoji: "🌤️" },
  2: { label: "Parcialmente nublado", emoji: "⛅" },
  3: { label: "Nublado", emoji: "☁️" },
  45: { label: "Névoa", emoji: "🌫️" },
  48: { label: "Névoa com geada", emoji: "🌫️" },
  51: { label: "Garoa fraca", emoji: "🌦️" },
  53: { label: "Garoa", emoji: "🌦️" },
  55: { label: "Garoa forte", emoji: "🌦️" },
  61: { label: "Chuva fraca", emoji: "🌧️" },
  63: { label: "Chuva", emoji: "🌧️" },
  65: { label: "Chuva forte", emoji: "🌧️" },
  71: { label: "Neve fraca", emoji: "🌨️" },
  73: { label: "Neve", emoji: "🌨️" },
  75: { label: "Neve forte", emoji: "🌨️" },
  80: { label: "Pancadas de chuva", emoji: "🌦️" },
  81: { label: "Pancadas de chuva", emoji: "🌧️" },
  82: { label: "Pancadas de chuva fortes", emoji: "🌧️" },
  95: { label: "Trovoada", emoji: "⛈️" },
  96: { label: "Trovoada com granizo", emoji: "⛈️" },
  99: { label: "Trovoada com granizo forte", emoji: "⛈️" },
};

export function weatherCodeInfo(code: number) {
  return WEATHER_CODES[code] ?? { label: "Sem dados", emoji: "🌡️" };
}
