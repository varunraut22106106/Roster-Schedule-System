
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.employee import Employee, EmployeeAssignment
from app.models.organization import Process
from app.models.policies import Shift, WorkloadPolicy
from app.models.availability import (
    Leave,
    AvailabilityRestriction,
    CompOffTransaction,
)
from app.models.roster import (
    Roster,
    RosterGeneration,
    RosterEmployeeDay,
    RosterAssignment,
    RosterEditHistory,
)
from app.models.enums import (
    AssignmentStatus,
    LeaveStatus,
    AvailabilityType,
    CompOffAction,
    CompOffStatus,
    DayStatus,
    EditAction,
)


def _aware(value):
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _snapshot(assignment):
    return {
        "employee_id": str(assignment.employee_id),
        "process_id": str(assignment.process_id),
        "shift_id": str(assignment.shift_id),
        "starts_at": assignment.starts_at.isoformat(),
        "ends_at": assignment.ends_at.isoformat(),
        "allocation_minutes": assignment.allocation_minutes,
    }


def validate_manual_assignment(
    db: Session,
    roster: Roster,
    generation: RosterGeneration,
    employee_id,
    process_id,
    shift_id,
    starts_at,
    ends_at,
    allocation_minutes,
    exclude_assignment_id=None,
):
    starts_at = _aware(starts_at)
    ends_at = _aware(ends_at)

    if ends_at <= starts_at:
        raise HTTPException(422, "End time must be after start time")

    if starts_at.date() != ends_at.date() and (
        ends_at.date() != starts_at.date() + timedelta(days=1)
    ):
        raise HTTPException(422, "Assignment cannot exceed 24 hours")

    work_date = starts_at.date()

    if work_date.month != roster.month or work_date.year != roster.year:
        raise HTTPException(422, "Assignment date is outside this roster")

    employee = db.query(Employee).filter(
        Employee.employee_id == employee_id,
    ).first()

    if not employee:
        raise HTTPException(404, "Employee not found")

    process = db.query(Process).filter(
        Process.process_id == process_id,
        Process.is_active.is_(True),
    ).first()

    if not process:
        raise HTTPException(404, "Active process not found")

    employee_assignment = db.query(EmployeeAssignment).filter(
        EmployeeAssignment.employee_id == employee_id,
        EmployeeAssignment.process_id == process_id,
        EmployeeAssignment.status == AssignmentStatus.ACTIVE,
        EmployeeAssignment.start_date <= work_date,
        (
            EmployeeAssignment.end_date.is_(None)
            | (EmployeeAssignment.end_date >= work_date)
        ),
    ).first()

    if not employee_assignment:
        raise HTTPException(
            422,
            "Employee is not assigned to this process on this date",
        )

    shift = db.query(Shift).filter(
        Shift.shift_id == shift_id,
        Shift.is_active.is_(True),
    ).first()

    if not shift:
        raise HTTPException(404, "Active shift not found")

    expected_start = datetime.combine(work_date, shift.start_time)
    expected_end = datetime.combine(work_date, shift.end_time)

    if expected_end <= expected_start:
        expected_end += timedelta(days=1)

    expected_start = _aware(expected_start)
    expected_end = _aware(expected_end)

    if starts_at != expected_start or ends_at != expected_end:
        raise HTTPException(
            422,
            "Assignment times must match the selected shift",
        )

    shift_minutes = int(
        (ends_at - starts_at).total_seconds() // 60
    )

    if allocation_minutes <= 0 or allocation_minutes > shift_minutes:
        raise HTTPException(422, "Invalid allocation minutes")

    day = db.query(RosterEmployeeDay).filter(
        RosterEmployeeDay.generation_id == generation.generation_id,
        RosterEmployeeDay.employee_id == employee_id,
        RosterEmployeeDay.roster_date == work_date,
    ).first()

    if day and day.status != DayStatus.WORKING:
        raise HTTPException(
            422,
            "Employee is not marked as working on this date",
        )

    # Hard availability restrictions.
    leave = db.query(Leave).filter(
        Leave.employee_id == employee_id,
        Leave.status.in_([
            LeaveStatus.PENDING,
            LeaveStatus.APPROVED,
        ]),
        Leave.start_date <= work_date,
        Leave.end_date >= work_date,
    ).first()

    if leave:
        raise HTTPException(422, "Employee has a leave request on this date")

    restriction = db.query(AvailabilityRestriction).filter(
        AvailabilityRestriction.employee_id == employee_id,
        AvailabilityRestriction.is_active.is_(True),
        AvailabilityRestriction.restriction_date == work_date,
    ).all()

    for item in restriction:
        if item.restriction_type == AvailabilityType.FULL_DAY:
            raise HTTPException(422, "Employee is unavailable all day")

        if item.start_time is None or item.end_time is None:
            raise HTTPException(422, "Invalid availability restriction")

        restricted_start = _aware(
            datetime.combine(work_date, item.start_time)
        )
        restricted_end = _aware(
            datetime.combine(work_date, item.end_time)
        )

        if restricted_end <= restricted_start:
            restricted_end += timedelta(days=1)

        if starts_at < restricted_end and restricted_start < ends_at:
            raise HTTPException(422, "Assignment overlaps an unavailable period")

    comp_off = db.query(CompOffTransaction).filter(
        CompOffTransaction.employee_id == employee_id,
        CompOffTransaction.action == CompOffAction.USE_APPROVED,
        CompOffTransaction.status == CompOffStatus.APPROVED,
        CompOffTransaction.requested_date == work_date,
    ).first()

    if comp_off:
        raise HTTPException(422, "Employee has approved comp-off on this date")

    # Existing assignments: no overlap, including overnight assignments.
    query = db.query(RosterAssignment).filter(
        RosterAssignment.generation_id == generation.generation_id,
        RosterAssignment.employee_id == employee_id,
    )

    if exclude_assignment_id:
        query = query.filter(
            RosterAssignment.assignment_id != exclude_assignment_id
        )

    existing = query.all()

    for item in existing:
        old_start = _aware(item.starts_at)
        old_end = _aware(item.ends_at)

        if starts_at < old_end and old_start < ends_at:
            raise HTTPException(
                422,
                "Employee already has an overlapping assignment",
            )

    # Workload policy.
    policy = db.query(WorkloadPolicy).filter(
        WorkloadPolicy.is_active.is_(True),
        WorkloadPolicy.effective_from <= work_date,
        (
            WorkloadPolicy.effective_until.is_(None)
            | (WorkloadPolicy.effective_until >= work_date)
        ),
    ).order_by(
        WorkloadPolicy.effective_from.desc()
    ).first()

    if policy:
        daily_minutes = allocation_minutes
        weekly_minutes = allocation_minutes

        week_start = work_date - timedelta(days=work_date.weekday())
        week_end = week_start + timedelta(days=6)

        for item in existing:
            item_start = _aware(item.starts_at)
            item_end = _aware(item.ends_at)

            if item_start.date() == work_date:
                daily_minutes += item.allocation_minutes

            if week_start <= item_start.date() <= week_end:
                weekly_minutes += item.allocation_minutes

        if daily_minutes > policy.max_hours_per_day * 60:
            raise HTTPException(422, "Daily workload limit exceeded")

        if weekly_minutes > policy.max_hours_per_week * 60:
            raise HTTPException(422, "Weekly workload limit exceeded")

        for item in existing:
            item_start = _aware(item.starts_at)
            item_end = _aware(item.ends_at)

            if item_end <= starts_at:
                rest_hours = (
                    starts_at - item_end
                ).total_seconds() / 3600

                if rest_hours < policy.minimum_rest_hours:
                    raise HTTPException(422, "Minimum rest period violated")

            if ends_at <= item_start:
                rest_hours = (
                    item_start - ends_at
                ).total_seconds() / 3600

                if rest_hours < policy.minimum_rest_hours:
                    raise HTTPException(422, "Minimum rest period violated")


