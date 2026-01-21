"""
Routes for profitability calculation and route optimization.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel

from app.database import get_db
from app.api.dependencies import get_current_user, get_current_dispatcher
from app.models import User, Load, Vehicle, LoadStatus
from app.services import ProfitabilityCalculator, RouteOptimizer, FuelPriceService, RoutePointsOfInterest

router = APIRouter(prefix="/calculator", tags=["calculator"])


class ScoreLoadRequest(BaseModel):
    load_id: int
    vehicle_id: int
    current_lat: float
    current_lng: float


class ScoreMultipleRequest(BaseModel):
    vehicle_id: int
    current_lat: float
    current_lng: float
    max_radius_miles: Optional[int] = 500
    min_rate: Optional[float] = None
    sort_by: str = "composite_score"
    limit: int = 20


class RouteRequest(BaseModel):
    load_id: int
    vehicle_id: int
    current_lat: float
    current_lng: float


# ============ Profitability Endpoints ============

@router.post("/score-load")
def score_single_load(
    request: ScoreLoadRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Calculate profitability score for a single load.
    """
    # Get load
    load = db.query(Load).filter(Load.id == request.load_id).first()
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")

    # Get vehicle
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == request.vehicle_id,
        Vehicle.company_id == current_user.company_id
    ).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    # Get user's home base (company location or user preference)
    home_lat = current_user.current_lat or request.current_lat
    home_lng = current_user.current_lng or request.current_lng

    # Calculate
    calculator = ProfitabilityCalculator(db)
    score = calculator.score_load(
        load, vehicle,
        request.current_lat, request.current_lng,
        home_lat, home_lng
    )

    return score


@router.post("/score-available")
def score_available_loads(
    request: ScoreMultipleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Score and rank all available loads for a vehicle.
    """
    # Get vehicle
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == request.vehicle_id,
        Vehicle.company_id == current_user.company_id
    ).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    # Get available loads
    query = db.query(Load).filter(Load.status == LoadStatus.POSTED)
    
    if request.min_rate:
        query = query.filter(Load.rate_offered >= request.min_rate)

    loads = query.all()

    # Get home base
    home_lat = current_user.current_lat or request.current_lat
    home_lng = current_user.current_lng or request.current_lng

    # Score all
    calculator = ProfitabilityCalculator(db)
    scored = calculator.score_multiple_loads(
        loads, vehicle,
        request.current_lat, request.current_lng,
        home_lat, home_lng,
        sort_by=request.sort_by,
        limit=request.limit
    )

    # Filter by radius
    if request.max_radius_miles:
        scored = [
            s for s in scored
            if s["deadhead_miles"] <= request.max_radius_miles
        ]

    return {
        "vehicle": {
            "id": vehicle.id,
            "name": vehicle.name,
            "fuel_type": vehicle.fuel_type.value if vehicle.fuel_type else "diesel"
        },
        "current_location": {
            "lat": request.current_lat,
            "lng": request.current_lng
        },
        "loads_scored": len(scored),
        "results": scored
    }


@router.post("/trip-chain")
def calculate_trip_chain(
    request: ScoreLoadRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Calculate profitability including potential return load.
    """
    load = db.query(Load).filter(Load.id == request.load_id).first()
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == request.vehicle_id,
        Vehicle.company_id == current_user.company_id
    ).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    home_lat = current_user.current_lat or request.current_lat
    home_lng = current_user.current_lng or request.current_lng

    calculator = ProfitabilityCalculator(db)
    chain = calculator.calculate_trip_chain(
        load, vehicle,
        request.current_lat, request.current_lng,
        home_lat, home_lng
    )

    return chain


# ============ Route Optimization Endpoints ============

@router.post("/optimize-route")
def optimize_route(
    request: RouteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get optimized route with fuel stops and rest stops.
    """
    load = db.query(Load).filter(Load.id == request.load_id).first()
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")

    vehicle = db.query(Vehicle).filter(Vehicle.id == request.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    optimizer = RouteOptimizer(db)
    route = optimizer.optimize_route(
        load, vehicle,
        request.current_lat, request.current_lng
    )

    return route


@router.post("/compare-routes")
def compare_routes(
    load_ids: List[int],
    vehicle_id: int,
    current_lat: float,
    current_lng: float,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Compare multiple loads side by side.
    """
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id,
        Vehicle.company_id == current_user.company_id
    ).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    loads = db.query(Load).filter(Load.id.in_(load_ids)).all()
    
    optimizer = RouteOptimizer(db)
    comparison = optimizer.compare_routes(
        loads, vehicle,
        current_lat, current_lng
    )

    return {
        "vehicle": vehicle.name,
        "comparisons": comparison
    }


# ============ Fuel Price Endpoints ============

@router.get("/fuel-price")
def get_fuel_price(
    fuel_type: str,
    state: str,
    db: Session = Depends(get_db)
):
    """Get current fuel price for a location."""
    from app.models import FuelType
    
    try:
        ft = FuelType(fuel_type.lower())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid fuel type")

    service = FuelPriceService(db)
    price = service.get_price(ft, state)

    return {
        "fuel_type": fuel_type,
        "state": state,
        "price_per_gallon": price
    }


