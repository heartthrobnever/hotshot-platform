from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone

from app.database import get_db
from app.api.dependencies import (
    get_current_user,
    get_current_dispatcher,
    get_current_driver
)
from app.models import User, Company, UserRole
from app.schemas import UserResponse, UserProfile, LocationUpdate
from app.core.security import get_password_hash

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserProfile)
def get_current_user_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get current user's profile with company info."""
    return current_user


@router.get("/drivers", response_model=List[UserResponse])
def get_company_drivers(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Get all drivers in dispatcher's company.
    """
    if not current_user.company_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User must belong to a company"
        )
    
    drivers = db.query(User).filter(
        User.company_id == current_user.company_id,
        User.role == UserRole.DRIVER,
        User.is_active == True
    ).all()
    
    return drivers


@router.post("/drivers", response_model=UserResponse)
def add_driver(
    email: str,
    first_name: str,
    last_name: str,
    phone: str = None,
    password: str = "changeme123",  # Temporary password
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Add a driver to the dispatcher's company.
    """
    if not current_user.company_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User must belong to a company"
        )
    
    # Check if email exists
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    driver = User(
        email=email,
        hashed_password=get_password_hash(password),
        first_name=first_name,
        last_name=last_name,
        phone=phone,
        role=UserRole.DRIVER,
        company_id=current_user.company_id
    )
    
    db.add(driver)
    db.commit()
    db.refresh(driver)
    
    # TODO: Send email to driver with login credentials
    
    return driver


@router.post("/location", response_model=dict)
def update_location(
    location: LocationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver)
):
    """
    Update driver's current location.
    """
    current_user.current_lat = location.lat
    current_user.current_lng = location.lng
    current_user.location_updated_at = datetime.now(timezone.utc)
    
    db.commit()
    
    return {"status": "ok", "lat": location.lat, "lng": location.lng}


@router.get("/drivers/{driver_id}/location")
def get_driver_location(
    driver_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_dispatcher)
):
    """
    Get a driver's last known location (Dispatcher only).
    """
    driver = db.query(User).filter(
        User.id == driver_id,
        User.company_id == current_user.company_id,
        User.role == UserRole.DRIVER
    ).first()
    
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    
    return {
        "driver_id": driver.id,
        "name": driver.full_name,
        "lat": driver.current_lat,
        "lng": driver.current_lng,
        "updated_at": driver.location_updated_at
    }
