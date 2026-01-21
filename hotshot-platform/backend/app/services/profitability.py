"""
Profitability Calculator Service

Calculates true profitability of loads by factoring in:
- Deadhead miles to pickup
- Loaded miles
- Fuel costs (by fuel type)
- Operating costs
- Return load probability
- Time value
"""

from geopy.distance import geodesic
from datetime import datetime, timezone
from typing import Optional, List, Dict
from sqlalchemy.orm import Session

from app.models import Load, Vehicle, User, MarketZone, FuelPrice, FuelType


class ProfitabilityCalculator:
    """
    Core algorithm for scoring loads based on true profitability.
    """

    # Default weights for composite score
    DEFAULT_WEIGHTS = {
        "profit_per_mile": 0.35,
        "return_load_score": 0.25,
        "deadhead_penalty": 0.20,
        "time_flexibility": 0.10,
        "home_proximity": 0.10,
    }

    # Fallback fuel prices
    FALLBACK_FUEL_PRICES = {
        FuelType.DIESEL: 3.85,
        FuelType.REGULAR: 3.25,
        FuelType.MIDGRADE: 3.65,
        FuelType.PREMIUM: 4.05,
    }

    def __init__(
        self,
        db: Session,
        fuel_prices: Optional[Dict[FuelType, float]] = None,
        weights: Optional[Dict] = None
    ):
        self.db = db
        self.fuel_prices = fuel_prices or self._load_fuel_prices()
        self.weights = weights or self.DEFAULT_WEIGHTS

    def _load_fuel_prices(self) -> Dict[FuelType, float]:
        """Load current fuel prices from database."""
        prices = {}
        for fuel_type in FuelType:
            cached = self.db.query(FuelPrice).filter(
                FuelPrice.fuel_type == fuel_type
            ).order_by(FuelPrice.fetched_at.desc()).first()
            
            if cached:
                prices[fuel_type] = cached.price_per_gallon
            else:
                prices[fuel_type] = self.FALLBACK_FUEL_PRICES[fuel_type]
        
        return prices

    def calculate_distance(self, lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        """Calculate distance in miles between two coordinates."""
        if not all([lat1, lng1, lat2, lng2]):
            return 0
        return geodesic((lat1, lng1), (lat2, lng2)).miles

    def calculate_fuel_cost(
        self,
        miles: float,
        mpg: float,
        fuel_type: FuelType
    ) -> float:
        """Calculate fuel cost for given miles."""
        if mpg <= 0:
            return 0
        gallons = miles / mpg
        price = self.fuel_prices.get(fuel_type, 3.50)
        return gallons * price

    def get_return_load_score(self, dest_state: str, dest_city: Optional[str] = None) -> float:
        """
        Get probability (0-1) of finding a return load from destination.
        """
        # Check market zones table
        zone = self.db.query(MarketZone).filter(
            MarketZone.state == dest_state
        ).first()
        
        if zone:
            return zone.demand_score
        
        # Fallback estimates
        high_demand = {"TX", "OK", "LA", "PA", "OH", "ND", "CA"}
        medium_demand = {"FL", "GA", "IL", "MI", "NC", "TN", "AZ", "CO"}
        
        if dest_state in high_demand:
            return 0.8
        elif dest_state in medium_demand:
            return 0.6
        return 0.4

    def calculate_time_value(
        self,
        total_miles: float,
        pickup_date: datetime,
        delivery_date: Optional[datetime],
        hourly_rate: float = 25.0  # What driver's time is worth per hour
    ) -> float:
        """
        Calculate the time cost of a load.
        """
        # Estimate drive time (avg 50 mph including stops)
        drive_hours = total_miles / 50
        
        # Add loading/unloading time (2 hours each)
        total_hours = drive_hours + 4
        
        return total_hours * hourly_rate

    def score_load(
        self,
        load: Load,
        vehicle: Vehicle,
        current_lat: float,
        current_lng: float,
        home_lat: float,
        home_lng: float
    ) -> dict:
        """
        Calculate full profitability score for a load.
        
        Returns dict with all metrics.
        """
        # Distance calculations
        deadhead_miles = self.calculate_distance(
            current_lat, current_lng,
            load.origin_lat, load.origin_lng
        )
        
        haul_miles = self.calculate_distance(
            load.origin_lat, load.origin_lng,
            load.dest_lat, load.dest_lng
        )
        
        # Use stored distance if available
        if load.distance_miles:
            haul_miles = load.distance_miles
        
        total_miles = deadhead_miles + haul_miles

        # Fuel costs
        fuel_type = vehicle.fuel_type or FuelType.DIESEL
        mpg_empty = vehicle.mpg_empty or 12
        mpg_loaded = vehicle.mpg_loaded or 8
        
        deadhead_fuel_cost = self.calculate_fuel_cost(deadhead_miles, mpg_empty, fuel_type)
        haul_fuel_cost = self.calculate_fuel_cost(haul_miles, mpg_loaded, fuel_type)
        total_fuel_cost = deadhead_fuel_cost + haul_fuel_cost

        # Operating costs (insurance, maintenance, depreciation)
        cost_per_mile = vehicle.cost_per_mile or 0.45
        operating_cost = total_miles * cost_per_mile

        # Total costs
        total_cost = total_fuel_cost + operating_cost

        # Revenue (use agreed rate or offered)
        revenue = load.rate_agreed or load.rate_offered

        # Profit calculations
        gross_profit = revenue - total_cost
        profit_per_mile = gross_profit / total_miles if total_miles > 0 else 0

        # Factor scores
        return_load_score = self.get_return_load_score(load.dest_state, load.dest_city)
        
        deadhead_ratio = deadhead_miles / total_miles if total_miles > 0 else 0
        
        # Home proximity score
        distance_to_home = self.calculate_distance(
            load.dest_lat, load.dest_lng,
            home_lat, home_lng
        )
        home_score = max(0, 1 - (distance_to_home / 500)) if distance_to_home else 0.5

        # Time value
        time_cost = self.calculate_time_value(
            total_miles,
            load.pickup_date,
            load.delivery_date
        )
        profit_after_time = gross_profit - time_cost

        # Composite score (0-1 range)
        normalized_profit = min(max(profit_per_mile / 5.0, 0), 1)
        
        composite_score = (
            self.weights["profit_per_mile"] * normalized_profit +
            self.weights["return_load_score"] * return_load_score +
            self.weights["deadhead_penalty"] * (1 - deadhead_ratio) +
            self.weights["home_proximity"] * home_score
        )

        return {
            "load_id": load.id,
            "reference_number": load.reference_number,
            
            # Route info
            "origin": f"{load.origin_city}, {load.origin_state}",
            "destination": f"{load.dest_city}, {load.dest_state}",
            "deadhead_miles": round(deadhead_miles, 1),
            "haul_miles": round(haul_miles, 1),
            "total_miles": round(total_miles, 1),
            
            # Costs
            "fuel_cost": round(total_fuel_cost, 2),
            "operating_cost": round(operating_cost, 2),
            "total_cost": round(total_cost, 2),
            "time_cost": round(time_cost, 2),
            
            # Revenue & Profit
            "revenue": round(revenue, 2),
            "gross_profit": round(gross_profit, 2),
            "profit_after_time": round(profit_after_time, 2),
            "profit_per_mile": round(profit_per_mile, 2),
            "rate_per_mile": round(revenue / haul_miles, 2) if haul_miles > 0 else 0,
            
            # Scores
            "return_load_score": round(return_load_score, 2),
            "deadhead_ratio": round(deadhead_ratio, 2),
            "home_proximity_score": round(home_score, 2),
            "composite_score": round(composite_score, 3),
            
            # Fuel details
            "fuel_type": fuel_type.value,
            "fuel_price": self.fuel_prices.get(fuel_type, 3.50),
        }

    def score_multiple_loads(
        self,
        loads: List[Load],
        vehicle: Vehicle,
        current_lat: float,
        current_lng: float,
        home_lat: float,
        home_lng: float,
        sort_by: str = "composite_score",
        limit: int = 50
    ) -> List[dict]:
        """Score and rank multiple loads."""
        scored = []
        
        for load in loads:
            # Skip if vehicle can't handle load
            if load.weight_lbs and vehicle.max_payload_lbs:
                if load.weight_lbs > vehicle.max_payload_lbs:
                    continue
            
            # Skip if wrong trailer type
            if load.trailer_type_required and vehicle.trailer_type:
                if load.trailer_type_required != vehicle.trailer_type:
                    continue
            
            score = self.score_load(
                load, vehicle,
                current_lat, current_lng,
                home_lat, home_lng
            )
            scored.append(score)
        
        # Sort
        reverse = True
        if sort_by == "deadhead_miles":
            reverse = False
        
        scored.sort(key=lambda x: x.get(sort_by, 0), reverse=reverse)
        
        return scored[:limit]

    def find_return_loads(
        self,
        from_lat: float,
        from_lng: float,
        home_lat: float,
        home_lng: float,
        vehicle: Vehicle,
        max_radius: int = 100
    ) -> List[dict]:
        """
        Find potential return loads from a destination.
        """
        from app.models import LoadStatus
        
        # Get available loads
        available = self.db.query(Load).filter(
            Load.status == LoadStatus.POSTED
        ).all()
        
        # Filter to loads originating near the destination
        nearby_loads = []
        for load in available:
            if load.origin_lat and load.origin_lng:
                distance = self.calculate_distance(
                    from_lat, from_lng,
                    load.origin_lat, load.origin_lng
                )
                if distance <= max_radius:
                    nearby_loads.append(load)
        
        # Score them
        return self.score_multiple_loads(
            nearby_loads, vehicle,
            from_lat, from_lng,
            home_lat, home_lng
        )

    def calculate_trip_chain(
        self,
        outbound_load: Load,
        vehicle: Vehicle,
        current_lat: float,
        current_lng: float,
        home_lat: float,
        home_lng: float
    ) -> dict:
        """
        Calculate profitability of outbound load + best return load as a trip.
        """
        # Score outbound
        outbound_score = self.score_load(
            outbound_load, vehicle,
            current_lat, current_lng,
            home_lat, home_lng
        )
        
        # Find return loads
        return_loads = self.find_return_loads(
            outbound_load.dest_lat,
            outbound_load.dest_lng,
            home_lat, home_lng,
            vehicle
        )
        
        best_return = return_loads[0] if return_loads else None
        
        # Calculate combined metrics
        combined = {
            "outbound": outbound_score,
            "return": best_return,
            "has_return": best_return is not None,
        }
        
        if best_return:
            combined["total_revenue"] = outbound_score["revenue"] + best_return["revenue"]
            combined["total_cost"] = outbound_score["total_cost"] + best_return["total_cost"]
            combined["total_profit"] = outbound_score["gross_profit"] + best_return["gross_profit"]
            combined["total_miles"] = outbound_score["total_miles"] + best_return["total_miles"]
            combined["combined_profit_per_mile"] = (
                combined["total_profit"] / combined["total_miles"]
                if combined["total_miles"] > 0 else 0
            )
        else:
            # No return load - factor in deadhead home
            deadhead_home = self.calculate_distance(
                outbound_load.dest_lat, outbound_load.dest_lng,
                home_lat, home_lng
            )
            deadhead_cost = self.calculate_fuel_cost(
                deadhead_home,
                vehicle.mpg_empty or 12,
                vehicle.fuel_type or FuelType.DIESEL
            )
            
            combined["deadhead_home_miles"] = round(deadhead_home, 1)
            combined["deadhead_home_cost"] = round(deadhead_cost, 2)
            combined["total_profit_with_deadhead"] = round(
                outbound_score["gross_profit"] - deadhead_cost, 2
            )
        
        return combined
