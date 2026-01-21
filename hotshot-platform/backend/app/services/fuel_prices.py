"""
Fuel Price Service

Fetches and caches fuel prices from:
- EIA (government data, free, weekly state averages)
- Manual entry / user reports

Future: GasBuddy API for real-time station prices
"""

import httpx
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict
from sqlalchemy.orm import Session
from sqlalchemy import and_

from app.models import FuelPrice, FuelType
from app.core.config import settings


class FuelPriceService:
    """Service for managing fuel prices."""

    # EIA API
    EIA_API_BASE = "https://api.eia.gov/v2"

    # Fallback prices
    FALLBACK_PRICES = {
        FuelType.DIESEL: 3.85,
        FuelType.REGULAR: 3.25,
        FuelType.MIDGRADE: 3.65,
        FuelType.PREMIUM: 4.05,
    }

    # State to PADD region mapping
    STATE_TO_PADD = {
        # East Coast
        "CT": "1", "ME": "1", "MA": "1", "NH": "1", "RI": "1", "VT": "1",
        "DE": "1", "DC": "1", "MD": "1", "NJ": "1", "NY": "1", "PA": "1",
        "FL": "1", "GA": "1", "NC": "1", "SC": "1", "VA": "1", "WV": "1",
        # Midwest
        "IL": "2", "IN": "2", "IA": "2", "KS": "2", "KY": "2", "MI": "2",
        "MN": "2", "MO": "2", "NE": "2", "ND": "2", "OH": "2", "OK": "2",
        "SD": "2", "TN": "2", "WI": "2",
        # Gulf Coast
        "AL": "3", "AR": "3", "LA": "3", "MS": "3", "NM": "3", "TX": "3",
        # Rocky Mountain
        "CO": "4", "ID": "4", "MT": "4", "UT": "4", "WY": "4",
        # West Coast
        "AK": "5", "AZ": "5", "CA": "5", "HI": "5", "NV": "5", "OR": "5", "WA": "5",
    }

    def __init__(self, db: Session):
        self.db = db
        self.cache_hours = 6

    def get_price(
        self,
        fuel_type: FuelType,
        state: str,
        city: Optional[str] = None
    ) -> float:
        """Get fuel price, checking cache first."""
        now = datetime.now(timezone.utc)

        # Check cache
        query = self.db.query(FuelPrice).filter(
            FuelPrice.fuel_type == fuel_type,
            FuelPrice.state == state.upper(),
            FuelPrice.expires_at > now
        )

        if city:
            cached = query.filter(FuelPrice.city == city).first()
            if cached:
                return cached.price_per_gallon

        # State level
        cached = query.filter(FuelPrice.city.is_(None)).first()
        if cached:
            return cached.price_per_gallon

        return self.FALLBACK_PRICES.get(fuel_type, 3.50)

    def get_prices_for_route(
        self,
        fuel_type: FuelType,
        states: List[str]
    ) -> Dict[str, float]:
        """Get prices for all states along a route."""
        prices = {}
        for state in states:
            prices[state] = self.get_price(fuel_type, state)
        return prices

    def get_average_route_price(
        self,
        fuel_type: FuelType,
        states: List[str]
    ) -> float:
        """Get average fuel price across a route."""
        prices = self.get_prices_for_route(fuel_type, states)
        if not prices:
            return self.FALLBACK_PRICES.get(fuel_type, 3.50)
        return sum(prices.values()) / len(prices)

    def set_price(
        self,
        fuel_type: FuelType,
        state: str,
        price: float,
        city: Optional[str] = None,
        source: str = "manual",
        expires_hours: int = 24
    ) -> FuelPrice:
        """Set/update a fuel price."""
        now = datetime.now(timezone.utc)
        expires = now + timedelta(hours=expires_hours)

        # Check if exists
        existing = self.db.query(FuelPrice).filter(
            FuelPrice.fuel_type == fuel_type,
            FuelPrice.state == state.upper(),
            FuelPrice.city == city
        ).first()

        if existing:
            existing.price_per_gallon = price
            existing.source = source
            existing.fetched_at = now
            existing.expires_at = expires
            self.db.commit()
            return existing

        new_price = FuelPrice(
            fuel_type=fuel_type,
            state=state.upper(),
            city=city,
            price_per_gallon=price,
            source=source,
            fetched_at=now,
            expires_at=expires
        )
        self.db.add(new_price)
        self.db.commit()
        return new_price

    async def fetch_eia_prices(self, fuel_type: FuelType) -> Dict[str, float]:
        """Fetch prices from EIA API."""
        prices = {}
        
        # EIA series IDs
        series_map = {
            FuelType.DIESEL: "PET.EMD_EPD2D_PTE_NUS_DPG.W",  # National diesel
            FuelType.REGULAR: "PET.EMM_EPMR_PTE_NUS_DPG.W",  # National regular
        }

        series_id = series_map.get(fuel_type)
        if not series_id:
            return prices

        try:
            async with httpx.AsyncClient() as client:
                url = f"{self.EIA_API_BASE}/seriesid/{series_id}"
                params = {}
                if settings.EIA_API_KEY:
                    params["api_key"] = settings.EIA_API_KEY

                response = await client.get(url, params=params, timeout=10)
                if response.status_code == 200:
                    data = response.json()
                    series_data = data.get("response", {}).get("data", [])
                    if series_data:
                        price = float(series_data[0].get("value", 0))
                        prices["US"] = price
        except Exception as e:
            print(f"EIA fetch error: {e}")

        return prices

    def get_all_cached(self, fuel_type: Optional[FuelType] = None) -> List[FuelPrice]:
        """Get all cached prices."""
        query = self.db.query(FuelPrice)
        if fuel_type:
            query = query.filter(FuelPrice.fuel_type == fuel_type)
        return query.all()

    def clear_expired(self) -> int:
        """Remove expired prices."""
        now = datetime.now(timezone.utc)
        deleted = self.db.query(FuelPrice).filter(
            FuelPrice.expires_at < now
        ).delete()
        self.db.commit()
        return deleted
    
    def get_cheapest_stations_on_route(
        self,
        fuel_type: FuelType,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        max_detour_miles: float = 5
    ) -> List[dict]:
        """
        Find cheapest fuel stations along a route.
        
        NOTE: This requires integration with GasBuddy or Google Maps API
        for real station data. Currently returns placeholder.
        """
        # TODO: Integrate with real fuel station API
        return [
            {
                "message": "Station-level pricing requires GasBuddy API integration",
                "suggestion": "Use state averages for now"
            }
        ]
