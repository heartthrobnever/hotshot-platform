from enum import Enum
from functools import wraps
from fastapi import HTTPException, status


class UserRole(str, Enum):
    ADMIN = "admin"
    SHIPPER = "shipper"
    DISPATCHER = "dispatcher"
    DRIVER = "driver"


# Define what each role can do
ROLE_PERMISSIONS = {
    UserRole.ADMIN: {
        "manage_users",
        "manage_companies",
        "manage_loads",
        "view_all_loads",
        "view_analytics",
        "manage_platform",
    },
    UserRole.SHIPPER: {
        "create_load",
        "edit_own_loads",
        "cancel_own_loads",
        "view_own_loads",
        "view_bids",
        "accept_bid",
        "message_dispatcher",
        "rate_dispatcher",
        "view_tracking",
    },
    UserRole.DISPATCHER: {
        "view_available_loads",
        "bid_on_load",
        "claim_load",
        "assign_driver",
        "manage_own_drivers",
        "message_shipper",
        "message_driver",
        "view_tracking",
        "manage_fleet",
    },
    UserRole.DRIVER: {
        "view_assigned_loads",
        "accept_assignment",
        "decline_assignment",
        "update_load_status",
        "update_location",
        "message_dispatcher",
        "upload_documents",
    },
}


def has_permission(role: UserRole, permission: str) -> bool:
    """Check if a role has a specific permission."""
    return permission in ROLE_PERMISSIONS.get(role, set())


def require_role(*allowed_roles: UserRole):
    """Decorator to require specific roles for an endpoint."""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, current_user=None, **kwargs):
            if current_user is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Not authenticated"
                )
            
            if current_user.role not in allowed_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Role '{current_user.role}' not authorized for this action"
                )
            
            return await func(*args, current_user=current_user, **kwargs)
        return wrapper
    return decorator


def require_permission(permission: str):
    """Decorator to require a specific permission."""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, current_user=None, **kwargs):
            if current_user is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Not authenticated"
                )
            
            if not has_permission(current_user.role, permission):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Permission '{permission}' required"
                )
            
            return await func(*args, current_user=current_user, **kwargs)
        return wrapper
    return decorator
