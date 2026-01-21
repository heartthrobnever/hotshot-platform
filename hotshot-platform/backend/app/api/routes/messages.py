from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone

from app.database import get_db
from app.api.dependencies import get_current_user
from app.models import User, Load, Message
from app.schemas import MessageCreate, MessageResponse

router = APIRouter(prefix="/messages", tags=["messages"])


@router.post("/", response_model=MessageResponse)
def send_message(
    message: MessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Send a message on a load.
    Only parties involved in the load can message.
    """
    load = db.query(Load).filter(Load.id == message.load_id).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    # Check if user is involved in this load
    is_involved = (
        load.shipper_company_id == current_user.company_id or
        load.trucking_company_id == current_user.company_id or
        load.driver_id == current_user.id
    )
    
    if not is_involved:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not involved in this load"
        )
    
    db_message = Message(
        load_id=message.load_id,
        sender_id=current_user.id,
        content=message.content
    )
    
    db.add(db_message)
    db.commit()
    db.refresh(db_message)
    
    # TODO: Send notification to other parties
    
    return db_message


@router.get("/load/{load_id}", response_model=List[MessageResponse])
def get_load_messages(
    load_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get all messages for a load.
    """
    load = db.query(Load).filter(Load.id == load_id).first()
    
    if not load:
        raise HTTPException(status_code=404, detail="Load not found")
    
    # Check access
    is_involved = (
        load.shipper_company_id == current_user.company_id or
        load.trucking_company_id == current_user.company_id or
        load.driver_id == current_user.id
    )
    
    if not is_involved:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not involved in this load"
        )
    
    messages = db.query(Message).filter(
        Message.load_id == load_id
    ).order_by(Message.created_at).all()
    
    # Mark as read
    for msg in messages:
        if msg.sender_id != current_user.id:
            msg.is_read = True
    db.commit()
    
    return messages


@router.get("/unread", response_model=List[MessageResponse])
def get_unread_messages(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get all unread messages for the current user.
    """
    # Get loads user is involved in
    from sqlalchemy import or_
    
    loads = db.query(Load).filter(
        or_(
            Load.shipper_company_id == current_user.company_id,
            Load.trucking_company_id == current_user.company_id,
            Load.driver_id == current_user.id
        )
    ).all()
    
    load_ids = [load.id for load in loads]
    
    if not load_ids:
        return []
    
    # Get unread messages not from current user
    messages = db.query(Message).filter(
        Message.load_id.in_(load_ids),
        Message.sender_id != current_user.id,
        Message.is_read == False
    ).order_by(Message.created_at.desc()).all()
    
    return messages
