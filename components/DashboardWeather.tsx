"use client";

import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { weatherCodeInfo } from "@/lib/weatherCodes";

type WeatherData = {
  temperature: number;
  feelsLike: number | null;
  weatherCode: number;
  place: string;
};

type Status = "idle" | "loading" | "denied" | "error" | "ok";

export default function DashboardWeather() {
  const [status, setStatus] = useState<Status>("idle");
  const [data, setData] = useState<WeatherData | null>(null);

  const load = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("error");
      return;
    }
    setStatus("loading");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const [weatherRes, placeRes] = await Promise.all([
            fetch(
              `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,apparent_temperature,weather_code&timezone=auto`,
            ),
            fetch(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=pt`,
            ).catch(() => null),
          ]);
          if (!weatherRes.ok) throw new Error("falha no clima");
          const weather = await weatherRes.json();
          let place = "Sua localização";
          if (placeRes?.ok) {
            const geo = await placeRes.json();
            place = geo.city || geo.locality || geo.principalSubdivision || place;
          }
          setData({
            temperature: Math.round(weather.current.temperature_2m),
            feelsLike:
              weather.current.apparent_temperature != null
                ? Math.round(weather.current.apparent_temperature)
                : null,
            weatherCode: weather.current.weather_code,
            place,
          });
          setStatus("ok");
        } catch {
          setStatus("error");
        }
      },
      (err) => {
        setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "error");
      },
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
      <h2 className="text-sm font-medium text-muted">Clima agora</h2>
      {status === "loading" || status === "idle" ? (
        <p className="text-sm text-muted">Localizando…</p>
      ) : status === "denied" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">Permita a localização do navegador para ver o clima.</p>
          <button onClick={load} className="btn-ghost self-start text-sm">
            Tentar de novo
          </button>
        </div>
      ) : status === "error" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">Não foi possível obter o clima agora.</p>
          <button onClick={load} className="btn-ghost self-start text-sm">
            Tentar de novo
          </button>
        </div>
      ) : data ? (
        <div className="flex items-center gap-3">
          <Icon name={weatherCodeInfo(data.weatherCode).icon} size={32} className="text-accent" />
          <div>
            <p className="num text-2xl font-medium">{data.temperature}°C</p>
            <p className="text-sm text-muted">
              {weatherCodeInfo(data.weatherCode).label} · {data.place}
              {data.feelsLike != null && ` · sensação ${data.feelsLike}°C`}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
