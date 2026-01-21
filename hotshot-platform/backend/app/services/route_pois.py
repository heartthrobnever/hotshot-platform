"""
Route Points of Interest Service

Provides locations of:
- Rest areas
- Weigh stations (with open/closed status)
- Truck stops
- Fuel stations

Data sources:
- Static data for weigh stations (from state DOT)
- API integration for truck stops (Pilot/Flying J, Love's, TA)
- Future: Real-time weigh station status
"""

from typing import List, Optional, Dict
from dataclasses import dataclass
from enum import Enum
from geopy.distance import geodesic
from sqlalchemy.orm import Session

from app.models import FuelType


class POIType(str, Enum):
    REST_AREA = "rest_area"
    WEIGH_STATION = "weigh_station"
    TRUCK_STOP = "truck_stop"
    FUEL_STATION = "fuel_station"
    PARKING = "parking"


@dataclass
class PointOfInterest:
    """A point of interest along the route."""
    poi_type: POIType
    name: str
    lat: float
    lng: float
    state: str
    mile_marker: Optional[float] = None
    
    # Weigh station specific
    direction: Optional[str] = None  # "northbound", "southbound", etc.
    is_open: Optional[bool] = None
    bypass_available: Optional[bool] = None  # PrePass, Drivewyze
    
    # Truck stop specific
    has_fuel: bool = True
    has_restaurant: bool = False
    has_showers: bool = False
    has_parking: bool = True
    parking_spaces: Optional[int] = None
    
    # Fuel specific
    fuel_types: Optional[List[str]] = None
    diesel_price: Optional[float] = None
    
    # General
    phone: Optional[str] = None
    address: Optional[str] = None
    amenities: Optional[List[str]] = None
    notes: Optional[str] = None


