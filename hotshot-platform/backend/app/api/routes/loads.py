from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_
from datetime import datetime, timezone
from typing import List
import uuid

from app.database import get_db
from app.api.dependencies import (
    get_current_user,
    get_current_shipper,
    get_current_dispatcher,
    get_current_driver
)
from app.models import User, Load, LoadStatus, LoadStatusUpdate, Company, Vehicle
from app.schemas import (
    LoadCreate, LoadUpdate, LoadResponse, LoadWithDetails,
    ClaimLoadRequest, AssignDriverRequest, UpdateLoadStatusRequest,
    LoadSearchParams, ScoredLoad
)
from app.core.config import settings

router = APIRouter(prefix="/loads", tags=["loads"])


def generate_reference_number() -> str:
    """Generate a unique load reference number."""
    return f"HS-{uuid.uuid4().hex[:8].upper()}"


# ============ Shipper Endpoints ============

@router.post("/", response_model=LoadResponse)
def create_load(
    load: LoadCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_shipper)
):
    """
    Create a new load (Shipper only).
    """
    if not current_user.company_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User must belong to a company"
        )
    
    # Calculate distance (would use geocoding in production)
    # For now, just placeholder
    distance_miles = None
    rate_per_mile = None
    
    db_load = Load(
        reference_number=generate_reference_number(),
        shipper_company_id=current_user.company_id,
        status=LoadStatus.DRAFT,
        distance_miles=distance_miles,
        rate_per_mile=rate_per_mile,
        **load.model_dump()
    )
    
    db.add(db_load)
    db.commit()
    db.refresh(db_load)
    
    return db_load


@router.post("/{load_id}/post", response_model=LoadResponse)
def post_load(
    load_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_shipper)
):
    """
    Post a draft load to make it available (Shipper only).
    """
    load = db.query(Load).filter(
        Load.id == load_id,
        Load.shipper_company_id == current_user.company_id
    ).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    if load.status != LoadStatus.DRAFT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Load cannot be posted from status '{load.status.value}'"
        )
    
    load.status = LoadStatus.POSTED
    load.posted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(load)
    
    return load


@router.get("/my-loads", response_model=List[LoadResponse])
def get_my_loads(
    status: LoadStatus = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_shipper)
):
    """
    Get shipper's own loads.
    """
    query = db.query(Load).filter(Load.shipper_company_id == current_user.company_id)
    
    if status:
        query = query.filter(Load.status == status)
    
    return query.order_by(Load.created_at.desc()).all()


# ============ Dispatcher Endpoints ============

@router.get("/available", response_model=List[LoadResponse])
def get_available_loads(
    origin_state: str = None,
    dest_state: str = None,
    min_rate: float = None,
    trailer_type: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Get available loads for dispatchers to claim.
    """
    query = db.query(Load).filter(Load.status == LoadStatus.POSTED)
    
    if origin_state:
        query = query.filter(Load.origin_state == origin_state.upper())
    if dest_state:
        query = query.filter(Load.dest_state == dest_state.upper())
    if min_rate:
        query = query.filter(Load.rate_offered >= min_rate)
    if trailer_type:
        query = query.filter(Load.trailer_type_required == trailer_type)
    
    return query.order_by(Load.posted_at.desc()).all()


@router.post("/claim", response_model=LoadResponse)
def claim_load(
    request: ClaimLoadRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Claim a load for your trucking company (Dispatcher only).
    """
    if not current_user.company_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User must belong to a company"
        )
    
    load = db.query(Load).filter(Load.id == request.load_id).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    if load.status != LoadStatus.POSTED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Load is not available for claiming"
        )
    
    # Claim the load
    load.trucking_company_id = current_user.company_id
    load.status = LoadStatus.CLAIMED
    load.claimed_at = datetime.now(timezone.utc)
    
    # If offering a different rate
    if request.offered_rate:
        load.rate_agreed = request.offered_rate
    else:
        load.rate_agreed = load.rate_offered
    
    # Calculate platform fee
    load.platform_fee = load.rate_agreed * (settings.PLATFORM_FEE_PERCENT / 100)
    
    db.commit()
    db.refresh(load)
    
    return load


