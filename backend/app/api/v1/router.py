"""Top-level API v1 router."""

from fastapi import APIRouter

from app.api.v1.admin_finance import router as admin_finance_router
from app.api.v1.admin_projects import governance_router as admin_governance_router
from app.api.v1.admin_projects import router as admin_projects_router
from app.api.v1.admin_rbac import router as admin_rbac_router
from app.api.v1.applications import router as applications_router
from app.api.v1.auth import router as auth_router
from app.api.v1.categories import router as categories_router
from app.api.v1.clients import router as clients_router
from app.api.v1.cms import public_router as public_cms_router
from app.api.v1.cms import router as admin_cms_router
from app.api.v1.execution import router as execution_router
from app.api.v1.finance import router as finance_router
from app.api.v1.freelancers import router as freelancers_router
from app.api.v1.health import router as health_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.products import public_router as public_products_router
from app.api.v1.products import router as admin_products_router
from app.api.v1.projects import router as projects_router
from app.api.v1.uploads import router as uploads_router
from app.api.v1.watermarks import router as watermarks_router

v1_router = APIRouter()
v1_router.include_router(health_router)
v1_router.include_router(auth_router)
v1_router.include_router(categories_router)
v1_router.include_router(admin_rbac_router)
v1_router.include_router(admin_governance_router)
v1_router.include_router(admin_projects_router)
v1_router.include_router(admin_finance_router)
v1_router.include_router(admin_cms_router)
v1_router.include_router(admin_products_router)
v1_router.include_router(watermarks_router)
v1_router.include_router(clients_router)
v1_router.include_router(freelancers_router)
v1_router.include_router(projects_router)
v1_router.include_router(public_cms_router)
v1_router.include_router(public_products_router)
v1_router.include_router(applications_router)
v1_router.include_router(execution_router)
v1_router.include_router(finance_router)
v1_router.include_router(notifications_router)
v1_router.include_router(uploads_router)
