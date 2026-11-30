
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database.session import get_db
from app.core.permissions import require_operations_manager
from app.schemas.roster_schema import (
    RosterCreate,
    RosterResponse,
    PublishRosterRequest,
    ConflictResolutionRequest,
    RosterConflictResponse,
    RosterGenerationResponse,
    RosterGenerationDetailResponse,
    RosterAssignmentDetailResponse,
    RosterEmployeeDayDetailResponse,
    RosterEditHistoryResponse,
    RosterAssignmentCreate,
    RosterAssignmentUpdate,
    RosterAssignmentResponse,
)
from app.models.enums import (
    RosterStatus,
    RosterPeriodStatus,
    ConflictStatus
)
from app.services import roster_service as service
from app.models.roster import Roster
from app.services.roster_generation_service import generate_roster_preview,generate_and_persist_roster
from app.core.dependencies import get_current_user
from datetime import date
from app.models.enums import DayStatus
from app.models.roster import (
    Roster,
    RosterGeneration,
    RosterAssignment,
)
from app.services.roster_edit_service import (
    create_manual_assignment,
    update_manual_assignment,
    delete_manual_assignment,
)
from app.services import notification_service
from app.models.roster import RosterEmployeeDay
from app.models.enums import NotificationType



router = APIRouter(
    prefix="/rosters",
    tags=["Roster Management"],
    dependencies=[Depends(require_operations_manager)]
)


@router.post(
    "",
    response_model=RosterResponse,
    status_code=status.HTTP_201_CREATED
)
def create_roster(
    data: RosterCreate,
    db: Session = Depends(get_db)
):
    try:
        return service.create_roster(db, data)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="A roster already exists for this month and year"
        )

    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=str(e)
        )


@router.get(
    "",
    response_model=list[RosterResponse]
)
def get_all_rosters(
    year: int | None = None,
    month: int | None = None,
    roster_status: RosterStatus | None = None,
    period_status: RosterPeriodStatus | None = None,
    db: Session = Depends(get_db)
):
    return service.get_all_rosters(
        db,
        year,
        month,
        roster_status,
        period_status
    )


@router.get(
    "/{roster_id}",
    response_model=RosterResponse
)
def get_roster(
    roster_id: UUID,
    db: Session = Depends(get_db)
):
    roster = service.get_roster_by_id(db, roster_id)

    if not roster:
        raise HTTPException(
            status_code=404,
            detail="Roster not found"
        )

    return roster

@router.post(
    "/{roster_id}/generate-preview",
    dependencies=[Depends(require_operations_manager)]
)
def generate_roster_preview_route(
    roster_id: UUID,
    db: Session = Depends(get_db),
):
    roster = db.query(Roster).filter(
        Roster.roster_id == roster_id
    ).first()

    if not roster:
        raise HTTPException(status_code=404, detail="Roster not found")

    return generate_roster_preview(db, roster)
'''
@router.patch(
    "/{roster_id}/archive",
    response_model=RosterResponse
)
def archive_roster(
    roster_id: UUID,
    db: Session = Depends(get_db)
):
    roster = service.get_roster_by_id(db, roster_id)

    if not roster:
        raise HTTPException(
            status_code=404,
            detail="Roster not found"
        )

    try:
        return service.archive_roster(db, roster)

    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=str(e)
        )
        '''

@router.post(
    "/{roster_id}/generate-preview",
    dependencies=[Depends(require_operations_manager)]
)
def generate_roster_preview_route(
    roster_id: UUID,
    db: Session = Depends(get_db),
):
    roster = db.query(Roster).filter(
        Roster.roster_id == roster_id
    ).first()

    if not roster:
        raise HTTPException(
            status_code=404,
            detail="Roster not found"
        )

    return generate_roster_preview(db, roster)


@router.post("/{roster_id}/generate")
def generate_roster(
    roster_id: UUID,
    db: Session = Depends(get_db),
):
    roster = service.get_roster_by_id(db, roster_id)

    if not roster:
        raise HTTPException(
            status_code=404,
            detail="Roster not found",
        )

    try:
        return generate_and_persist_roster(db, roster)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Could not save roster generation due to a database conflict",
        )
        