@router.post("/assign", response_model=LoadResponse)
def assign_driver(
    request: AssignDriverRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Assign a driver to a claimed load (Dispatcher only).
    """
    load = db.query(Load).filter(
        Load.id == request.load_id,
        Load.trucking_company_id == current_user.company_id
    ).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    if load.status != LoadStatus.CLAIMED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Load must be claimed before assigning driver"
        )
    
    # Verify driver belongs to same company
    driver = db.query(User).filter(
        User.id == request.driver_id,
        User.company_id == current_user.company_id,
        User.role == "driver"
    ).first()
    
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Driver not found or not in your company"
        )
    
    load.driver_id = driver.id
    load.status = LoadStatus.ASSIGNED
    load.assigned_at = datetime.now(timezone.utc)
    
    db.commit()
    db.refresh(load)
    
    # TODO: Send notification to driver
    
    return load


@router.get("/company-loads", response_model=List[LoadResponse])
def get_company_loads(
    status: LoadStatus = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Get all loads for the dispatcher's trucking company.
    """
    query = db.query(Load).filter(
        Load.trucking_company_id == current_user.company_id
    )
    
    if status:
        query = query.filter(Load.status == status)
    
    return query.order_by(Load.claimed_at.desc()).all()


# ============ Driver Endpoints ============

@router.get("/assigned", response_model=List[LoadResponse])
def get_assigned_loads(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver)
):
    """
    Get loads assigned to this driver.
    """
    return db.query(Load).filter(
        Load.driver_id == current_user.id,
        Load.status.in_([
            LoadStatus.ASSIGNED,
            LoadStatus.ACCEPTED,
            LoadStatus.PICKED_UP,
            LoadStatus.IN_TRANSIT
        ])
    ).order_by(Load.pickup_date).all()


@router.post("/accept/{load_id}", response_model=LoadResponse)
def accept_load(
    load_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver)
):
    """
    Driver accepts an assigned load.
    """
    load = db.query(Load).filter(
        Load.id == load_id,
        Load.driver_id == current_user.id
    ).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    if load.status != LoadStatus.ASSIGNED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Load is not in assigned status"
        )
    
    load.status = LoadStatus.ACCEPTED
    db.commit()
    db.refresh(load)
    
    return load


@router.post("/update-status", response_model=LoadResponse)
def update_load_status(
    request: UpdateLoadStatusRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver)
):
    """
    Driver updates load status (picked up, in transit, delivered).
    """
    load = db.query(Load).filter(
        Load.id == request.load_id,
        Load.driver_id == current_user.id
    ).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    # Validate status transitions
    valid_transitions = {
        LoadStatus.ACCEPTED: [LoadStatus.PICKED_UP],
        LoadStatus.PICKED_UP: [LoadStatus.IN_TRANSIT],
        LoadStatus.IN_TRANSIT: [LoadStatus.DELIVERED],
    }
    
    if request.status not in valid_transitions.get(load.status, []):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot transition from '{load.status.value}' to '{request.status.value}'"
        )
    
    # Update status
    load.status = request.status
    
    # Set timestamps
    now = datetime.now(timezone.utc)
    if request.status == LoadStatus.PICKED_UP:
        load.picked_up_at = now
    elif request.status == LoadStatus.DELIVERED:
        load.delivered_at = now
    
    # Create status update record
    status_update = LoadStatusUpdate(
        load_id=load.id,
        user_id=current_user.id,
        status=request.status,
        notes=request.notes,
        lat=request.lat,
        lng=request.lng
    )
    db.add(status_update)
    
    db.commit()
    db.refresh(load)
    
    # TODO: Send notifications to shipper and dispatcher
    
    return load


# ============ Shared Endpoints ============

@router.get("/{load_id}", response_model=LoadWithDetails)
def get_load(
    load_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get load details. Access depends on role and relationship to load.
    """
    load = db.query(Load).filter(Load.id == load_id).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    # Check access
    has_access = False
    
    if current_user.role.value == "admin":
        has_access = True
    elif current_user.role.value == "shipper":
        has_access = load.shipper_company_id == current_user.company_id
    elif current_user.role.value == "dispatcher":
        has_access = (
            load.status == LoadStatus.POSTED or  # Can see available loads
            load.trucking_company_id == current_user.company_id
        )
    elif current_user.role.value == "driver":
        has_access = load.driver_id == current_user.id
    
    if not has_access:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return load
