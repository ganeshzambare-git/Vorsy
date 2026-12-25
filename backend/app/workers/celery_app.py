"""Celery application configured for background security and upload-scanning tasks."""

from celery import Celery

from app.core.config import get_settings


def create_celery_app() -> Celery:
    """Build Celery instance wired to configured Redis broker and result backend."""
    settings = get_settings()
    app = Celery(
        "vorksy_workers",
        broker=settings.celery_broker_url,
        backend=settings.celery_result_backend,
        include=["app.workers.upload_scan_worker", "app.workers.notification_worker"],
    )
    app.conf.update(
        task_serializer="json",
        accept_content=["json"],
        result_serializer="json",
        timezone="UTC",
        enable_utc=True,
        task_acks_late=True,
        worker_prefetch_multiplier=1,
        task_always_eager=settings.celery_task_always_eager,
        task_routes={
            "vorksy.uploads.scan_attachment": {"queue": "security_scans"},
            "vorksy.notifications.dispatch_email": {"queue": "notifications"},
        },
    )
    return app


celery_app = create_celery_app()
