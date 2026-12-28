"""Export all approved SQLAlchemy 2.0 ORM models for metadata discovery."""

from app.models.cms import HomepageCmsContent, HomepageCmsRevision
from app.models.contracts import Contract, Dispute, Milestone, MilestoneSubmission, Review
from app.models.finance import (
    Payment,
    PaymentGatewayEvent,
    Payout,
    Refund,
    TransactionsLedger,
)
from app.models.identity import (
    OtpVerification,
    PasswordHistory,
    SecurityEvent,
    User,
    UserSession,
)
from app.models.marketplace import (
    Application,
    Assignment,
    Category,
    DocumentAttachment,
    Project,
)
from app.models.privacy_notifications import (
    ContactAccessLog,
    ContactAccessRequest,
    Notification,
)
from app.models.products import Product, ProductCategory, ProductImage
from app.models.profiles import (
    ClientProfile,
    FreelancerPortfolioItem,
    FreelancerProfile,
    FreelancerServiceLocation,
    FreelancerSkill,
    Skill,
)
from app.models.rbac_audit import (
    AdminPermission,
    AdminRole,
    AdminRolePermission,
    AuditLog,
    ProjectModerationAction,
    UserAdminRole,
)
from app.models.service_review import ServiceReview
from app.models.watermark_configs import WatermarkConfig

__all__ = [
    "AdminPermission",
    "AdminRole",
    "AdminRolePermission",
    "Application",
    "Assignment",
    "AuditLog",
    "Category",
    "ClientProfile",
    "ContactAccessLog",
    "ContactAccessRequest",
    "Contract",
    "Dispute",
    "DocumentAttachment",
    "FreelancerPortfolioItem",
    "FreelancerProfile",
    "FreelancerServiceLocation",
    "FreelancerSkill",
    "HomepageCmsContent",
    "HomepageCmsRevision",
    "Milestone",
    "MilestoneSubmission",
    "Notification",
    "OtpVerification",
    "PasswordHistory",
    "Payment",
    "PaymentGatewayEvent",
    "Payout",
    "Product",
    "ProductCategory",
    "ProductImage",
    "Project",
    "ProjectModerationAction",
    "Refund",
    "Review",
    "SecurityEvent",
    "ServiceReview",
    "Skill",
    "TransactionsLedger",
    "User",
    "UserAdminRole",
    "UserSession",
    "WatermarkConfig",
]
