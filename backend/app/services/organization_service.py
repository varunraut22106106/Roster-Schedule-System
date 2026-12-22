
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.models.organization import Brand
from app.schemas.organization_schema import BrandCreate, BrandUpdate
from app.models.organization import Process, Brand,Pod
from app.models.employee import Employee
from app.schemas.organization_schema import ProcessCreate, ProcessUpdate,PodCreate,PodResponse,PodUpdate


def create_brand(db: Session, brand_data: BrandCreate):
    brand = Brand(**brand_data.model_dump())

    db.add(brand)
    db.commit()
    db.refresh(brand)

    return brand


def get_all_brands(db: Session):
    return db.query(Brand).order_by(Brand.created_at.desc()).all()


def get_brand_by_id(db: Session, brand_id):
    return db.query(Brand).filter(
        Brand.brand_id == brand_id
    ).first()


def update_brand(db: Session, brand, brand_data: BrandUpdate):
    update_data = brand_data.model_dump(exclude_unset=True)

    for key, value in update_data.items():
        setattr(brand, key, value)

    db.commit()
    db.refresh(brand)

    return brand


def delete_brand(db: Session, brand):
    brand.is_active = False

    db.commit()
    db.refresh(brand)

    return brand


def create_process(db: Session, process_data: ProcessCreate):
    brand = db.query(Brand).filter(
        Brand.brand_id == process_data.brand_id,
        Brand.is_active == True
    ).first()

    if not brand:
        raise ValueError("Brand not found or inactive")

    process = Process(**process_data.model_dump())

    db.add(process)
    db.commit()
    db.refresh(process)

    return process


def get_all_processes(db: Session):
    return db.query(Process).order_by(
        Process.created_at.desc()
    ).all()


def get_process_by_id(db: Session, process_id):
    return db.query(Process).filter(
        Process.process_id == process_id
    ).first()


def update_process(db: Session, process, process_data: ProcessUpdate):
    update_data = process_data.model_dump(exclude_unset=True)

    if "brand_id" in update_data:
        brand = db.query(Brand).filter(
            Brand.brand_id == update_data["brand_id"],
            Brand.is_active == True
        ).first()

        if not brand:
            raise ValueError("Brand not found or inactive")

    for key, value in update_data.items():
        setattr(process, key, value)

    db.commit()
    db.refresh(process)

    return process


def delete_process(db: Session, process):
    process.is_active = False

    db.commit()
    db.refresh(process)

    return process

def get_pod(db:Session, pod_name: str | None = None):
    if pod_name:
        result = db.query(Pod).filter(
            Pod.pod_name == pod_name
        )
        
        return result.order_by( Pod.created_at.desc()).all()
    
    return db.query(Pod).order_by(
        Pod.created_at.desc()
    ).all()
    
def get_pod_by_id(db: Session, pod_id):
    return db.query(Pod).filter(
        Pod.pod_id == pod_id
    ).first()
    
def create_pod(db:Session, pod_data: PodCreate):
    pod = Pod(**pod_data.model_dump())
    db.add(pod)
    db.commit()
    db.refresh(pod)
    
    if pod_data.pod_lead_id is not None:
            emp = db.query(Employee).filter(
                Employee.employee_id == pod_data.pod_lead_id
            ).first()
            print(type(emp))
            emp.pod_id = pod.pod_id
            db.commit()
            db.refresh(emp)
    
    return pod

def get_pod_list(db:Session):
    stmnt = select(Pod.pod_id,
                   Pod.pod_name,
                   Pod.is_active,
                   Pod.created_at,
                   Employee.employee_code.label("pod_lead_emp_code"),
                   Employee.full_name.label("pod_lead_name")).outerjoin(Employee,Pod.pod_lead_id == Employee.employee_id).order_by(Pod.created_at.desc())
    
    return db.execute(stmnt).mappings().all()

def update_pod(db:Session,pod:Pod,pod_data:PodUpdate):
    update_data = pod_data.model_dump(exclude_unset=True)
    for key,value in update_data.items():
        setattr(pod,key,value)
    
    db.commit()
    db.refresh(pod)
    
    if pod_data.pod_lead_id is not None:
        emp = db.query(Employee).filter(
            Employee.employee_id == pod_data.pod_lead_id
        ).first()
        emp.pod_id = pod.pod_id
        db.commit()
        db.refresh(emp)
    
    return pod

def delete_pod(db:Session,pod):
    pod.is_active = False
    db.commit()
    db.refresh(pod)
    
    return pod
