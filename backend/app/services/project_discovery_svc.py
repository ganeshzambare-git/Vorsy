"""Public project discovery service enforcing visibility, input validation, and PII exclusion."""

import math
import re
import uuid
from typing import Any

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies.auth import AuthenticatedPrincipal
from app.exceptions import ForbiddenError, NotFoundError, ValidationError
from app.models.marketplace import Category, DocumentAttachment, Project
from app.models.profiles import ClientProfile
from app.schemas.discovery import (
    ProjectPublicDetailOut,
    ProjectPublicListResponse,
    ProjectPublicOut,
)
from app.schemas.profiles import AttachmentSummaryResponse
from app.services.auth_service import SPECIALIZATION_TO_CATEGORY_SLUG

ALLOWED_SORT_OPTIONS = frozenset(
    {"published_at_desc", "budget_asc", "budget_desc", "deadline_asc"}
)
ALLOWED_EXPERIENCE_LEVELS = frozenset({"entry", "intermediate", "expert"})
INDIAN_PIN_REGEX = re.compile(r"^[1-9][0-9]{5}$")


def _staffing_metrics(project: Project) -> tuple[int, str]:
    available = max(0, project.required_workers - project.filled_workers)
    if project.filled_workers >= project.required_workers:
        return 0, "FULLY_STAFFED"
    if project.filled_workers > 0:
        return available, "PARTIALLY_FILLED"
    return available, "OPEN"


def _to_public_out(project: Project, category_name: str, client_name: str) -> ProjectPublicOut:
    available, staffing = _staffing_metrics(project)
    desc = (project.description or "").strip()
    excerpt = f"{desc[:237]}..." if len(desc) > 240 else desc
    return ProjectPublicOut(
        id=project.id,
        project_ref=project.project_ref,
        title=project.title,
        description_excerpt=excerpt,
        category_id=project.category_id,
        category_name=category_name,
        service_mode=project.service_mode,
        country_code=project.country_code,
        region_state=project.region_state,
        city=project.city,
        postal_code=project.postal_code,
        experience_level=project.experience_level,
        required_skills=list(project.required_skills or []),
        required_workers=project.required_workers,
        filled_workers=project.filled_workers,
        available_workers=available,
        staffing_status=staffing,
        published_at=project.published_at,
        application_deadline_at=project.application_deadline_at,
        client_display_name=client_name,
    )


