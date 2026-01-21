from sqlalchemy import (
    Column, Integer, String, Float, DateTime, ForeignKey, 
    Boolean, Text, Enum as SQLEnum, Table
)
from sqlalchemy.orm import relationship, declarative_base
from datetime import datetime, timezone
import enum

Base = declarative_base()


# ============ Enums ============

class UserRole(str, enum.Enum):
    ADMIN = "admin"
    SHIPPER = "shipper"
    DISPATCHER = "dispatcher"
    DRIVER = "driver"


class LoadStatus(str, enum.Enum):
    DRAFT = "draft"              # Shipper creating
    POSTED = "posted"            # Available for dispatchers
    CLAIMED = "claimed"          # Dispatcher claimed, pending assignment
    ASSIGNED = "assigned"        # Assigned to driver
    ACCEPTED = "accepted"        # Driver accepted
    PICKED_UP = "picked_up"      # Freight picked up
    IN_TRANSIT = "in_transit"    # On the road
    DELIVERED = "delivered"      # Delivered
    COMPLETED = "completed"      # Payment processed
    CANCELLED = "cancelled"      # Cancelled


class TrailerType(str, enum.Enum):
    FLATBED = "flatbed"
    GOOSENECK = "gooseneck"
    LOWBOY = "lowboy"
    STEP_DECK = "step_deck"
    ENCLOSED = "enclosed"
    REEFER = "reefer"


class FuelType(str, enum.Enum):
    DIESEL = "diesel"
    REGULAR = "regular"
    MIDGRADE = "midgrade"
    PREMIUM = "premium"


# ============ Users & Companies ============

class Company(Base):
    """Company account - can be shipper company or trucking company"""
    __tablename__ = "companies"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    company_type = Column(String(50), nullable=False)  # "shipper" or "trucking"
    
    # Contact info
    email = Column(String(255))
    phone = Column(String(50))
    address = Column(String(255))
    city = Column(String(100))
    state = Column(String(50))
    zip_code = Column(String(20))
    
    # Trucking company specific
    mc_number = Column(String(50))  # Motor Carrier number
    dot_number = Column(String(50))  # DOT number
    
    # Status
    is_verified = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    
    # Relationships
    users = relationship("User", back_populates="company")
    posted_loads = relationship("Load", back_populates="shipper_company", foreign_keys="Load.shipper_company_id")
    claimed_loads = relationship("Load", back_populates="trucking_company", foreign_keys="Load.trucking_company_id")
    vehicles = relationship("Vehicle", back_populates="company")


class User(Base):
    """User account"""
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    
    # Profile
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    phone = Column(String(50))
    
    # Role and company
    role = Column(SQLEnum(UserRole), nullable=False)
    company_id = Column(Integer, ForeignKey("companies.id"))
    
    # Status
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    last_login = Column(DateTime)
    
    # Relationships
    company = relationship("Company", back_populates="users")
    
    # Driver-specific
    assigned_vehicle_id = Column(Integer, ForeignKey("vehicles.id"))
    assigned_vehicle = relationship("Vehicle", back_populates="assigned_driver")
    driver_loads = relationship("Load", back_populates="driver", foreign_keys="Load.driver_id")
    
    # Location tracking (for drivers)
    current_lat = Column(Float)
    current_lng = Column(Float)
    location_updated_at = Column(DateTime)
    
    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}"


# ============ Vehicles ============

class Vehicle(Base):
    """Truck/vehicle in a fleet"""
    __tablename__ = "vehicles"
    
    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=False)
    
    # Vehicle info
    name = Column(String(100))  # e.g., "Truck #42"
    vin = Column(String(50))
    make = Column(String(50))
    model = Column(String(50))
    year = Column(Integer)
    
    # Specs
    truck_class = Column(Integer)  # 3, 4, 5
    max_payload_lbs = Column(Integer, nullable=False)
    trailer_type = Column(SQLEnum(TrailerType))
    trailer_length_ft = Column(Float)
    
    # Fuel
    fuel_type = Column(SQLEnum(FuelType), default=FuelType.DIESEL)
    mpg_loaded = Column(Float)
    mpg_empty = Column(Float)
    tank_capacity_gallons = Column(Float)
    
    # Operating costs
    cost_per_mile = Column(Float)  # Insurance, maintenance, etc.
    
    is_active = Column(Boolean, default=True)
    
    # Relationships
    company = relationship("Company", back_populates="vehicles")
    assigned_driver = relationship("User", back_populates="assigned_vehicle", uselist=False)


# ============ Loads ============

