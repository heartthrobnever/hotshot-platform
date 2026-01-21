"""
Route Optimization Service

Calculates optimal routes considering:
- Distance and drive time
- Fuel stops based on tank capacity
- Fuel prices along route
- Rest stops (HOS compliance)
"""

from geopy.distance import geodesic
from typing import Optional, List, Dict, Tuple
from dataclasses import dataclass
from sqlalchemy.orm import Session

from app.models import Vehicle, Load, FuelType
from app.services.fuel_prices import FuelPriceService


@dataclass
class RouteStop:
    """A stop along the route."""
    stop_type: str  # "origin", "fuel", "rest", "destination"
    location: str
    lat: float
    lng: float
    mile_marker: float
    estimated_arrival: Optional[str] = None
    fuel_price: Optional[float] = None
    fuel_gallons: Optional[float] = None
    fuel_cost: Optional[float] = None
    notes: Optional[str] = None


@dataclass
class RouteSegment:
    """A segment between two stops."""
    from_stop: int
    to_stop: int
    miles: float
    estimated_hours: float
    fuel_used: float
    fuel_cost: float


class RouteOptimizer:
    """
    Calculates optimal routes with fuel and rest stops.
    """

    # Driving assumptions
    AVG_SPEED_MPH = 55  # Average highway speed with stops
    MAX_DRIVE_HOURS = 11  # HOS limit
    REQUIRED_REST_HOURS = 10  # HOS required rest
    
    def __init__(self, db: Session):
        self.db = db
        self.fuel_service = FuelPriceService(db)

    def calculate_distance(self, lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        """Calculate distance in miles."""
        if not all([lat1, lng1, lat2, lng2]):
            return 0
        return geodesic((lat1, lng1), (lat2, lng2)).miles

    def estimate_drive_time(self, miles: float) -> float:
        """Estimate drive time in hours."""
        return miles / self.AVG_SPEED_MPH

    def calculate_fuel_stops(
        self,
        total_miles: float,
        tank_capacity: float,
        mpg: float,
        start_fuel_percent: float = 1.0,  # Start with full tank
        min_fuel_percent: float = 0.25  # Don't go below 25%
    ) -> List[float]:
        """
        Calculate mile markers where fuel stops are needed.
        
        Returns list of mile markers where driver should stop for fuel.
        """
        if mpg <= 0 or tank_capacity <= 0:
            return []

        usable_capacity = tank_capacity * (1 - min_fuel_percent)
        range_per_tank = usable_capacity * mpg
        
        current_fuel = tank_capacity * start_fuel_percent
        current_mile = 0
        fuel_stops = []

        while current_mile < total_miles:
            miles_remaining = total_miles - current_mile
            fuel_needed_to_finish = miles_remaining / mpg
            
            # Can we make it without stopping?
            if current_fuel >= fuel_needed_to_finish + (tank_capacity * min_fuel_percent):
                break
            
            # Calculate when we need to stop
            usable_fuel = current_fuel - (tank_capacity * min_fuel_percent)
            miles_until_stop = usable_fuel * mpg
            
            stop_mile = current_mile + miles_until_stop
            
            # Don't stop past destination
            if stop_mile >= total_miles:
                break
                
            fuel_stops.append(stop_mile)
            
            # Refuel to full
            current_fuel = tank_capacity
            current_mile = stop_mile

        return fuel_stops

    def calculate_rest_stops(self, total_miles: float) -> List[float]:
        """
        Calculate where rest stops are needed for HOS compliance.
        
        Returns list of mile markers where driver must rest.
        """
        max_miles_per_shift = self.MAX_DRIVE_HOURS * self.AVG_SPEED_MPH
        
        rest_stops = []
        current_mile = 0
        
        while current_mile + max_miles_per_shift < total_miles:
            current_mile += max_miles_per_shift
            rest_stops.append(current_mile)
        
        return rest_stops

    def optimize_route(
        self,
        load: Load,
        vehicle: Vehicle,
        current_lat: float,
        current_lng: float
    ) -> Dict:
        """
        Generate an optimized route with all stops.
        """
        # Calculate distances
        deadhead_miles = self.calculate_distance(
            current_lat, current_lng,
            load.origin_lat, load.origin_lng
        )
        
        haul_miles = load.distance_miles or self.calculate_distance(
            load.origin_lat, load.origin_lng,
            load.dest_lat, load.dest_lng
        )
        
        total_miles = deadhead_miles + haul_miles

        # Get vehicle specs
        tank_capacity = vehicle.tank_capacity_gallons or 50
        mpg_empty = vehicle.mpg_empty or 12
        mpg_loaded = vehicle.mpg_loaded or 8
        fuel_type = vehicle.fuel_type or FuelType.DIESEL

        # Calculate fuel stops
        # Deadhead portion (empty)
        deadhead_fuel_stops = self.calculate_fuel_stops(
            deadhead_miles, tank_capacity, mpg_empty
        )
        
        # Loaded portion
        loaded_fuel_stops = self.calculate_fuel_stops(
            haul_miles, tank_capacity, mpg_loaded,
            start_fuel_percent=0.9  # Assume fueled up at pickup
        )
        # Adjust loaded stops to account for deadhead
        loaded_fuel_stops = [s + deadhead_miles for s in loaded_fuel_stops]

        all_fuel_stops = deadhead_fuel_stops + loaded_fuel_stops

        # Calculate rest stops
        rest_stops = self.calculate_rest_stops(total_miles)

        # Build route
        stops = []
        
        # Origin (current location)
        stops.append(RouteStop(
            stop_type="start",
            location="Current Location",
            lat=current_lat,
            lng=current_lng,
            mile_marker=0
        ))

        # Pickup
        stops.append(RouteStop(
            stop_type="pickup",
            location=f"{load.origin_city}, {load.origin_state}",
            lat=load.origin_lat,
            lng=load.origin_lng,
            mile_marker=deadhead_miles,
            notes="Pickup freight"
        ))

        # Add fuel stops
        for mile in all_fuel_stops:
            stops.append(RouteStop(
                stop_type="fuel",
                location=f"Mile {mile:.0f}",
                lat=0,  # Would need geocoding for actual location
                lng=0,
                mile_marker=mile,
                notes="Fuel stop"
            ))

        # Add rest stops
        for mile in rest_stops:
            stops.append(RouteStop(
                stop_type="rest",
                location=f"Mile {mile:.0f}",
                lat=0,
                lng=0,
                mile_marker=mile,
                notes=f"{self.REQUIRED_REST_HOURS}hr rest required (HOS)"
            ))

        # Destination
        stops.append(RouteStop(
            stop_type="delivery",
            location=f"{load.dest_city}, {load.dest_state}",
            lat=load.dest_lat,
            lng=load.dest_lng,
            mile_marker=total_miles,
            notes="Deliver freight"
        ))

        # Sort by mile marker
        stops.sort(key=lambda x: x.mile_marker)

        # Calculate fuel costs
        fuel_price = self.fuel_service.get_price(fuel_type, load.origin_state)
        
        deadhead_fuel_gallons = deadhead_miles / mpg_empty
        haul_fuel_gallons = haul_miles / mpg_loaded
        total_fuel_gallons = deadhead_fuel_gallons + haul_fuel_gallons
        total_fuel_cost = total_fuel_gallons * fuel_price

        # Calculate time
        drive_time = self.estimate_drive_time(total_miles)
        rest_time = len(rest_stops) * self.REQUIRED_REST_HOURS
        loading_time = 4  # 2 hours pickup + 2 hours delivery
        total_time = drive_time + rest_time + loading_time

        return {
            "summary": {
                "total_miles": round(total_miles, 1),
                "deadhead_miles": round(deadhead_miles, 1),
                "haul_miles": round(haul_miles, 1),
                "drive_time_hours": round(drive_time, 1),
                "total_time_hours": round(total_time, 1),
                "fuel_stops": len(all_fuel_stops),
                "rest_stops": len(rest_stops),
            },
            "fuel": {
                "type": fuel_type.value,
                "price_per_gallon": fuel_price,
                "gallons_needed": round(total_fuel_gallons, 1),
                "total_cost": round(total_fuel_cost, 2),
            },
            "stops": [
                {
                    "type": s.stop_type,
                    "location": s.location,
                    "mile_marker": round(s.mile_marker, 1),
                    "notes": s.notes
                }
                for s in stops
            ],
            "hos_compliant": True,
            "warnings": self._get_route_warnings(total_miles, drive_time, load)
        }

    def _get_route_warnings(
        self,
        total_miles: float,
        drive_time: float,
        load: Load
    ) -> List[str]:
        """Generate warnings about the route."""
        warnings = []
        
        # Check if tight deadline
        if load.delivery_date and load.pickup_date:
            available_hours = (load.delivery_date - load.pickup_date).total_seconds() / 3600
            if drive_time > available_hours * 0.8:
                warnings.append("Tight delivery window - limited buffer time")
        
        # Long haul warning
        if total_miles > 1000:
            warnings.append("Long haul - ensure adequate rest planned")
        
        return warnings

    def compare_routes(
        self,
        loads: List[Load],
        vehicle: Vehicle,
        current_lat: float,
        current_lng: float
    ) -> List[Dict]:
        """
        Compare multiple load routes side by side.
        """
        comparisons = []
        
        for load in loads:
            route = self.optimize_route(load, vehicle, current_lat, current_lng)
            
            comparisons.append({
                "load_id": load.id,
                "reference": load.reference_number,
                "route": f"{load.origin_city} → {load.dest_city}",
                "miles": route["summary"]["total_miles"],
                "hours": route["summary"]["total_time_hours"],
                "fuel_cost": route["fuel"]["total_cost"],
                "revenue": load.rate_offered,
                "profit": load.rate_offered - route["fuel"]["total_cost"],
                "profit_per_hour": (
                    (load.rate_offered - route["fuel"]["total_cost"]) 
                    / route["summary"]["total_time_hours"]
                    if route["summary"]["total_time_hours"] > 0 else 0
                )
            })
        
        # Sort by profit per hour
        comparisons.sort(key=lambda x: x["profit_per_hour"], reverse=True)
        
        return comparisons
