from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


# ============ Enums ============

class UserRole(str, Enum):
    ADMIN = "admin"
    SHIPPER = "shipper"
    DISPATCHER = "dispatcher"
    DRIVER = "driver"


class LoadStatus(str, Enum):
    DRAFT = "draft"
    POSTED = "posted"
    CLAIMED = "claimed"
    ASSIGNED = "assigned"
    ACCEPTED = "accepted"
    PICKED_UP = "picked_up"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class TrailerType(str, Enum):
    FLATBED = "flatbed"
    GOOSENECK = "gooseneck"
    LOWBOY = "lowboy"
    STEP_DECK = "step_deck"
    ENCLOSED = "enclosed"
    REEFER = "reefer"


class FuelType(str, Enum):
    DIESEL = "diesel"
    REGULAR = "regular"
    MIDGRADE = "midgrade"
    PREMIUM = "premium"


# ============ Auth Schemas ============

class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class TokenRefresh(BaseModel):
    refresh_token: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    first_name: str = Field(..., min_length=1)
    last_name: str = Field(..., min_length=1)
    phone: Optional[str] = None
    role: UserRole
    company_name: Optional[str] = None  # Required for shippers/dispatchers


# ============ User Schemas ============

class UserBase(BaseModel):
    email: EmailStr
    first_name: str
    last_name: str
    phone: Optional[str] = None
    role: UserRole


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int
    company_id: Optional[int] = None
    is_active: bool
    is_verified: bool
    created_at: datetime
    
    class Config:
        from_attributes = True


class UserProfile(UserResponse):
    company: Optional["CompanyResponse"] = None
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None


# ============ Company Schemas ============

class CompanyBase(BaseModel):
    name: str
    company_type: str  # "shipper" or "trucking"
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    zip_code: Optional[str] = None


class CompanyCreate(CompanyBase):
    mc_number: Optional[str] = None
    dot_number: Optional[str] = None


class CompanyResponse(CompanyBase):
    id: int
    mc_number: Optional[str] = None
    dot_number: Optional[str] = None
    is_verified: bool
    is_active: bool
    created_at: datetime
    
    class Config:
        from_attributes = True


# ============ Vehicle Schemas ============

class VehicleBase(BaseModel):
    name: Optional[str] = None
    make: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = None
    truck_class: Optional[int] = None
    max_payload_lbs: int
    trailer_type: Optional[TrailerType] = None
    trailer_length_ft: Optional[float] = None
    fuel_type: FuelType = FuelType.DIESEL
    mpg_loaded: Optional[float] = None
    mpg_empty: Optional[float] = None
    cost_per_mile: Optional[float] = None


class VehicleCreate(VehicleBase):
    pass


class VehicleResponse(VehicleBase):
    id: int
    company_id: int
    is_active: bool
    
    class Config:
        from_attributes = True


# ============ Load Schemas ============

class LoadBase(BaseModel):
    # Origin
    origin_company_name: Optional[str] = None
    origin_address: str
    origin_city: str
    origin_state: str
    origin_zip: Optional[str] = None
    origin_contact_name: Optional[str] = None
    origin_contact_phone: Optional[str] = None
    
    # Destination
    dest_company_name: Optional[str] = None
    dest_address: str
    dest_city: str
    dest_state: str
    dest_zip: Optional[str] = None
    dest_contact_name: Optional[str] = None
    dest_contact_phone: Optional[str] = None
    
    # Schedule
    pickup_date: datetime
    pickup_window_start: Optional[datetime] = None
    pickup_window_end: Optional[datetime] = None
    delivery_date: Optional[datetime] = None
    
    # Freight
    description: Optional[str] = None
    weight_lbs: int
    piece_count: Optional[int] = None
    commodity_type: Optional[str] = None
    
    # Requirements
    trailer_type_required: Optional[TrailerType] = None
    requires_tarping: bool = False
    requires_chains: bool = False
    hazmat: bool = False
    special_instructions: Optional[str] = None
    
    # Pricing
    rate_offered: float


class LoadCreate(LoadBase):
    pass


class LoadUpdate(BaseModel):
    """For updating load details"""
    description: Optional[str] = None
    rate_offered: Optional[float] = None
    pickup_date: Optional[datetime] = None
    delivery_date: Optional[datetime] = None
    special_instructions: Optional[str] = None


class LoadResponse(LoadBase):
    id: int
    reference_number: str
    shipper_company_id: int
    trucking_company_id: Optional[int] = None
    driver_id: Optional[int] = None
    
    origin_lat: Optional[float] = None
    origin_lng: Optional[float] = None
    dest_lat: Optional[float] = None
    dest_lng: Optional[float] = None
    
    status: LoadStatus
    distance_miles: Optional[float] = None
    rate_per_mile: Optional[float] = None
    rate_agreed: Optional[float] = None
    platform_fee: Optional[float] = None
    
    created_at: datetime
    posted_at: Optional[datetime] = None
    claimed_at: Optional[datetime] = None
    picked_up_at: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


class LoadWithDetails(LoadResponse):
    """Load with related company/driver info"""
    shipper_company: Optional[CompanyResponse] = None
    trucking_company: Optional[CompanyResponse] = None
    driver: Optional[UserResponse] = None


# ============ Load Search & Scoring ============

class LoadSearchParams(BaseModel):
    """Search parameters for dispatchers finding loads"""
    current_lat: float
    current_lng: float
    vehicle_id: int
    
    max_radius_miles: Optional[int] = 500
    min_rate_per_mile: Optional[float] = None
    trailer_type: Optional[TrailerType] = None
    max_weight_lbs: Optional[int] = None
    dest_state: Optional[str] = None
    pickup_date_start: Optional[datetime] = None
    pickup_date_end: Optional[datetime] = None
    
    sort_by: str = "score"  # score, rate_per_mile, distance
    limit: int = 50


class ScoredLoad(BaseModel):
    """Load with profitability scoring"""
    load: LoadResponse
    
    deadhead_miles: float
    haul_miles: float
    total_miles: float
    
    fuel_cost: float
    operating_cost: float
    gross_profit: float
    profit_per_mile: float
    
    return_load_score: float
    composite_score: float


# ============ Load Actions ============

class ClaimLoadRequest(BaseModel):
    """Dispatcher claiming a load"""
    load_id: int
    offered_rate: Optional[float] = None  # If negotiating


class AssignDriverRequest(BaseModel):
    """Dispatcher assigning a driver"""
    load_id: int
    driver_id: int


class UpdateLoadStatusRequest(BaseModel):
    """Driver updating load status"""
    load_id: int
    status: LoadStatus
    notes: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


# ============ Messaging ============

class MessageCreate(BaseModel):
    load_id: int
    content: str


class MessageResponse(BaseModel):
    id: int
    load_id: int
    sender_id: int
    content: str
    is_read: bool
    created_at: datetime
    
    class Config:
        from_attributes = True


# ============ Driver Location ============

class LocationUpdate(BaseModel):
    lat: float
    lng: float


# Forward reference updates
UserProfile.model_rebuild()
LoadWithDetails.model_rebuild()