class Load(Base):
    """A freight load"""
    __tablename__ = "loads"
    
    id = Column(Integer, primary_key=True, index=True)
    reference_number = Column(String(50), unique=True, index=True)  # Platform-generated
    
    # Who's involved
    shipper_company_id = Column(Integer, ForeignKey("companies.id"), nullable=False)
    trucking_company_id = Column(Integer, ForeignKey("companies.id"))  # Set when claimed
    driver_id = Column(Integer, ForeignKey("users.id"))  # Set when assigned
    
    # Origin
    origin_company_name = Column(String(255))
    origin_address = Column(String(255), nullable=False)
    origin_city = Column(String(100), nullable=False)
    origin_state = Column(String(50), nullable=False)
    origin_zip = Column(String(20))
    origin_lat = Column(Float)
    origin_lng = Column(Float)
    origin_contact_name = Column(String(100))
    origin_contact_phone = Column(String(50))
    
    # Destination
    dest_company_name = Column(String(255))
    dest_address = Column(String(255), nullable=False)
    dest_city = Column(String(100), nullable=False)
    dest_state = Column(String(50), nullable=False)
    dest_zip = Column(String(20))
    dest_lat = Column(Float)
    dest_lng = Column(Float)
    dest_contact_name = Column(String(100))
    dest_contact_phone = Column(String(50))
    
    # Schedule
    pickup_date = Column(DateTime, nullable=False)
    pickup_window_start = Column(DateTime)
    pickup_window_end = Column(DateTime)
    delivery_date = Column(DateTime)
    delivery_window_start = Column(DateTime)
    delivery_window_end = Column(DateTime)
    
    # Freight details
    description = Column(Text)
    weight_lbs = Column(Integer, nullable=False)
    piece_count = Column(Integer)
    dimensions = Column(String(100))  # e.g., "48x40x48"
    commodity_type = Column(String(100))
    
    # Requirements
    trailer_type_required = Column(SQLEnum(TrailerType))
    requires_tarping = Column(Boolean, default=False)
    requires_chains = Column(Boolean, default=False)
    hazmat = Column(Boolean, default=False)
    special_instructions = Column(Text)
    
    # Pricing
    rate_offered = Column(Float, nullable=False)  # What shipper is paying
    rate_agreed = Column(Float)  # Final agreed rate
    platform_fee = Column(Float)  # Our cut
    
    # Calculated fields
    distance_miles = Column(Float)
    rate_per_mile = Column(Float)
    
    # Status
    status = Column(SQLEnum(LoadStatus), default=LoadStatus.DRAFT)
    
    # Timestamps
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    posted_at = Column(DateTime)
    claimed_at = Column(DateTime)
    assigned_at = Column(DateTime)
    picked_up_at = Column(DateTime)
    delivered_at = Column(DateTime)
    completed_at = Column(DateTime)
    
    # Relationships
    shipper_company = relationship("Company", back_populates="posted_loads", foreign_keys=[shipper_company_id])
    trucking_company = relationship("Company", back_populates="claimed_loads", foreign_keys=[trucking_company_id])
    driver = relationship("User", back_populates="driver_loads", foreign_keys=[driver_id])
    status_updates = relationship("LoadStatusUpdate", back_populates="load")
    messages = relationship("Message", back_populates="load")


class LoadStatusUpdate(Base):
    """Tracking status updates for a load"""
    __tablename__ = "load_status_updates"
    
    id = Column(Integer, primary_key=True, index=True)
    load_id = Column(Integer, ForeignKey("loads.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    status = Column(SQLEnum(LoadStatus), nullable=False)
    notes = Column(Text)
    lat = Column(Float)
    lng = Column(Float)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    
    # Relationships
    load = relationship("Load", back_populates="status_updates")


# ============ Messaging ============

class Message(Base):
    """Messages between users about a load"""
    __tablename__ = "messages"
    
    id = Column(Integer, primary_key=True, index=True)
    load_id = Column(Integer, ForeignKey("loads.id"), nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    content = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    
    # Relationships
    load = relationship("Load", back_populates="messages")


# ============ Fuel Prices (from previous) ============

class FuelPrice(Base):
    """Cached fuel prices"""
    __tablename__ = "fuel_prices"
    
    id = Column(Integer, primary_key=True, index=True)
    state = Column(String(10), nullable=False, index=True)
    city = Column(String(100))
    fuel_type = Column(SQLEnum(FuelType), nullable=False)
    price_per_gallon = Column(Float, nullable=False)
    source = Column(String(50), default="manual")
    fetched_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    expires_at = Column(DateTime)


# ============ Market Data ============

class MarketZone(Base):
    """Market data for load matching algorithm"""
    __tablename__ = "market_zones"
    
    id = Column(Integer, primary_key=True, index=True)
    state = Column(String(10), nullable=False)
    city = Column(String(100))
    
    avg_loads_per_day = Column(Float, default=0)
    avg_rate_per_mile = Column(Float, default=0)
    demand_score = Column(Float, default=0.5)
    
    last_calculated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
