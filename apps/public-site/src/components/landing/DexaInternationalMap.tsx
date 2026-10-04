"use client";

import { Divider } from "antd";
import { useMemo, useState } from "react";
import { Check } from "react-feather";
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker
} from "react-simple-maps";

type MarketKey = "indonesia" | "nigeria" | "philippines" | "myanmar" | "cambodia" | "singapore";

type Market = {
  key: MarketKey;
  name: string;
  label: string;
  coordinates: [number, number];
  tone: "headquarters" | "export";
};

const markets: Market[] = [
  {
    key: "indonesia",
    name: "Indonesia",
    label: "Corporate headquarters",
    coordinates: [113.9, -2.4],
    tone: "headquarters"
  },
  {
    key: "nigeria",
    name: "Nigeria",
    label: "Focus of this website",
    coordinates: [8.7, 9.1],
    tone: "export"
  },
  {
    key: "philippines",
    name: "Philippines",
    label: "Export market",
    coordinates: [122, 12.9],
    tone: "export"
  },
  {
    key: "myanmar",
    name: "Myanmar",
    label: "Export market",
    coordinates: [96, 21.9],
    tone: "export"
  },
  {
    key: "cambodia",
    name: "Cambodia",
    label: "Export market",
    coordinates: [104.9, 12.6],
    tone: "export"
  },
  {
    key: "singapore",
    name: "Singapore",
    label: "Export market",
    coordinates: [103.8, 1.35],
    tone: "export"
  }
];


const lineCoordinates: Record<MarketKey, [number, number][]> = {
  indonesia: [[113.9, -2.4], [113.9, -2.4]],
  nigeria: [[113.9, -2.4], [74, 5], [8.7, 9.1]],
  philippines: [[113.9, -2.4], [122, 12.9]],
  myanmar: [[113.9, -2.4], [103, 14], [96, 21.9]],
  cambodia: [[113.9, -2.4], [104.9, 12.6]],
  singapore: [[113.9, -2.4], [103.8, 1.35]]
};

const selectedClass = "border-[#27d8c3] bg-[#123f61] text-white";
const buttonClass = "grid rounded-xl border border-white/10 bg-[#102f4a] px-4 py-3 text-left text-body-md transition hover:border-[#27d8c3] hover:bg-[#123f61]";

export function DexaInternationalMap() {
  const [selectedKey, setSelectedKey] = useState<MarketKey>("indonesia");
  const selectedMarket = markets.find((market) => market.key === selectedKey) ?? markets[0];
  const selectedLine = useMemo(() => lineCoordinates[selectedKey], [selectedKey]);
  const selectedCountryName = selectedMarket.name;

  return (
    <div className="rounded-[16px] border border-white/10 bg-[#071729] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.18)]">
      <div className="relative overflow-hidden rounded-[12px] bg-[#081f33] text-white/70">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_50%,rgba(26,192,184,0.16),transparent_24%),linear-gradient(135deg,rgba(255,255,255,0.04),transparent)]" />
        <div className="absolute z-[2] top-4 left-4 bg-[rgba(7,24,39,0.85)] px-4 flex flex-wrap w-fit border !border-white/20 rounded-full gap-3 text-[10px] font-inter tracking-[1.1px] items-center uppercase">
          <span className="rounded-full bg-white/8 py-2 flex flex-row items-center gap-1" key={'hq'}>
            <span className="mr-1 !w-2 !h-2 !aspect-square rounded-full !bg-[#C6A15B]"></span>
            Headquarters
          </span>
          <Divider type="vertical" className="!border-white/20" />
          <span className="rounded-full bg-white/8 py-2 flex flex-row items-center gap-1" key={'em'}>
            <span className="mr-1 w-2 h-2 !aspect-square rounded-full bg-[#4FD1B5]"></span>
            Export Market
          </span>
          <Divider type="vertical" className="!border-white/20" />
          <span className="rounded-full bg-white/8 flex flex-row items-center" key={'selected'}>
            <Check className="h-4" />
            Selected
          </span>
        </div>

        <div className="relative z-[1] aspect-video w-full p-0">
          <ComposableMap
            projection="geoMercator"
            projectionConfig={{ center: [70, 5], scale: 250 }}
            className="w-full aspect-video p-0"
          >
            <Geographies geography={"https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"}>
              {({ geographies }) =>
                geographies.map((geo) => {
                  const countryName = String(geo.properties?.name ?? "");
                  const isSelectedCountry = countryName === selectedCountryName;

                  return (
                    <Geography
                      geography={geo}
                      key={geo.rsmKey}
                      fill={isSelectedCountry ? "#2c6d69" : "#173a55"}
                      stroke={isSelectedCountry ? "#2c6d69" : "#244b67"}
                      strokeWidth={isSelectedCountry ? 1.2 : 0.8}
                      className="outline-none transition-colors hover:fill-[#1d4968]"
                    />
                  );
                })
              }
            </Geographies>

            <path
              d={selectedLine
                .map((point, index) => `${index === 0 ? "M" : "L"} ${point[0]} ${point[1]}`)
                .join(" ")}
              fill="none"
              stroke="none"
            />

            {markets.map((market) => {
              const isSelected = market.key === selectedKey;
              const isHeadquarters = market.tone === "headquarters";

              return (
                <Marker coordinates={market.coordinates} key={market.key}>
                  <circle
                    r={isSelected ? 3 : 3}
                    fill={isHeadquarters ? "#f6c65f" : "#27d8c3"}
                    stroke="#ffffff"
                    strokeWidth={1}
                  />
                  <circle
                    r={isSelected ? 8 : 0}
                    fill="#27d8c3"
                    fillOpacity={0.2}
                    stroke={isHeadquarters ? "#27d8c3" : "#27d8c3"}
                    strokeOpacity={0.4}
                    strokeWidth={0}
                    className={isSelected ? "animate-ping" : ""}
                  />
                  <text
                    y={isSelected ? -16 : -10}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={11}
                    fontWeight={800}
                  >
                    {market.name}
                  </text>
                </Marker>
              );
            })}
          </ComposableMap>

          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {/* {selectedKey !== "indonesia" ? (
              <path
                d="M 64 60 C 58 46, 45 42, 28 48"
                fill="none"
                stroke="#f6c65f"
                strokeDasharray="4 4"
                strokeLinecap="round"
                strokeWidth="0.8"
              />
            ) : null} */}
          </svg>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 max-[720px]:grid-cols-1">
        {markets.map((market) => (
          <button
            className={`${buttonClass} ${selectedKey === market.key ? selectedClass : ""}`}
            key={market.key}
            onClick={() => setSelectedKey(market.key)}
            type="button"
          >
            <span className="flex items-center gap-1">
              {selectedKey === market.key ? <Check className="!text-[#4FD1B599]" /> : null}
              {market.name}
            </span>
            <span className="mt-1 text-caption text-[#9FB3C0]">{market.label}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-[11px] font-semibold leading-normal text-white/38">
        Availability and regulatory status differ by country. Details reflect
        approved public records.
      </p>
    </div>
  );
}
