"""Idempotent seeders for admin RBAC roles, permissions, categories, and product categories."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.marketplace import Category
from app.models.products import ProductCategory
from app.models.rbac_audit import AdminPermission, AdminRole, AdminRolePermission

APPROVED_ADMIN_ROLES: tuple[tuple[str, str, str], ...] = (
    ("super_admin", "Super Admin", "Full platform configuration, RBAC, and audit access."),
    ("project_reviewer", "Project Reviewer", "Moderates and approves marketplace projects."),
    ("user_manager", "User Manager", "Manages user verification, suspensions, and accounts."),
    ("finance_manager", "Finance Manager", "Manages escrow payments, payouts, and refunds."),
    ("support_manager", "Support Manager", "Handles support tickets and scoped lookups."),
)

APPROVED_PERMISSIONS: tuple[tuple[str, str, str, str], ...] = (
    ("platform:configure", "platform", "configure", "Manage platform configuration and RBAC"),
    ("projects:moderate", "projects", "moderate", "Approve, reject, or suspend projects"),
    ("users:manage", "users", "manage", "Manage user accounts and verification"),
    ("users:view_limited", "users", "view_limited", "Limited user view for support"),
    ("finance:manage", "finance", "manage", "Execute finance, payout, and refund operations"),
    ("support:manage", "support", "manage", "Handle customer support and dispute triage"),
    ("audit:read_all", "audit", "read_all", "Read all platform audit logs"),
    ("audit:read_projects", "audit", "read_projects", "Read project moderation audit logs"),
    ("audit:read_users", "audit", "read_users", "Read user management audit logs"),
    ("audit:read_finance", "audit", "read_finance", "Read finance audit logs"),
    ("audit:read_support", "audit", "read_support", "Read support audit logs"),
    ("admin.products.read", "products", "read", "Read admin product catalog and metrics"),
    ("admin.products.create", "products", "create", "Create admin product listings"),
    ("admin.products.update", "products", "update", "Update admin product listings"),
    ("admin.products.delete", "products", "delete", "Archive or delete product listings"),
    ("admin.products.publish", "products", "publish", "Publish or unpublish products"),
    ("admin.products.feature", "products", "feature", "Feature or unfeature products"),
    ("admin.media.manage", "media", "manage", "Manage product media and originals"),
    ("admin.watermarks.read", "watermarks", "read", "Read watermark configurations"),
    ("admin.watermarks.create", "watermarks", "create", "Create watermark configurations"),
    ("admin.watermarks.update", "watermarks", "update", "Update watermark configurations"),
    ("admin.watermarks.activate", "watermarks", "activate", "Activate watermark configurations"),
    (
        "admin.watermarks.reprocess",
        "watermarks",
        "reprocess",
        "Bulk reprocess watermarked images",
    ),
    ("admin.cms.read", "cms", "read", "Read homepage CMS drafts and revisions"),
    ("admin.cms.edit", "cms", "edit", "Edit homepage CMS announcements"),
    ("admin.cms.publish", "cms", "publish", "Publish or rollback homepage CMS announcements"),
)

ROLE_PERMISSION_MATRIX: dict[str, tuple[str, ...]] = {
    "super_admin": tuple(code for code, _, _, _ in APPROVED_PERMISSIONS),
    "project_reviewer": (
        "projects:moderate",
        "audit:read_projects",
        "admin.products.read",
        "admin.watermarks.read",
    ),
    "user_manager": ("users:manage", "audit:read_users"),
    "finance_manager": ("finance:manage", "audit:read_finance"),
    "support_manager": ("users:view_limited", "support:manage", "audit:read_support"),
}

INITIAL_CATEGORIES: tuple[tuple[str, str, str, str, int], ...] = (
    (
        "electrical",
        "Electrical",
        "Wiring, panel upgrades, appliance installation, and electrical safety inspections.",
        "onsite",
        1,
    ),
    (
        "construction",
        "Construction",
        "Renovation, masonry, structural contracting, and civil site works.",
        "onsite",
        2,
    ),
    (
        "plumbing",
        "Plumbing",
        "Pipework, leak repair, sanitary fittings, and water-system maintenance.",
        "onsite",
        3,
    ),
    (
        "painting",
        "Painting",
        "Interior/exterior painting, waterproofing, and surface finishing.",
        "onsite",
        4,
    ),
    (
        "carpentry",
        "Carpentry",
        "Custom woodwork, cabinetry, furniture repair, and fixture fitting.",
        "onsite",
        5,
    ),
    (
        "maintenance",
        "Maintenance",
        "Preventive facility upkeep, handyman tasks, and recurring property care.",
        "both",
        6,
    ),
    (
        "media-production",
        "Video Editing, Ads & Photography",
        "Short films, commercial & UGC ads, reels, model/wedding/product photography, and editing.",
        "both",
        7,
    ),
    (
        "it-solutions",
        "IT Freelancing & Enterprise Solutions",
        "Websites, e-commerce stores, CRM/ERP systems, automation, cloud, and UI/UX design.",
        "remote",
        8,
    ),
)

INITIAL_PRODUCT_CATEGORIES: tuple[tuple[str, str, str, str, int], ...] = (
    (
        "electrical",
        "Electrical Services",
        "Switchgear, panels, lighting automation, inverter/UPS setups, and electrical solutions.",
        "onsite",
        1,
    ),
    (
        "media-production",
        "Video Editing, Ads & Photography",
        "Commercial video ads, UGC reels, product/wedding photography, and post-production.",
        "both",
        2,
    ),
    (
        "it-solutions",
        "IT Freelancing & Enterprise Solutions",
        "Websites, e-commerce, CRM/ERP software, workflow automation, and UI/UX packages.",
        "remote",
        3,
    ),
)


async def seed_rbac_roles_and_permissions(session: AsyncSession) -> None:
    """Idempotently seed the 5 approved admin roles, permissions, and mappings."""
    roles_by_code: dict[str, AdminRole] = {}
    for code, name, description in APPROVED_ADMIN_ROLES:
        existing = (
            await session.execute(select(AdminRole).where(AdminRole.code == code))
        ).scalar_one_or_none()
        if existing is None:
            existing = AdminRole(code=code, name=name, description=description, is_system=True)
            session.add(existing)
            await session.flush()
        roles_by_code[code] = existing

    perms_by_code: dict[str, AdminPermission] = {}
    for code, resource, action, description in APPROVED_PERMISSIONS:
        existing_perm = (
            await session.execute(select(AdminPermission).where(AdminPermission.code == code))
        ).scalar_one_or_none()
        if existing_perm is None:
            existing_perm = AdminPermission(
                code=code,
                resource=resource,
                action=action,
                description=description,
            )
            session.add(existing_perm)
            await session.flush()
        perms_by_code[code] = existing_perm

    for role_code, perm_codes in ROLE_PERMISSION_MATRIX.items():
        role = roles_by_code[role_code]
        for perm_code in perm_codes:
            perm = perms_by_code[perm_code]
            link = (
                await session.execute(
                    select(AdminRolePermission).where(
                        AdminRolePermission.role_id == role.id,
                        AdminRolePermission.permission_id == perm.id,
                    )
                )
            ).scalar_one_or_none()
            if link is None:
                session.add(AdminRolePermission(role_id=role.id, permission_id=perm.id))

    await session.flush()


async def seed_initial_categories(session: AsyncSession) -> None:
    """Idempotently seed the initial VORKSY service categories."""
    for slug, name, description, service_mode, sort_order in INITIAL_CATEGORIES:
        existing = (
            await session.execute(select(Category).where(Category.slug == slug))
        ).scalar_one_or_none()
        if existing is None:
            session.add(
                Category(
                    slug=slug,
                    name=name,
                    description=description,
                    service_mode=service_mode,
                    is_active=True,
                    sort_order=sort_order,
                )
            )
    await session.flush()


async def seed_product_categories(session: AsyncSession) -> None:
    """Idempotently seed the 3 official service-aligned product categories."""
    for slug, name, description, service_mode, sort_order in INITIAL_PRODUCT_CATEGORIES:
        existing = (
            await session.execute(select(ProductCategory).where(ProductCategory.slug == slug))
        ).scalar_one_or_none()
        if existing is None:
            session.add(
                ProductCategory(
                    slug=slug,
                    name=name,
                    description=description,
                    service_mode=service_mode,
                    is_active=True,
                    sort_order=sort_order,
                )
            )
    await session.flush()