@router.get("/fuel-prices")
def get_all_fuel_prices(
    db: Session = Depends(get_db)
):
    """Get all current fuel prices."""
    from app.models import FuelType
    
    service = FuelPriceService(db)
    
    prices = {}
    for ft in FuelType:
        prices[ft.value] = service.FALLBACK_PRICES.get(ft, 3.50)
        
        # Check for cached prices
        cached = service.get_all_cached(ft)
        if cached:
            for c in cached:
                key = f"{ft.value}_{c.state}"
                prices[key] = c.price_per_gallon

    return prices


# ============ Points of Interest Endpoints ============

class POIRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    dest_lat: float
    dest_lng: float


@router.post("/route-pois")
def get_route_points_of_interest(
    request: POIRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get all points of interest along a route:
    - Weigh stations
    - Truck stops
    - Rest areas
    """
    poi_service = RoutePointsOfInterest(db)
    
    return poi_service.get_all_pois_on_route(
        request.origin_lat, request.origin_lng,
        request.dest_lat, request.dest_lng
    )


@router.post("/route-pois/load/{load_id}")
def get_load_route_pois(
    load_id: int,
    current_lat: float,
    current_lng: float,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get all points of interest for a specific load's route.
    """
    load = db.query(Load).filter(Load.id == load_id).first()
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    poi_service = RoutePointsOfInterest(db)
    
    # Get POIs from current location to pickup
    deadhead_pois = poi_service.get_all_pois_on_route(
        current_lat, current_lng,
        load.origin_lat, load.origin_lng
    )
    
    # Get POIs from pickup to delivery
    haul_pois = poi_service.get_all_pois_on_route(
        load.origin_lat, load.origin_lng,
        load.dest_lat, load.dest_lng
    )
    
    return {
        "load_id": load_id,
        "reference": load.reference_number,
        "route": f"{load.origin_city}, {load.origin_state} → {load.dest_city}, {load.dest_state}",
        "deadhead_segment": {
            "from": "Current Location",
            "to": f"{load.origin_city}, {load.origin_state}",
            "pois": deadhead_pois
        },
        "haul_segment": {
            "from": f"{load.origin_city}, {load.origin_state}",
            "to": f"{load.dest_city}, {load.dest_state}",
            "pois": haul_pois
        }
    }


@router.get("/weigh-stations/{state}")
def get_state_weigh_stations(
    state: str,
    db: Session = Depends(get_db)
):
    """
    Get all weigh stations in a state with current status.
    """
    poi_service = RoutePointsOfInterest(db)
    stations = poi_service.get_weigh_station_status(state)
    
    return {
        "state": state.upper(),
        "weigh_stations": stations,
        "count": len(stations)
    }


@router.get("/parking/near")
def find_nearby_parking(
    lat: float,
    lng: float,
    radius_miles: float = 25,
    db: Session = Depends(get_db)
):
    """
    Find truck parking near a location.
    Useful for finding parking near delivery destination.
    """
    poi_service = RoutePointsOfInterest(db)
    parking = poi_service.find_nearest_parking(lat, lng, radius_miles)
    
    return {
        "location": {"lat": lat, "lng": lng},
        "radius_miles": radius_miles,
        "parking_options": [
            {
                "type": p.poi_type.value,
                "name": p.name,
                "lat": p.lat,
                "lng": p.lng,
                "state": p.state,
                "distance_miles": round(p.mile_marker, 1) if p.mile_marker else None,
                "parking_spaces": p.parking_spaces,
                "has_fuel": p.has_fuel,
                "has_showers": p.has_showers,
                "has_restaurant": p.has_restaurant,
            }
            for p in parking
        ],
        "count": len(parking)
    }


@router.post("/full-route-plan")
def get_full_route_plan(
    request: RouteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get complete route plan including:
    - Optimized stops (fuel, rest)
    - All POIs (weigh stations, truck stops, rest areas)
    - Profitability score
    - Time estimates
    """
    load = db.query(Load).filter(Load.id == request.load_id).first()
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")

    vehicle = db.query(Vehicle).filter(Vehicle.id == request.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    # Get home base
    home_lat = current_user.current_lat or request.current_lat
    home_lng = current_user.current_lng or request.current_lng

    # Calculate profitability
    calc = ProfitabilityCalculator(db)
    score = calc.score_load(
        load, vehicle,
        request.current_lat, request.current_lng,
        home_lat, home_lng
    )

    # Optimize route
    optimizer = RouteOptimizer(db)
    route = optimizer.optimize_route(
        load, vehicle,
        request.current_lat, request.current_lng
    )

    # Get POIs
    poi_service = RoutePointsOfInterest(db)
    pois = poi_service.get_all_pois_on_route(
        request.current_lat, request.current_lng,
        load.dest_lat, load.dest_lng
    )

    # Find parking near destination
    dest_parking = poi_service.find_nearest_parking(
        load.dest_lat, load.dest_lng, 25
    )

    return {
        "load": {
            "id": load.id,
            "reference": load.reference_number,
            "origin": f"{load.origin_city}, {load.origin_state}",
            "destination": f"{load.dest_city}, {load.dest_state}",
            "weight": load.weight_lbs,
            "rate": load.rate_offered,
        },
        "vehicle": {
            "id": vehicle.id,
            "name": vehicle.name,
            "fuel_type": vehicle.fuel_type.value if vehicle.fuel_type else "diesel",
        },
        "profitability": score,
        "route": route,
        "points_of_interest": pois,
        "parking_at_destination": [
            {
                "name": p.name,
                "distance_miles": round(p.mile_marker, 1) if p.mile_marker else None,
                "spaces": p.parking_spaces
            }
            for p in dest_parking[:5]  # Top 5 closest
        ]
    }
