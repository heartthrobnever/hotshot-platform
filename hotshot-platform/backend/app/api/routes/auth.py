from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime, timezone

from app.database import get_db
from app.core.security import (
    verify_password, 
    get_password_hash, 
    create_tokens,
    decode_token
)
from app.models import User, Company, UserRole
from app.schemas import (
    Token, TokenRefresh, LoginRequest, RegisterRequest,
    UserResponse
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse)
def register(request: RegisterRequest, db: Session = Depends(get_db)):
    """
    Register a new user.
    
    - Shippers and Dispatchers must provide a company_name
    - Drivers are added to a company by a dispatcher later
    """
    # Check if email exists
    if db.query(User).filter(User.email == request.email).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    company_id = None
    
    # Shippers and Dispatchers need a company
    if request.role in [UserRole.SHIPPER, UserRole.DISPATCHER]:
        if not request.company_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Company name required for shippers and dispatchers"
            )
        
        # Create company
        company_type = "shipper" if request.role == UserRole.SHIPPER else "trucking"
        company = Company(
            name=request.company_name,
            company_type=company_type
        )
        db.add(company)
        db.flush()  # Get the ID
        company_id = company.id
    
    # Create user
    user = User(
        email=request.email,
        hashed_password=get_password_hash(request.password),
        first_name=request.first_name,
        last_name=request.last_name,
        phone=request.phone,
        role=request.role,
        company_id=company_id
    )
    
    db.add(user)
    db.commit()
    db.refresh(user)
    
    return user


@router.post("/login", response_model=Token)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    """Login and get access tokens."""
    user = db.query(User).filter(User.email == request.email).first()
    
    if not user or not verify_password(request.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )
    
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is inactive"
        )
    
    # Update last login
    user.last_login = datetime.now(timezone.utc)
    db.commit()
    
    return create_tokens(user.id, user.email, user.role.value)


@router.post("/refresh", response_model=Token)
def refresh_token(request: TokenRefresh, db: Session = Depends(get_db)):
    """Get new tokens using refresh token."""
    payload = decode_token(request.refresh_token)
    
    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type"
        )
    
    user_id = payload.get("sub")
    user = db.query(User).filter(User.id == int(user_id)).first()
    
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user"
        )
    
    return create_tokens(user.id, user.email, user.role.value)