class ProjectDiscoveryService:
    """Parameterized search and public inspection over moderated open marketplace projects."""

    async def search_projects(
        self,
        session: AsyncSession,
        *,
        keyword: str | None = None,
        category_id: uuid.UUID | None = None,
        city: str | None = None,
        pin_code: str | None = None,
        min_budget: int | None = None,
        max_budget: int | None = None,
        experience_level: str | None = None,
        staffing_status: str | None = None,
        sort_by: str = "published_at_desc",
        page: int = 1,
        page_size: int = 20,
        viewer_principal: AuthenticatedPrincipal | None = None,
    ) -> ProjectPublicListResponse:
        """Query public approved projects with open vacancies & specialization/financial guards."""
        is_admin = (
            viewer_principal is not None and viewer_principal.user.account_type == "admin"
        )
        if not is_admin and (
            min_budget is not None
            or max_budget is not None
            or sort_by in {"budget_asc", "budget_desc"}
        ):
            raise ForbiddenError(
                "Financial budget filters and sorting are restricted to administrators.",
                code="FINANCIAL_ACCESS_FORBIDDEN",
            )
        if min_budget is not None and min_budget < 0:
            raise ValidationError(
                "Minimum budget cannot be negative.", code="INVALID_BUDGET_FILTER"
            )
        if max_budget is not None and max_budget < 0:
            raise ValidationError(
                "Maximum budget cannot be negative.", code="INVALID_BUDGET_FILTER"
            )
        if min_budget is not None and max_budget is not None and min_budget > max_budget:
            raise ValidationError(
                "Minimum budget cannot exceed maximum budget.",
                code="INVALID_BUDGET_RANGE",
            )
        if sort_by not in ALLOWED_SORT_OPTIONS:
            raise ValidationError(
                "Unsupported sort parameter.",
                code="INVALID_SORT_FIELD",
            )
        if page < 1:
            raise ValidationError("Page must be at least 1.", code="INVALID_PAGINATION")
        if page_size < 1 or page_size > 50:
            raise ValidationError("Page size must be between 1 and 50.", code="INVALID_PAGE_SIZE")

        filters: list[ColumnElement[bool]] = [
            Project.status == "open",
            Project.moderation_status == "approved",
            Project.deleted_at.is_(None),
            Project.filled_workers < Project.required_workers,
        ]

        if (
            viewer_principal is not None
            and viewer_principal.user.account_type == "freelancer"
            and viewer_principal.worker_specialization
        ):
            expected_slug = SPECIALIZATION_TO_CATEGORY_SLUG.get(
                viewer_principal.worker_specialization
            )
            allowed_cat_id = (
                (
                    await session.execute(
                        select(Category.id).where(Category.slug == expected_slug)
                    )
                ).scalar_one_or_none()
                if expected_slug
                else None
            )
            if allowed_cat_id is None:
                return ProjectPublicListResponse(
                    items=[], total=0, page=page, page_size=page_size, total_pages=1
                )
            if category_id is not None and category_id != allowed_cat_id:
                raise ForbiddenError(
                    "Workers may only browse opportunities within their registered specialization.",
                    code="SPECIALIZATION_MISMATCH",
                )
            filters.append(Project.category_id == allowed_cat_id)
        elif category_id is not None:
            filters.append(Project.category_id == category_id)

        if keyword and keyword.strip():
            kw = f"%{keyword.strip()}%"
            filters.append(
                or_(
                    Project.title.ilike(kw),
                    Project.description.ilike(kw),
                    Project.city.ilike(kw),
                )
            )

        if city and city.strip():
            normalized_city = " ".join(city.strip().split())
            filters.append(func.lower(Project.city) == normalized_city.lower())

        if pin_code and pin_code.strip():
            normalized_pin = pin_code.strip().upper()
            if normalized_pin.isdigit() and len(normalized_pin) == 6 and not INDIAN_PIN_REGEX.match(
                normalized_pin
            ):
                raise ValidationError("Invalid 6-digit Indian PIN code.", code="INVALID_PIN_CODE")
            filters.append(Project.postal_code == normalized_pin)

        if min_budget is not None:
            filters.append(Project.budget_max_minor >= min_budget)
        if max_budget is not None:
            filters.append(Project.budget_min_minor <= max_budget)

        if experience_level and experience_level.strip():
            exp = experience_level.strip().lower()
            if exp not in ALLOWED_EXPERIENCE_LEVELS:
                raise ValidationError(
                    "Invalid experience level filter.", code="INVALID_EXPERIENCE_FILTER"
                )
            filters.append(Project.experience_level == exp)

        if staffing_status and staffing_status.strip():
            st = staffing_status.strip().upper()
            if st == "PARTIALLY_FILLED":
                filters.append(Project.filled_workers > 0)
            elif st == "OPEN":
                filters.append(Project.filled_workers == 0)
            elif st != "ALL":
                raise ValidationError(
                    "Unsupported staffing status filter.", code="INVALID_STATUS_FILTER"
                )

        order_clause: tuple[Any, ...]
        if sort_by == "budget_asc":
            order_clause = (
                Project.budget_min_minor.asc(),
                Project.published_at.desc().nulls_last(),
            )
        elif sort_by == "budget_desc":
            order_clause = (
                Project.budget_max_minor.desc(),
                Project.published_at.desc().nulls_last(),
            )
        elif sort_by == "deadline_asc":
            order_clause = (
                Project.application_deadline_at.asc().nulls_last(),
                Project.published_at.desc().nulls_last(),
            )
        else:
            order_clause = (Project.published_at.desc().nulls_last(), Project.created_at.desc())

        total = int(
            (await session.execute(select(func.count(Project.id)).where(*filters))).scalar_one()
            or 0
        )

        stmt = (
            select(Project, Category.name, ClientProfile.display_name)
            .join(Category, Category.id == Project.category_id)
            .join(ClientProfile, ClientProfile.id == Project.client_id)
            .where(*filters)
            .order_by(*order_clause)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = (await session.execute(stmt)).all()
        items = [
            _to_public_out(proj, cat_name, client_name)
            for proj, cat_name, client_name in rows
        ]
        total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

        return ProjectPublicListResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    async def get_public_project_detail(
        self,
        session: AsyncSession,
        *,
        id_or_ref: str,
        viewer_principal: AuthenticatedPrincipal | None = None,
    ) -> ProjectPublicDetailOut:
        """Load public project details by UUID or VRK-YYYY-NNNNN without private PII or money."""
        cleaned = id_or_ref.strip()
        predicate: ColumnElement[bool]
        try:
            proj_uuid = uuid.UUID(cleaned)
            predicate = Project.id == proj_uuid
        except ValueError:
            predicate = Project.project_ref == cleaned.upper()

        row = (
            await session.execute(
                select(Project, Category.name, Category.slug, ClientProfile.display_name)
                .join(Category, Category.id == Project.category_id)
                .join(ClientProfile, ClientProfile.id == Project.client_id)
                .where(
                    predicate,
                    Project.status == "open",
                    Project.moderation_status == "approved",
                    Project.deleted_at.is_(None),
                )
            )
        ).one_or_none()
        if row is None:
            raise NotFoundError(
                "Published project not found.",
                code="PUBLIC_PROJECT_NOT_FOUND",
            )

        proj, cat_name, cat_slug, client_name = row
        if (
            viewer_principal is not None
            and viewer_principal.user.account_type == "freelancer"
            and viewer_principal.worker_specialization
        ):
            expected_slug = SPECIALIZATION_TO_CATEGORY_SLUG.get(
                viewer_principal.worker_specialization
            )
            if expected_slug and cat_slug != expected_slug:
                raise ForbiddenError(
                    "Access denied: project is outside your registered worker specialization.",
                    code="SPECIALIZATION_MISMATCH",
                )
        summary = _to_public_out(proj, cat_name, client_name)

        att_rows = (
            (
                await session.execute(
                    select(DocumentAttachment)
                    .where(
                        DocumentAttachment.entity_type == "project",
                        DocumentAttachment.entity_id == proj.id,
                        DocumentAttachment.is_public.is_(True),
                        DocumentAttachment.scan_status == "clean",
                        DocumentAttachment.deleted_at.is_(None),
                    )
                    .order_by(DocumentAttachment.created_at.asc())
                )
            )
            .scalars()
            .all()
        )
        public_attachments = [
            AttachmentSummaryResponse(
                id=att.id,
                original_filename=att.original_filename,
                mime_type=att.mime_type,
                size_bytes=att.size_bytes,
                scan_status=att.scan_status,
                is_downloadable=True,
                width=att.width,
                height=att.height,
                scanned_at=att.scanned_at,
            )
            for att in att_rows
        ]

        return ProjectPublicDetailOut(
            **summary.model_dump(),
            description=proj.description,
            scope_of_work=proj.scope_of_work,
            objectives=proj.objectives,
            qualifications=proj.qualifications,
            additional_requirements=proj.additional_requirements,
            estimated_start_date=proj.estimated_start_date,
            expected_completion_date=proj.expected_completion_date,
            attachments=public_attachments,
        )