def update_manual_assignment(
    db: Session,
    roster: Roster,
    generation: RosterGeneration,
    assignment: RosterAssignment,
    changes: dict,
    editor_employee_id,
):
    if roster.period_status.value != "active":
        raise HTTPException(400, "Archived rosters cannot be edited")

    before = _snapshot(assignment)

    values = {
        **before,
        **changes,
    }

    validate_manual_assignment(
        db=db,
        roster=roster,
        generation=generation,
        employee_id=assignment.employee_id,
        process_id=values["process_id"],
        shift_id=values["shift_id"],
        starts_at=values["starts_at"],
        ends_at=values["ends_at"],
        allocation_minutes=values["allocation_minutes"],
        exclude_assignment_id=assignment.assignment_id,
    )

    assignment.process_id = values["process_id"]
    assignment.shift_id = values["shift_id"]
    assignment.starts_at = _aware(values["starts_at"])
    assignment.ends_at = _aware(values["ends_at"])
    assignment.allocation_minutes = values["allocation_minutes"]

    db.add(RosterEditHistory(
        generation_id=generation.generation_id,
        edited_by=editor_employee_id,
        action=EditAction.UPDATE,
        entity_type="roster_assignment",
        entity_id=assignment.assignment_id,
        before_data=before,
        after_data=_snapshot(assignment),
    ))

    try:
        db.commit()
        db.refresh(assignment)
        return assignment
    except Exception:
        db.rollback()
        raise


