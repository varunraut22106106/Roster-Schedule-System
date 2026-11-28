
from datetime import datetime, timezone,date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.core.dependencies import get_current_user

from app.models.roster import (
    RosterGeneration,
    RosterConflict,
    RosterConflictHistory,
)
from app.models.enums import ConflictStatus, ConflictType

from app.schemas.roster_schema import (
    RosterConflictResponse,
    RosterConflictHistoryResponse,
    ConflictResolutionRequest,
)


router = APIRouter(
    prefix="/rosters",
    tags=["Roster Conflict Management"],
)


def require_operations_manager(current_user):
    if current_user.role.value != "operations_manager":
        raise HTTPException(
            status_code=403,
            detail="Only Operations Managers can manage roster conflicts",
        )

    if not current_user.employee_id:
        raise HTTPException(
            status_code=400,
            detail="Operations Manager account is not linked to an employee",
        )


def get_generation_or_404(db: Session, generation_id: UUID):
    generation = (
        db.query(RosterGeneration)
        .filter(
            RosterGeneration.generation_id == generation_id
        )
        .first()
    )

    if not generation:
        raise HTTPException(
            status_code=404,
            detail="Roster generation not found",
        )

    return generation


def get_conflict_or_404(
    db: Session,
    generation_id: UUID,
    conflict_id: UUID,
):
    conflict = (
        db.query(RosterConflict)
        .filter(
            RosterConflict.conflict_id == conflict_id,
            RosterConflict.generation_id == generation_id,
        )
        .first()
    )

    if not conflict:
        raise HTTPException(
            status_code=404,
            detail="Conflict not found in this roster generation",
        )

    return conflict


# --------------------------------------------------
# 1. LIST CONFLICTS
# --------------------------------------------------

