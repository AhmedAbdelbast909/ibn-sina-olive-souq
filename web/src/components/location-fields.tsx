"use client"

import { useMemo, useState } from "react"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import type { GovernorateOption } from "@/lib/api"
import { COUNTRIES, citiesForDestination, matchListedName } from "@/lib/locations"

export function LocationFields({
  country,
  governorate,
  city,
  governorates,
  countryError,
  governorateError,
  cityError,
  onCountryChange,
  onGovernorateChange,
  onCityChange,
}: {
  country: string
  governorate: string
  city: string
  governorates: GovernorateOption[]
  countryError?: string
  governorateError?: string
  cityError?: string
  onCountryChange: (country: string) => void
  onGovernorateChange: (governorate: string) => void
  onCityChange: (city: string) => void
}): React.ReactElement {
  const destinations = useMemo(
    () => governorates.filter((item) => (item.country || "EG") === country),
    [country, governorates],
  )
  const destinationNames = destinations.map((item) => item.name)
  const cityOptions = citiesForDestination(
    country,
    governorate,
    destinationNames,
  )
  const [customDestination, setCustomDestination] = useState(false)
  const [customCity, setCustomCity] = useState(false)
  const [typedDestination, setTypedDestination] = useState("")
  const destinationLabel = country === "EG" ? "المحافظة" : "المدينة"

  return (
    <div className="space-y-4">
      <Select
        id="country"
        label="الدولة"
        error={countryError}
        data-invalid={countryError ? "true" : undefined}
        value={country}
        onChange={(e) => {
          setCustomDestination(false)
          setCustomCity(false)
          setTypedDestination("")
          onCountryChange(e.target.value)
        }}
      >
        <option value="">اختر الدولة</option>
        {COUNTRIES.map((item) => (
          <option key={item.code} value={item.code}>
            {item.name}
          </option>
        ))}
      </Select>

      {country && (
        <>
          <Select
            id="governorate"
            label={destinationLabel}
            error={governorateError}
            data-invalid={governorateError ? "true" : undefined}
            value={customDestination ? "__custom__" : governorate}
            onChange={(e) => {
              const value = e.target.value
              if (value === "__custom__") {
                setCustomDestination(true)
                setTypedDestination("")
                onGovernorateChange("")
                onCityChange("")
                return
              }
              setCustomDestination(false)
              onGovernorateChange(value)
              onCityChange(country === "EG" ? "" : value)
              setCustomCity(false)
            }}
          >
            <option value="">{country === "EG" ? "اختر المحافظة" : "اختر المدينة"}</option>
            {destinations.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
            <option value="__custom__">هكتبها بنفسي</option>
          </Select>

          {customDestination && (
            <Input
              id="typed_destination"
              label={country === "EG" ? "اكتب اسم المحافظة" : "اكتب اسم المدينة"}
              value={typedDestination}
              onChange={(e) => {
                const value = e.target.value
                setTypedDestination(value)
                const matched = matchListedName(value, destinationNames)
                onGovernorateChange(matched ?? "")
                onCityChange(country !== "EG" && matched ? matched : "")
              }}
              error={
                typedDestination.trim() && !governorate
                  ? "الاسم ده مش ضمن الأماكن المتاحة للتوصيل"
                  : undefined
              }
            />
          )}
        </>
      )}

      {governorate && country === "EG" && (
        <>
          <Select
            id="city_select"
            label="المنطقة / المدينة"
            error={customCity ? undefined : cityError}
            data-invalid={!customCity && cityError ? "true" : undefined}
            value={customCity ? "__custom__" : cityOptions.includes(city) ? city : city ? "__custom__" : ""}
            onChange={(e) => {
              const value = e.target.value
              if (value === "__custom__") {
                setCustomCity(true)
                onCityChange("")
                return
              }
              setCustomCity(false)
              onCityChange(value)
            }}
          >
            <option value="">اختر المنطقة أو المدينة</option>
            {cityOptions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
            <option value="__custom__">هكتبها بنفسي</option>
          </Select>
          {(customCity || (city && !cityOptions.includes(city))) && (
            <Input
              id="city"
              label="اكتب المنطقة أو المدينة"
              error={cityError}
              data-invalid={cityError ? "true" : undefined}
              value={city}
              onChange={(e) => onCityChange(e.target.value)}
            />
          )}
        </>
      )}

      {governorate && country !== "EG" && (
        <Input
          id="city"
          label="الحي / المنطقة"
          error={cityError}
          data-invalid={cityError ? "true" : undefined}
          value={city === governorate ? "" : city}
          placeholder="اكتب الحي أو اتركه فاضي"
          onChange={(e) => onCityChange(e.target.value.trim() ? e.target.value : governorate)}
        />
      )}
    </div>
  )
}