def delete_manual_assignment(
    db: Session,
    generation: RosterGeneration,
    assignment: RosterAssignment,
    editor_employee_id,
):
    before = _snapshot(assignment)

    db.add(RosterEditHistory(
        generation_id=generation.generation_id,
        edited_by=editor_employee_id,
        action=EditAction.DELETE,
        entity_type="roster_assignment",
        entity_id=assignment.assignment_id,
        before_data=before,
        after_data=None,
    ))

    db.delete(assignment)

    try:
        db.commit()
        return {"message": "Assignment deleted successfully"}
    except Exception:
        db.rollback()
        raise
    
def create_manual_assignment(
    db: Session,
    generation_id,
    payload,
    edited_by,
):
    try:
        # 1. Verify generation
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
                detail="Roster generation not found."
            )

        # 2. Verify roster
        roster = (
            db.query(Roster)
            .filter(Roster.roster_id == generation.roster_id)
            .first()
        )

        if not roster:
            raise HTTPException(
                status_code=404,
                detail="Roster not found."
            )

        # 3. Verify employee-day record
        employee_day = (
            db.query(RosterEmployeeDay)
            .filter(
                RosterEmployeeDay.employee_day_id
                == payload.employee_day_id,
                RosterEmployeeDay.generation_id == generation_id,
                RosterEmployeeDay.employee_id == payload.employee_id,
            )
            .first()
        )

        if not employee_day:
            raise HTTPException(
                status_code=404,
                detail="Employee day does not belong to this generation and employee."
            )

        # 4. Validate the assignment against hard constraints
        validate_manual_assignment(
            db=db,
            roster=roster,
            generation=generation,
            employee_id=payload.employee_id,
            process_id=payload.process_id,
            shift_id=payload.shift_id,
            starts_at=payload.starts_at,
            ends_at=payload.ends_at,
            allocation_minutes=payload.allocation_minutes,
        )

        # 5. Create assignment
        assignment = RosterAssignment(
            generation_id=generation_id,
            employee_day_id=employee_day.employee_day_id,
            employee_id=payload.employee_id,
            process_id=payload.process_id,
            shift_id=payload.shift_id,
            starts_at=payload.starts_at,
            ends_at=payload.ends_at,
            allocation_minutes=payload.allocation_minutes,
        )

        db.add(assignment)
        db.flush()

        # 6. Save edit history
        history = RosterEditHistory(
            generation_id=generation_id,
            edited_by=edited_by,
            action=EditAction.CREATE,
            entity_type="assignment",
            entity_id=assignment.assignment_id,
            before_data=None,
            after_data={
                "assignment_id": str(assignment.assignment_id),
                "employee_id": str(assignment.employee_id),
                "process_id": str(assignment.process_id),
                "shift_id": str(assignment.shift_id),
                "starts_at": assignment.starts_at.isoformat(),
                "ends_at": assignment.ends_at.isoformat(),
                "allocation_minutes": assignment.allocation_minutes,
            },
        )

        db.add(history)
        db.commit()
        db.refresh(assignment)

        return assignment

    except Exception:
        db.rollback()
        raise