class RoutePointsOfInterest:
    """
    Service for finding points of interest along a route.
    """

    # Major interstate weigh stations (sample data - would be full database in production)
    # Format: (name, lat, lng, state, interstate, direction, bypass_available)
    WEIGH_STATIONS = [
        # Texas
        ("Amarillo Weigh Station", 35.1992, -101.8450, "TX", "I-40", "eastbound", True),
        ("Amarillo Weigh Station", 35.1985, -101.8445, "TX", "I-40", "westbound", True),
        ("Laredo Weigh Station", 27.5580, -99.4870, "TX", "I-35", "northbound", True),
        ("Gainesville Weigh Station", 33.6590, -97.1420, "TX", "I-35", "southbound", True),
        ("Orange Weigh Station", 30.0930, -93.7580, "TX", "I-10", "westbound", True),
        
        # Oklahoma
        ("Gene Autry Weigh Station", 34.2830, -97.0390, "OK", "I-35", "northbound", True),
        ("Blackwell Weigh Station", 36.8240, -97.2830, "OK", "I-35", "southbound", True),
        ("Roland Weigh Station", 35.4190, -94.5170, "OK", "I-40", "westbound", True),
        
        # Louisiana
        ("Vinton Weigh Station", 30.1910, -93.5820, "LA", "I-10", "eastbound", True),
        ("Slidell Weigh Station", 30.2750, -89.7490, "LA", "I-10", "westbound", True),
        
        # Arkansas
        ("West Memphis Weigh Station", 35.1590, -90.2070, "AR", "I-40", "westbound", True),
        ("Texarkana Weigh Station", 33.4410, -94.0210, "AR", "I-30", "eastbound", True),
        
        # New Mexico
        ("Anthony Weigh Station", 32.0040, -106.5990, "NM", "I-10", "westbound", True),
        ("Gallup Weigh Station", 35.5280, -108.7430, "NM", "I-40", "eastbound", True),
        
        # California
        ("Banning Weigh Station", 33.9310, -116.8760, "CA", "I-10", "westbound", True),
        ("Needles Weigh Station", 34.8480, -114.6140, "CA", "I-40", "westbound", True),
        ("Wheeler Ridge Weigh Station", 34.9640, -118.9570, "CA", "I-5", "northbound", True),
    ]

    # Major truck stop chains (sample locations)
    TRUCK_STOPS = [
        # Pilot/Flying J
        ("Pilot Travel Center", 35.2010, -101.7890, "TX", True, True, True, 150),
        ("Flying J Travel Center", 33.6820, -97.1350, "TX", True, True, True, 200),
        ("Pilot Travel Center", 35.4680, -97.5140, "OK", True, True, True, 120),
        
        # Love's
        ("Love's Travel Stop", 35.1950, -101.8200, "TX", True, True, True, 180),
        ("Love's Travel Stop", 34.2910, -97.0450, "OK", True, True, True, 100),
        ("Love's Travel Stop", 30.1850, -93.5750, "LA", True, True, True, 90),
        
        # TA/Petro
        ("TA Travel Center", 32.7990, -96.8520, "TX", True, True, True, 250),
        ("Petro Stopping Center", 35.4720, -97.5080, "OK", True, True, True, 175),
    ]

    # Rest areas (sample - would have full database)
    REST_AREAS = [
        ("Texas Rest Area - Mile 132", 35.1500, -101.5000, "TX", "I-40", 132),
        ("Texas Rest Area - Mile 87", 34.8500, -100.9000, "TX", "I-40", 87),
        ("Oklahoma Rest Area - Mile 45", 35.3200, -97.8500, "OK", "I-40", 45),
        ("Louisiana Rest Area - Mile 12", 30.2100, -93.6200, "LA", "I-10", 12),
    ]

    def __init__(self, db: Session):
        self.db = db

    def calculate_distance(self, lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        """Calculate distance in miles."""
        if not all([lat1, lng1, lat2, lng2]):
            return 0
        return geodesic((lat1, lng1), (lat2, lng2)).miles

    def get_weigh_stations_on_route(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        corridor_width_miles: float = 50
    ) -> List[PointOfInterest]:
        """
        Find weigh stations along a route corridor.
        """
        stations = []
        
        for name, lat, lng, state, interstate, direction, bypass in self.WEIGH_STATIONS:
            # Check if station is roughly between origin and dest
            dist_to_origin = self.calculate_distance(origin_lat, origin_lng, lat, lng)
            dist_to_dest = self.calculate_distance(dest_lat, dest_lng, lat, lng)
            total_route = self.calculate_distance(origin_lat, origin_lng, dest_lat, dest_lng)
            
            # Station should be within the route corridor
            if dist_to_origin + dist_to_dest <= total_route + corridor_width_miles:
                stations.append(PointOfInterest(
                    poi_type=POIType.WEIGH_STATION,
                    name=name,
                    lat=lat,
                    lng=lng,
                    state=state,
                    direction=direction,
                    is_open=True,  # Would query real-time status
                    bypass_available=bypass,
                    notes=f"{interstate} {direction}",
                    mile_marker=dist_to_origin
                ))
        
        # Sort by distance from origin
        stations.sort(key=lambda x: x.mile_marker or 0)
        return stations

    def get_truck_stops_on_route(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        corridor_width_miles: float = 25
    ) -> List[PointOfInterest]:
        """
        Find truck stops along a route corridor.
        """
        stops = []
        total_route = self.calculate_distance(origin_lat, origin_lng, dest_lat, dest_lng)
        
        for name, lat, lng, state, has_food, has_showers, has_parking, spaces in self.TRUCK_STOPS:
            dist_to_origin = self.calculate_distance(origin_lat, origin_lng, lat, lng)
            dist_to_dest = self.calculate_distance(dest_lat, dest_lng, lat, lng)
            
            if dist_to_origin + dist_to_dest <= total_route + corridor_width_miles:
                amenities = []
                if has_food:
                    amenities.append("restaurant")
                if has_showers:
                    amenities.append("showers")
                if has_parking:
                    amenities.append("parking")
                
                stops.append(PointOfInterest(
                    poi_type=POIType.TRUCK_STOP,
                    name=name,
                    lat=lat,
                    lng=lng,
                    state=state,
                    has_fuel=True,
                    has_restaurant=has_food,
                    has_showers=has_showers,
                    has_parking=has_parking,
                    parking_spaces=spaces,
                    amenities=amenities,
                    mile_marker=dist_to_origin
                ))
        
        stops.sort(key=lambda x: x.mile_marker or 0)
        return stops

    def get_rest_areas_on_route(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        corridor_width_miles: float = 30
    ) -> List[PointOfInterest]:
        """
        Find rest areas along a route corridor.
        """
        areas = []
        total_route = self.calculate_distance(origin_lat, origin_lng, dest_lat, dest_lng)
        
        for name, lat, lng, state, interstate, mile in self.REST_AREAS:
            dist_to_origin = self.calculate_distance(origin_lat, origin_lng, lat, lng)
            dist_to_dest = self.calculate_distance(dest_lat, dest_lng, lat, lng)
            
            if dist_to_origin + dist_to_dest <= total_route + corridor_width_miles:
                areas.append(PointOfInterest(
                    poi_type=POIType.REST_AREA,
                    name=name,
                    lat=lat,
                    lng=lng,
                    state=state,
                    has_parking=True,
                    amenities=["restrooms", "vending", "picnic_area"],
                    notes=f"{interstate} Mile {mile}",
                    mile_marker=dist_to_origin
                ))
        
        areas.sort(key=lambda x: x.mile_marker or 0)
        return areas

    def get_all_pois_on_route(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float
    ) -> Dict[str, List[dict]]:
        """
        Get all points of interest along a route.
        """
        weigh_stations = self.get_weigh_stations_on_route(
            origin_lat, origin_lng, dest_lat, dest_lng
        )
        truck_stops = self.get_truck_stops_on_route(
            origin_lat, origin_lng, dest_lat, dest_lng
        )
        rest_areas = self.get_rest_areas_on_route(
            origin_lat, origin_lng, dest_lat, dest_lng
        )
        
        def poi_to_dict(poi: PointOfInterest) -> dict:
            return {
                "type": poi.poi_type.value,
                "name": poi.name,
                "lat": poi.lat,
                "lng": poi.lng,
                "state": poi.state,
                "mile_marker": round(poi.mile_marker, 1) if poi.mile_marker else None,
                "direction": poi.direction,
                "is_open": poi.is_open,
                "bypass_available": poi.bypass_available,
                "has_fuel": poi.has_fuel,
                "has_restaurant": poi.has_restaurant,
                "has_showers": poi.has_showers,
                "has_parking": poi.has_parking,
                "parking_spaces": poi.parking_spaces,
                "amenities": poi.amenities,
                "notes": poi.notes,
            }
        
        return {
            "weigh_stations": [poi_to_dict(p) for p in weigh_stations],
            "truck_stops": [poi_to_dict(p) for p in truck_stops],
            "rest_areas": [poi_to_dict(p) for p in rest_areas],
            "summary": {
                "total_weigh_stations": len(weigh_stations),
                "total_truck_stops": len(truck_stops),
                "total_rest_areas": len(rest_areas),
                "bypass_available_count": sum(1 for w in weigh_stations if w.bypass_available),
            }
        }

    def find_nearest_parking(
        self,
        lat: float,
        lng: float,
        radius_miles: float = 25
    ) -> List[PointOfInterest]:
        """
        Find nearest truck parking from a location.
        Useful for finding parking near delivery location.
        """
        parking = []
        
        # Check truck stops
        for name, stop_lat, stop_lng, state, _, _, has_parking, spaces in self.TRUCK_STOPS:
            if has_parking:
                dist = self.calculate_distance(lat, lng, stop_lat, stop_lng)
                if dist <= radius_miles:
                    parking.append(PointOfInterest(
                        poi_type=POIType.TRUCK_STOP,
                        name=name,
                        lat=stop_lat,
                        lng=stop_lng,
                        state=state,
                        has_parking=True,
                        parking_spaces=spaces,
                        mile_marker=dist
                    ))
        
        # Check rest areas
        for name, area_lat, area_lng, state, _, _ in self.REST_AREAS:
            dist = self.calculate_distance(lat, lng, area_lat, area_lng)
            if dist <= radius_miles:
                parking.append(PointOfInterest(
                    poi_type=POIType.REST_AREA,
                    name=name,
                    lat=area_lat,
                    lng=area_lng,
                    state=state,
                    has_parking=True,
                    mile_marker=dist
                ))
        
        # Sort by distance
        parking.sort(key=lambda x: x.mile_marker or 999)
        return parking

    def get_weigh_station_status(self, state: str) -> List[dict]:
        """
        Get weigh station status for a state.
        
        NOTE: Real implementation would integrate with:
        - State DOT APIs
        - PrePass
        - Drivewyze
        """
        stations = [
            {
                "name": name,
                "lat": lat,
                "lng": lng,
                "direction": direction,
                "is_open": True,  # Would be real-time
                "bypass_available": bypass,
                "interstate": interstate
            }
            for name, lat, lng, st, interstate, direction, bypass in self.WEIGH_STATIONS
            if st == state.upper()
        ]
        return stations
