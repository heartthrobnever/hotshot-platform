"use client";

import { useCallback, useEffect, useState } from "react";
import { GoogleMap, Marker, Polyline, useJsApiLoader } from "@react-google-maps/api";

export interface MapPoint {
  lat: number;
  lng: number;
  label: string;
  sublabel?: string;
}

interface RouteMapProps {
  origin: MapPoint | null;
  destination: MapPoint | null;
  /** Google Encoded Polyline string from the Routes API */
  routePolyline?: string | null;
  className?: string;
  height?: number;
}

const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

export default function RouteMap({
  origin,
  destination,
  routePolyline,
  className = "",
  height = 360,
}: RouteMapProps) {
  const { isLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: MAPS_KEY,
  });

  const [mapInstance, setMapInstance] = useState<google.maps.Map | null>(null);

  // Decode polyline once when it changes
  const routePath = routePolyline ? decodePolyline(routePolyline) : null;

  // Fit map bounds to the route or endpoints
  const fitBounds = useCallback(
    (map: google.maps.Map) => {
      if (!origin && !destination) return;
      const bounds = new window.google.maps.LatLngBounds();
      if (routePath?.length) {
        routePath.forEach((p) => bounds.extend(p));
      } else {
        if (origin)      bounds.extend({ lat: origin.lat,      lng: origin.lng });
        if (destination) bounds.extend({ lat: destination.lat, lng: destination.lng });
      }
      map.fitBounds(bounds, 48);
    },
    [origin, destination, routePath]
  );

  const onLoad = useCallback(
    (map: google.maps.Map) => {
      setMapInstance(map);
      fitBounds(map);
    },
    [fitBounds]
  );

  const onUnmount = useCallback(() => setMapInstance(null), []);

  // Re-fit whenever the route or points update after initial load
  useEffect(() => {
    if (mapInstance) fitBounds(mapInstance);
  }, [mapInstance, fitBounds]);

  // ── No API key configured ────────────────────────────────────────────────
  if (!MAPS_KEY) {
    return (
      <div
        className={`bg-gray-50 dark:bg-purple-950 border border-gray-200 dark:border-purple-800 rounded-xl flex items-center justify-center ${className}`}
        style={{ height }}
      >
        <p className="text-sm text-gray-500 dark:text-purple-400">
          Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to enable the map
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        className={`bg-gray-50 dark:bg-purple-950 border border-gray-200 dark:border-purple-800 rounded-xl flex items-center justify-center ${className}`}
        style={{ height }}
      >
        <p className="text-sm text-red-500">Failed to load Google Maps</p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div
        className={`animate-pulse bg-gray-100 dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 ${className}`}
        style={{ height }}
      />
    );
  }

  // Default center: middle of the US
  const center = origin
    ? { lat: origin.lat, lng: origin.lng }
    : { lat: 39.5, lng: -98.35 };

  return (
    <GoogleMap
      mapContainerClassName={`rounded-xl overflow-hidden border border-gray-200 dark:border-purple-800 ${className}`}
      mapContainerStyle={{ height }}
      center={center}
      zoom={5}
      onLoad={onLoad}
      onUnmount={onUnmount}
      options={{
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: true,
        gestureHandling: "cooperative",
        clickableIcons: false,
      }}
    >
      {/* Pickup marker — green */}
      {origin && (
        <Marker
          position={{ lat: origin.lat, lng: origin.lng }}
          title={`Pickup: ${origin.sublabel || origin.label}`}
          icon={{
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: "#16a34a",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
          }}
        />
      )}

      {/* Delivery marker — red */}
      {destination && (
        <Marker
          position={{ lat: destination.lat, lng: destination.lng }}
          title={`Delivery: ${destination.sublabel || destination.label}`}
          icon={{
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: "#dc2626",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
          }}
        />
      )}

      {/* Actual road route from Routes API */}
      {routePath && (
        <Polyline
          path={routePath}
          options={{
            strokeColor: "#2563eb",
            strokeOpacity: 0.9,
            strokeWeight: 4,
          }}
        />
      )}

      {/* Fallback straight dashed line if route not yet loaded */}
      {!routePath && origin && destination && (
        <Polyline
          path={[
            { lat: origin.lat, lng: origin.lng },
            { lat: destination.lat, lng: destination.lng },
          ]}
          options={{
            strokeColor: "#2563eb",
            strokeOpacity: 0,
            strokeWeight: 3,
            icons: [
              {
                icon: { path: "M 0,-1 0,1", strokeOpacity: 0.8, scale: 3 },
                offset: "0",
                repeat: "18px",
              },
            ],
          }}
        />
      )}
    </GoogleMap>
  );
}

/**
 * Decode a Google Encoded Polyline into { lat, lng } objects.
 * Spec: https://developers.google.com/maps/documentation/utilities/polylinealgorithm
 */
function decodePolyline(encoded: string): { lat: number; lng: number }[] {
  const points: { lat: number; lng: number }[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return points;
}