@router.get(
    "/{roster_id}/generations",
    response_model=list[RosterGenerationResponse],
)
def get_roster_generations(
    roster_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return service.get_roster_generations(db, roster_id)

    except ValueError as e:
        raise HTTPException(
            status_code=404,
            detail=str(e),
        )
        
        
@router.get(
    "/{roster_id}/generations/{generation_id}",
    response_model=RosterGenerationDetailResponse,
)
def get_generation_detail(
    roster_id: UUID,
    generation_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return service.get_generation_detail(
            db, roster_id, generation_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get(
    "/{roster_id}/generations/{generation_id}/assignments",
    response_model=list[RosterAssignmentDetailResponse],
)
def get_generation_assignments(
    roster_id: UUID,
    generation_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return service.get_generation_assignments(
            db, roster_id, generation_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get(
    "/{roster_id}/generations/{generation_id}/conflicts",
    response_model=list[RosterConflictResponse],
)
def get_generation_conflicts(
    roster_id: UUID,
    generation_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return service.get_generation_conflicts(
            db, roster_id, generation_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    

@router.post("/{roster_id}/publish")
def publish_roster(
    roster_id: UUID,
    data: PublishRosterRequest,
    db: Session = Depends(get_db),
):
    from app.models.roster import RosterConflict
    from app.models.enums import ConflictStatus

    unresolved_conflicts = (
        db.query(RosterConflict)
        .filter(
            RosterConflict.generation_id == data.generation_id,
            RosterConflict.status != ConflictStatus.RESOLVED,
        )
        .count()
    )

    if unresolved_conflicts > 0:
        raise HTTPException(
            status_code=400,
            detail={
                "message": (
                    "Roster cannot be published while unresolved "
                    "or ignored conflicts remain."
                ),
                "unresolved_conflicts": unresolved_conflicts,
            },
        )

    try:
         result = service.publish_roster(
            db=db,
            roster_id=roster_id,
            generation_id=data.generation_id,
            accept_unresolved_conflicts=False,
        )

         employee_ids = [
            row[0]
            for row in (
                db.query(RosterEmployeeDay.employee_id)
                .filter(
                    RosterEmployeeDay.generation_id == data.generation_id
                )
                .distinct()
                .all()
            )
        ]

         if employee_ids:
            notification_service.create_notification(
                db=db,
                title="Roster Published",
                message="Your roster has been published. You can now view your schedule.",
                notification_type=NotificationType.ROSTER_PUBLISHED,
                employee_ids=employee_ids,
            )

         return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch(
    "/{roster_id}/generations/{generation_id}/conflicts/{conflict_id}",
    response_model=RosterConflictResponse,
)
def resolve_conflict(
    roster_id: UUID,
    generation_id: UUID,
    conflict_id: UUID,
    data: ConflictResolutionRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if not current_user.employee_id:
        raise HTTPException(
            status_code=400,
            detail="Manager account must be linked to an employee",
        )

    try:
        return service.resolve_roster_conflict(
            db=db,
            roster_id=roster_id,
            generation_id=generation_id,
            conflict_id=conflict_id,
            changed_by=current_user.employee_id,
            new_status=data.status,
            notes=data.notes,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    
@router.get(
    "/{roster_id}/conflicts",
    response_model=list[RosterConflictResponse],
)
def get_roster_conflicts(
    roster_id: UUID,
    conflict_status: ConflictStatus | None = None,
    db: Session = Depends(get_db),
):
    try:
        return service.get_roster_conflicts(
            db,
            roster_id,
            conflict_status,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    
@router.get(
    "/{roster_id}/generations/{generation_id}/employee-days",
    response_model=list[RosterEmployeeDayDetailResponse],
)
def get_generation_employee_days(
    roster_id: UUID,
    generation_id: UUID,
    work_date: date | None = None,
    employee_id: UUID | None = None,
    day_status: DayStatus | None = None,
    db: Session = Depends(get_db),
):
    try:
        return service.get_generation_employee_days(
            db,
            roster_id,
            generation_id,
            work_date,
            employee_id,
            day_status,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get(
    "/{roster_id}/generations/{generation_id}/edit-history",
    response_model=list[RosterEditHistoryResponse],
)
def get_generation_edit_history(
    roster_id: UUID,
    generation_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return service.get_generation_edit_history(
            db, roster_id, generation_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    
# =========================================================
# MANUAL ROSTER EDITING
# =========================================================

@router.post(
    "/generations/{generation_id}/assignments",
    response_model=RosterAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_manual_roster_assignment(
    generation_id: UUID,
    payload: RosterAssignmentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if payload.generation_id != generation_id:
        raise HTTPException(
            status_code=400,
            detail="Generation ID in URL and request body do not match."
        )

    return create_manual_assignment(
        db=db,
        generation_id=generation_id,
        payload=payload,
        edited_by=current_user.user_id,
    )


@router.patch(
    "/generations/{generation_id}/assignments/{assignment_id}",
    response_model=RosterAssignmentResponse,
)
def update_manual_roster_assignment(
    generation_id: UUID,
    assignment_id: UUID,
    payload: RosterAssignmentUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    assignment = (
        db.query(RosterAssignment)
        .filter(
            RosterAssignment.assignment_id == assignment_id,
            RosterAssignment.generation_id == generation_id,
        )
        .first()
    )

    if not assignment:
        raise HTTPException(
            status_code=404,
            detail="Roster assignment not found."
        )

    return update_manual_assignment(
        db=db,
        assignment=assignment,
        changes=payload.model_dump(exclude_unset=True),
        edited_by=current_user.user_id,
    )


@router.delete(
    "/generations/{generation_id}/assignments/{assignment_id}",
)
def delete_manual_roster_assignment(
    generation_id: UUID,
    assignment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    assignment = (
        db.query(RosterAssignment)
        .filter(
            RosterAssignment.assignment_id == assignment_id,
            RosterAssignment.generation_id == generation_id,
        )
        .first()
    )

    if not assignment:
        raise HTTPException(
            status_code=404,
            detail="Roster assignment not found."
        )

    delete_manual_assignment(
        db=db,
        assignment=assignment,
        edited_by=current_user.user_id,
    )

    return {
        "message": "Roster assignment deleted successfully.",
        "assignment_id": str(assignment_id),
    }