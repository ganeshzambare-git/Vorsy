"use client";

import { MapPin, RotateCcw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { discoverySearchSchema } from "@/lib/validation/auth";

export interface DiscoverySearchProps {
  initialQuery?: string;
  initialCity?: string;
  initialPin?: string;
  targetPath?: string;
  isLoading?: boolean;
  onSearchSubmit?: (values: { q: string; city: string; pin: string }) => void;
  className?: string;
}

export function DiscoverySearch({
  initialQuery = "",
  initialCity = "",
  initialPin = "",
  targetPath = "/projects",
  isLoading = false,
  onSearchSubmit,
  className,
}: DiscoverySearchProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState(initialQuery);
  const [city, setCity] = React.useState(initialCity);
  const [pin, setPin] = React.useState(initialPin);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = discoverySearchSchema.safeParse({ q: query, city, pin });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your search filters.");
      return;
    }
    setError(null);

    if (onSearchSubmit) {
      onSearchSubmit(parsed.data);
      return;
    }

    const params = new URLSearchParams();
    if (parsed.data.q) params.set("q", parsed.data.q);
    if (parsed.data.city) params.set("city", parsed.data.city);
    if (parsed.data.pin) params.set("pin", parsed.data.pin);
    const qs = params.toString();
    const safeBase = targetPath.startsWith("/") && !targetPath.startsWith("//") ? targetPath : "/projects";
    router.push(qs ? `${safeBase}?${qs}` : safeBase);
  };

  const handleClear = () => {
    setQuery("");
    setCity("");
    setPin("");
    setError(null);
    if (onSearchSubmit) {
      onSearchSubmit({ q: "", city: "", pin: "" });
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Service and project discovery search"
      className={cn(
        "rounded-lg border border-border glass-panel-3d p-4 shadow-sm",
        className,
      )}
    >
      <div className="grid gap-3 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Keyword (e.g., Electrical, Plumbing, React)"
            aria-label="Search keyword"
            className="pl-9"
          />
        </div>

        <div className="relative md:col-span-3">
          <MapPin
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City (e.g., Bengaluru)"
            aria-label="City"
            className="pl-9"
          />
        </div>

        <div className="md:col-span-2">
          <Input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            placeholder="PIN (e.g., 560001)"
            aria-label="Indian PIN code"
            hasError={Boolean(error)}
            className="font-mono"
          />
        </div>

        <div className="flex gap-2 md:col-span-2">
          <Button type="submit" variant="accent" isLoading={isLoading} className="flex-1">
            Search
          </Button>
          {(query || city || pin) ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleClear}
              aria-label="Clear search filters"
              title="Clear filters"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