@router.get(
    "/generations/{generation_id}/conflicts",
    response_model=list[RosterConflictResponse],
)
def get_generation_conflicts(
    generation_id: UUID,
    status: ConflictStatus | None = None,
    conflict_type: ConflictType | None = None,
    employee_id: UUID | None = None,
    process_id: UUID | None = None,
    conflict_date: date | None = None,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    require_operations_manager(current_user)
    get_generation_or_404(db, generation_id)

    query = db.query(RosterConflict).filter(
        RosterConflict.generation_id == generation_id
    )

    if status is not None:
        query = query.filter(RosterConflict.status == status)

    if conflict_type is not None:
        query = query.filter(
            RosterConflict.conflict_type == conflict_type
        )

    if employee_id is not None:
        query = query.filter(
            RosterConflict.employee_id == employee_id
        )

    if process_id is not None:
        query = query.filter(
            RosterConflict.process_id == process_id
        )

    if conflict_date is not None:
        query = query.filter(
            RosterConflict.conflict_date == conflict_date
        )

    return (
        query
        .order_by(
            RosterConflict.conflict_date.asc().nullslast(),
            RosterConflict.created_at.desc(),
        )
        .offset(skip)
        .limit(limit)
        .all()
    )
    
# --------------------------------------------------
# 5. CONFLICT SUMMARY
# --------------------------------------------------

@router.get(
    "/generations/{generation_id}/conflicts/summary"
)
def get_conflict_summary(
    generation_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    require_operations_manager(current_user)

    get_generation_or_404(db, generation_id)

    conflicts = (
        db.query(RosterConflict)
        .filter(
            RosterConflict.generation_id == generation_id
        )
        .all()
    )

    summary = {
        "generation_id": str(generation_id),
        "total_conflicts": len(conflicts),
        "open": 0,
        "resolved": 0,
        "ignored": 0,
        "by_type": {},
    }

    for conflict in conflicts:
        status_value = conflict.status.value
        type_value = conflict.conflict_type.value

        if status_value == ConflictStatus.OPEN.value:
            summary["open"] += 1
        elif status_value == ConflictStatus.RESOLVED.value:
            summary["resolved"] += 1
        elif status_value == ConflictStatus.IGNORED.value:
            summary["ignored"] += 1

        summary["by_type"][type_value] = (
            summary["by_type"].get(type_value, 0) + 1
        )

    summary["unresolved_for_publication"] = (
        summary["open"] + summary["ignored"]
    )

    summary["can_publish"] = (
        summary["unresolved_for_publication"] == 0
    )

    return summary

# --------------------------------------------------
# 2. GET SINGLE CONFLICT
# --------------------------------------------------

@router.get(
    "/generations/{generation_id}/conflicts/{conflict_id}",
    response_model=RosterConflictResponse,
)
def get_conflict_details(
    generation_id: UUID,
    conflict_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    require_operations_manager(current_user)

    get_generation_or_404(db, generation_id)

    return get_conflict_or_404(
        db,
        generation_id,
        conflict_id,
    )


# --------------------------------------------------
# 3. RESOLVE OR IGNORE CONFLICT
# --------------------------------------------------

@router.patch(
    "/generations/{generation_id}/conflicts/{conflict_id}",
    response_model=RosterConflictResponse,
)
def update_conflict_status(
    generation_id: UUID,
    conflict_id: UUID,
    payload: ConflictResolutionRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    require_operations_manager(current_user)

    get_generation_or_404(db, generation_id)

    conflict = get_conflict_or_404(
        db,
        generation_id,
        conflict_id,
    )

    new_status = payload.status
    old_status = conflict.status

    allowed_statuses = {
        ConflictStatus.OPEN,
        ConflictStatus.RESOLVED,
        ConflictStatus.IGNORED,
    }

    if new_status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid conflict status",
        )

    if new_status == ConflictStatus.IGNORED and not (
        payload.notes and payload.notes.strip()
    ):
        raise HTTPException(
            status_code=400,
            detail="An explanation is required when ignoring a conflict",
        )

    if new_status == ConflictStatus.RESOLVED and not (
        payload.notes and payload.notes.strip()
    ):
        raise HTTPException(
            status_code=400,
            detail="Resolution notes are required when resolving a conflict",
        )

    if old_status == new_status:
        if payload.notes is not None:
            conflict.resolution_notes = payload.notes.strip() or None

        db.commit()
        db.refresh(conflict)
        return conflict

    try:
        conflict.status = new_status

        if new_status == ConflictStatus.RESOLVED:
            conflict.resolution_notes = payload.notes.strip()
            conflict.resolved_by = current_user.employee_id
            conflict.resolved_at = datetime.now(timezone.utc)

        elif new_status == ConflictStatus.IGNORED:
            conflict.resolution_notes = payload.notes.strip()
            conflict.resolved_by = None
            conflict.resolved_at = None

        else:
            # Reopening a conflict
            conflict.resolution_notes = payload.notes
            conflict.resolved_by = None
            conflict.resolved_at = None

        history = RosterConflictHistory(
            conflict_id=conflict.conflict_id,
            previous_status=old_status,
            new_status=new_status,
            changed_by=current_user.employee_id,
            notes=payload.notes,
        )

        db.add(history)
        db.commit()
        db.refresh(conflict)

        return conflict

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# 4. GET CONFLICT HISTORY
# --------------------------------------------------

@router.get(
    "/generations/{generation_id}/conflicts/{conflict_id}/history",
    response_model=list[RosterConflictHistoryResponse],
)
def get_conflict_history(
    generation_id: UUID,
    conflict_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    require_operations_manager(current_user)

    get_generation_or_404(db, generation_id)

    get_conflict_or_404(
        db,
        generation_id,
        conflict_id,
    )

    return (
        db.query(RosterConflictHistory)
        .filter(
            RosterConflictHistory.conflict_id == conflict_id
        )
        .order_by(
            RosterConflictHistory.changed_at.desc()
        )
        .all()
    )


