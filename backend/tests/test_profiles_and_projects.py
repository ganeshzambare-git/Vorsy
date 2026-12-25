"""Phase 1 tests for profiles, privacy, 14-transition state machine, 8-step engine & BR-001."""

import uuid
from collections.abc import AsyncIterator
from datetime import date

import fakeredis.aioredis
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.exceptions import ConflictError, ForbiddenError, ValidationError
from app.main import create_app
from app.models.identity import User
from app.models.marketplace import Category, Project
from app.models.rbac_audit import AuditLog
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.state_machines import (
    PROJECT_TRANSITION_MATRIX,
    ProjectLifecycleStatus,
    transition_project_state,
)
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


async def _login_helper(
    client: AsyncClient, *, email: str, password: str
) -> tuple[dict[str, str], dict[str, str]]:
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/login", json={"identifier": email, "password": password})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    client.cookies.clear()
    headers = {
        "Authorization": f"Bearer {body['access_token']}",
        "X-CSRF-Token": body["csrf_token"],
        "Cookie": f"vorksy_csrf_token={body['csrf_token']}",
        "Origin": "http://localhost:3000",
    }
    return headers, body


@pytest.fixture
async def phase1_b13_env() -> AsyncIterator[
    tuple[AsyncClient, async_sessionmaker[AsyncSession], list[uuid.UUID]]
]:
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Block 1.3 tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b13-p1",
            "mfa_encryption_key": generate_mfa_encryption_key(),
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 50,
            "otp_phone_limit_count": 30,
        }
    )

    engine = create_engine_from_settings(app_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)

    app = create_app(custom_settings=app_settings)
    app.state.db_engine = engine
    app.state.redis_client = fake_redis

    async def _override_db() -> AsyncIterator[AsyncSession]:
        async with factory() as sess:
            try:
                yield sess
            except Exception:
                await sess.rollback()
                raise

    app.dependency_overrides[get_db_session] = _override_db

    async with factory() as sess:
        await seed_rbac_roles_and_permissions(sess)
        await seed_initial_categories(sess)
        await sess.commit()

    created_user_ids: list[uuid.UUID] = []
    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://testserver",
        headers={"Origin": "http://localhost:3000"},
    ) as client:
        try:
            yield client, factory, created_user_ids
        finally:
            await fake_redis.aclose()
            await engine.dispose()
            if base_settings.test_migration_database_url and created_user_ids:
                mig_settings = app_settings.model_copy(
                    update={"database_url": base_settings.test_migration_database_url}
                )
                mig_engine = create_engine_from_settings(mig_settings)
                async with mig_engine.begin() as conn:
                    for uid in created_user_ids:
                        await conn.execute(
                            text(
                                "DELETE FROM projects WHERE client_id IN "
                                "(SELECT id FROM client_profiles WHERE user_id = :u)"
                            ),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text(
                                "DELETE FROM freelancer_portfolio_items WHERE freelancer_id IN "
                                "(SELECT id FROM freelancer_profiles WHERE user_id = :u)"
                            ),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text(
                                "DELETE FROM freelancer_skills WHERE freelancer_id IN "
                                "(SELECT id FROM freelancer_profiles WHERE user_id = :u)"
                            ),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text(
                                "DELETE FROM freelancer_service_locations WHERE freelancer_id IN "
                                "(SELECT id FROM freelancer_profiles WHERE user_id = :u)"
                            ),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM freelancer_profiles WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM client_profiles WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM user_sessions WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM password_history WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text(
                                "UPDATE users SET status = 'deactivated', deleted_at = now() "
                                "WHERE id = :u"
                            ),
                            {"u": str(uid)},
                        )
                await mig_engine.dispose()


async def _create_active_user(
    factory: async_sessionmaker[AsyncSession],
    *,
    account_type: str,
    created_ids: list[uuid.UUID],
    password: str = "Vorksy#Block13Pass2026!",  # noqa: S107
) -> tuple[uuid.UUID, str]:
    suffix = uuid.uuid4().hex[:8]
    email = f"b13-{account_type}-{suffix}@example.com"
    phone = f"+9198{int(suffix, 16) % 100000000:08d}"
    pw_hash = hash_password(password)
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        user = User(
            email=email,
            phone_e164=phone,
            password_hash=pw_hash,
            account_type=account_type,
            full_name=f"Test {account_type.title()} {suffix}",
            status="active",
        )
        sess.add(user)
        await sess.flush()
        created_ids.append(user.id)
        await sess.commit()
        return user.id, email


async def test_state_machine_all_14_transitions_and_guards(
    phase1_b13_env: tuple[AsyncClient, async_sessionmaker[AsyncSession], list[uuid.UUID]],
) -> None:
    """Verify all 14 approved transitions, invalid transition rejection, and mandatory reasons."""
    assert len(PROJECT_TRANSITION_MATRIX) == 14
    _client, factory, created_ids = phase1_b13_env
    uid, _email = await _create_active_user(factory, account_type="client", created_ids=created_ids)

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        cat_id = (
            await sess.execute(select(Category.id).where(Category.slug == "electrical"))
        ).scalar_one()
        from app.models.profiles import ClientProfile

        cp = ClientProfile(user_id=uid, display_name="SM Test Client")
        sess.add(cp)
        await sess.flush()

        for (from_state, to_state), spec in PROJECT_TRANSITION_MATRIX.items():
            proj = Project(
                client_id=cp.id,
                project_ref=f"VRK-2026-SM{uuid.uuid4().hex[:6].upper()}",
                category_id=cat_id,
                title="State machine verification project",
                description="Testing valid state machine transitions in depth.",
                budget_type="fixed",
                budget_min_minor=10000,
                budget_max_minor=50000,
                status="draft",
                moderation_status="pending",
            )
            if from_state == ProjectLifecycleStatus.UNDER_REVIEW:
                proj.status = "pending_review"
                proj.moderation_status = "pending"
            elif from_state == ProjectLifecycleStatus.CHANGES_REQUESTED:
                proj.status = "draft"
                proj.moderation_status = "changes_requested"
            elif from_state == ProjectLifecycleStatus.PUBLISHED:
                proj.status = "open"
                proj.moderation_status = "approved"

            sess.add(proj)
            await sess.flush()

            actor = next(iter(spec.allowed_actors))
            # Missing required reason fails
            if spec.reason_required:
                with pytest.raises(ValidationError):
                    await transition_project_state(
                        sess,
                        project=proj,
                        target_state=to_state,
                        actor_type=actor,
                        actor_user_id=uid,
                        actor_role="admin",
                        reason="",
                    )

            # Valid transition succeeds
            result = await transition_project_state(
                sess,
                project=proj,
                target_state=to_state,
                actor_type=actor,
                actor_user_id=uid,
                actor_role="admin",
                reason="Verified transition reason" if spec.reason_required else None,
            )
            assert result == to_state

        # Invalid transition (REJECTED -> PUBLISHED) and forbidden actor rejected
        bad_proj = Project(
            client_id=cp.id,
            project_ref=f"VRK-2026-INV{uuid.uuid4().hex[:5].upper()}",
            category_id=cat_id,
            title="Invalid transition check",
            description="Ensuring rejected projects cannot skip directly to published.",
            budget_type="fixed",
            budget_min_minor=1000,
            budget_max_minor=2000,
            status="rejected",
            moderation_status="rejected",
        )
        sess.add(bad_proj)
        await sess.flush()
        with pytest.raises(ConflictError):
            await transition_project_state(
                sess,
                project=bad_proj,
                target_state=ProjectLifecycleStatus.PUBLISHED,
                actor_type="reviewer",
                actor_user_id=uid,
                actor_role="admin",
            )

        draft_proj = Project(
            client_id=cp.id,
            project_ref=f"VRK-2026-FOR{uuid.uuid4().hex[:5].upper()}",
            category_id=cat_id,
            title="Forbidden actor check",
            description="Client cannot directly approve a project under review.",
            budget_type="fixed",
            budget_min_minor=1000,
            budget_max_minor=2000,
            status="pending_review",
            moderation_status="pending",
        )
        sess.add(draft_proj)
        await sess.flush()
        with pytest.raises(ForbiddenError):
            await transition_project_state(
                sess,
                project=draft_proj,
                target_state=ProjectLifecycleStatus.PUBLISHED,
                actor_type="client",
                actor_user_id=uid,
                actor_role="client",
            )
        await sess.rollback()


async def test_client_and_freelancer_profile_privacy_skills_and_portfolio(
    phase1_b13_env: tuple[AsyncClient, async_sessionmaker[AsyncSession], list[uuid.UUID]],
) -> None:
    """Verify client GSTIN/privacy, role isolation, freelancer skills, and portfolio URL safety."""
    client, factory, created_ids = phase1_b13_env
    _, c_email = await _create_active_user(factory, account_type="client", created_ids=created_ids)
    _, f_email = await _create_active_user(
        factory, account_type="freelancer", created_ids=created_ids
    )
    _, f2_email = await _create_active_user(
        factory, account_type="freelancer", created_ids=created_ids
    )

    c_headers, _ = await _login_helper(client, email=c_email, password="Vorksy#Block13Pass2026!")
    f_headers, _ = await _login_helper(client, email=f_email, password="Vorksy#Block13Pass2026!")
    f2_headers, _ = await _login_helper(client, email=f2_email, password="Vorksy#Block13Pass2026!")

    # Freelancer cannot create/read client profile
    assert (
        await client.post(
            "/api/v1/clients/profile",
            headers=f_headers,
            json={"display_name": "Unauthorized"},
        )
    ).status_code == 403

    # Invalid GSTIN rejected
    bad_gstin = await client.post(
        "/api/v1/clients/profile",
        headers=c_headers,
        json={"display_name": "ACME Infra", "gstin": "INVALID123"},
    )
    assert bad_gstin.status_code == 422

    # Valid client profile + GSTIN normalized
    cp_resp = await client.post(
        "/api/v1/clients/profile",
        headers=c_headers,
        json={
            "display_name": "ACME Infra India",
            "company_name": "ACME Infra Pvt Ltd",
            "contact_person": "Rohan Verma",
            "client_type": "business",
            "business_type": "Construction",
            "country_code": "IN",
            "region_state": "Karnataka",
            "city": "Bengaluru",
            "postal_code": "560001",
            "business_address": "12 MG Road, Bengaluru",
            "gstin": "29aabcu9603r1zm",
        },
    )
    assert cp_resp.status_code == 201, cp_resp.text
    cp_body = cp_resp.json()
    assert cp_body["tax_id_last4"] == "R1ZM"
    assert cp_body["gstin_verification_status"] == "format_validated_unverified"
    assert cp_body["share_phone_on_apply"] is False

    # Update privacy preferences
    priv_resp = await client.patch(
        "/api/v1/clients/profile/privacy",
        headers=c_headers,
        json={"share_phone_on_apply": True, "share_address_on_apply": False},
    )
    assert priv_resp.status_code == 200
    assert priv_resp.json()["share_phone_on_apply"] is True
    assert priv_resp.json()["share_address_on_apply"] is False

    # Freelancer profile + skills + portfolio + XSS/javascript URL guard
    fp_resp = await client.post(
        "/api/v1/freelancers/profile",
        headers=f_headers,
        json={
            "full_name": "Vikram Electric",
            "headline": "Licensed Industrial & Commercial Electrician",
            "bio": "<p>10 years HV panel work</p><script>alert(1)</script>",
            "experience_years": 10,
            "availability_status": "available",
            "country_code": "IN",
            "region_state": "Maharashtra",
            "city": "Pune",
            "postal_code": "411001",
            "service_radius_km": 35,
        },
    )
    assert fp_resp.status_code == 201, fp_resp.text
    assert "<script>" not in (fp_resp.json()["bio"] or "")

    skills_resp = await client.put(
        "/api/v1/freelancers/skills",
        headers=f_headers,
        json={
            "skills": [
                {"name": "HT Panel Wiring", "proficiency": "expert", "years_experience": 8},
                {"name": "Solar Inverter Commissioning", "proficiency": "advanced"},
            ]
        },
    )
    assert skills_resp.status_code == 200
    assert len(skills_resp.json()) == 2

    # Reject javascript: external_url
    bad_url_resp = await client.post(
        "/api/v1/freelancers/portfolio",
        headers=f_headers,
        json={
            "title": "Unsafe URL Case",
            "description": "Attempting to store a javascript XSS link in portfolio.",
            "external_url": "javascript:alert(1)",
        },
    )
    assert bad_url_resp.status_code == 422

    ok_port = await client.post(
        "/api/v1/freelancers/portfolio",
        headers=f_headers,
        json={
            "title": "33kV Substation Retrofit",
            "description": (
                "<p>Completed panel retrofit ahead of schedule.</p><script>bad()</script>"
            ),
            "external_url": "https://portfolio.example.com/substation",
            "display_order": 1,
        },
    )
    assert ok_port.status_code == 201, ok_port.text
    item_id = ok_port.json()["id"]
    assert "<script>" not in ok_port.json()["description"]

    # Another freelancer with their own profile cannot modify or delete f1's portfolio
    assert (
        await client.post(
            "/api/v1/freelancers/profile",
            headers=f2_headers,
            json={"headline": "Another Independent Specialist"},
        )
    ).status_code == 201
    assert (
        await client.delete(f"/api/v1/freelancers/portfolio/{item_id}", headers=f2_headers)
    ).status_code == 403
    assert (
        await client.delete(f"/api/v1/freelancers/portfolio/{item_id}", headers=f_headers)
    ).status_code == 204


async def test_eight_step_project_engine_concurrency_and_br001_material_edit(
    phase1_b13_env: tuple[AsyncClient, async_sessionmaker[AsyncSession], list[uuid.UUID]],
) -> None:
    """Verify unique VRK ref, 8-step validation, concurrency, submission, and BR-001 re-review."""
    client, factory, created_ids = phase1_b13_env
    _, c_email = await _create_active_user(factory, account_type="client", created_ids=created_ids)
    _, other_email = await _create_active_user(
        factory, account_type="client", created_ids=created_ids
    )
    _, f_email = await _create_active_user(
        factory, account_type="freelancer", created_ids=created_ids
    )
    c_headers, _ = await _login_helper(client, email=c_email, password="Vorksy#Block13Pass2026!")
    other_headers, _ = await _login_helper(
        client, email=other_email, password="Vorksy#Block13Pass2026!"
    )
    f_headers, _ = await _login_helper(client, email=f_email, password="Vorksy#Block13Pass2026!")

    assert (
        await client.post(
            "/api/v1/clients/profile",
            headers=c_headers,
            json={
                "display_name": "BuildWell Co",
                "city": "Bengaluru",
                "business_address": "Secret Street 99",
            },
        )
    ).status_code == 201

    cats = (await client.get("/api/v1/categories")).json()
    cat_id = cats[0]["id"]

    draft = await client.post(
        "/api/v1/projects",
        headers=c_headers,
        json={"title": "Office Rewiring Upgrade", "category_id": cat_id, "service_mode": "onsite"},
    )
    assert draft.status_code == 201, draft.text
    proj = draft.json()
    project_id = proj["id"]
    assert proj["project_ref"].startswith("VRK-")
    assert proj["lifecycle_status"] == "DRAFT"

    # Cross-client access & edit rejected (RLS hides draft with 404 or ownership returns 403)
    cross_get = await client.get(f"/api/v1/projects/{project_id}", headers=other_headers)
    assert cross_get.status_code in {403, 404}
    assert (
        await client.patch(
            f"/api/v1/projects/{project_id}/steps/1",
            headers=other_headers,
            json={"title": "Hijacked Title", "category_id": cat_id, "service_mode": "onsite"},
        )
    ).status_code in {403, 404}

    # Incomplete submit rejected
    assert (
        await client.post(f"/api/v1/projects/{project_id}/submit", headers=c_headers)
    ).status_code == 422

    # Save Steps 1..8
    ver = proj["version"]
    step_payloads = [
        (
            1,
            {
                "title": "Office Electrical Panel Upgrade",
                "category_id": cat_id,
                "service_mode": "onsite",
            },
        ),
        (
            2,
            {
                "description": (
                    "<p>Replace 3-phase main distribution board.</p><script>xss()</script>"
                ),
                "scope_of_work": "Supply, install, earth-test, and commission 250A MCCB panel.",
                "objectives": "Zero downtime cutover over weekend.",
            },
        ),
        (
            3,
            {
                "country_code": "IN",
                "address_line": "42 Indiranagar 100ft Rd",
                "city": "Bengaluru",
                "region_state": "Karnataka",
                "postal_code": "560038",
                "latitude": "12.9716",
                "longitude": "77.5946",
                "location_confirmed": True,
            },
        ),
        (
            4,
            {
                "estimated_start_date": date(2027, 1, 10).isoformat(),
                "expected_completion_date": date(2027, 1, 25).isoformat(),
            },
        ),
        (5, {"required_skills": ["3-Phase Wiring", "LT Panel"], "experience_level": "expert"}),
    ]
    for step_no, data in step_payloads:
        res = await client.patch(
            f"/api/v1/projects/{project_id}/steps/{step_no}",
            headers=c_headers,
            json={**data, "expected_version": ver},
        )
        assert res.status_code == 200, res.text
        ver = res.json()["version"]

    # Stale expected_version fails with 409
    stale_res = await client.patch(
        f"/api/v1/projects/{project_id}/steps/5",
        headers=c_headers,
        json={
            "required_skills": ["Stale"],
            "experience_level": "expert",
            "expected_version": ver - 1,
        },
    )
    assert stale_res.status_code == 409

    # Financial budget injection on non-admin Step 4 must be rejected (extra=forbid)
    bad_budget_step = await client.patch(
        f"/api/v1/projects/{project_id}/steps/4",
        headers=c_headers,
        json={"budget_max_minor": 999999, "expected_version": ver},
    )
    assert bad_budget_step.status_code == 422

    # Valid Step 6, 7, 8
    r6 = await client.patch(
        f"/api/v1/projects/{project_id}/steps/6",
        headers=c_headers,
        json={
            "milestones": [
                {"title": "Supply & Mount", "sequence_no": 1},
                {"title": "Testing & Handover", "sequence_no": 2},
            ],
            "expected_version": ver,
        },
    )
    assert r6.status_code == 200
    ver = r6.json()["version"]

    r7 = await client.patch(
        f"/api/v1/projects/{project_id}/steps/7",
        headers=c_headers,
        json={"attachment_ids": [], "expected_version": ver},
    )
    assert r7.status_code == 200
    ver = r7.json()["version"]

    r8 = await client.patch(
        f"/api/v1/projects/{project_id}/steps/8",
        headers=c_headers,
        json={"privacy_acknowledged": True, "terms_acknowledged": True, "expected_version": ver},
    )
    assert r8.status_code == 200
    ver = r8.json()["version"]

    # Submit project -> UNDER_REVIEW; duplicate submit blocked
    sub = await client.post(
        f"/api/v1/projects/{project_id}/submit",
        headers=c_headers,
        json={"expected_version": ver},
    )
    assert sub.status_code == 200, sub.text
    assert sub.json()["lifecycle_status"] == "UNDER_REVIEW"
    assert (
        await client.post(f"/api/v1/projects/{project_id}/submit", headers=c_headers)
    ).status_code == 409

    # Simulate Project Reviewer approval into PUBLISHED, verify freelancer cannot see client contact
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        p = (
            await sess.execute(select(Project).where(Project.id == uuid.UUID(project_id)))
        ).scalar_one()
        await transition_project_state(
            sess,
            project=p,
            target_state=ProjectLifecycleStatus.PUBLISHED,
            actor_type="reviewer",
            actor_user_id=None,
            actor_role="admin",
        )
        await sess.commit()

    f_view = await client.get(f"/api/v1/projects/{project_id}", headers=f_headers)
    assert f_view.status_code == 200
    assert f_view.json()["lifecycle_status"] == "PUBLISHED"
    assert f_view.json()["address_line"] is None
    assert f_view.json()["client_contact"]["phone_e164"] is None
    assert f_view.json()["client_contact"]["business_address"] is None

    # Non-material edit preserves PUBLISHED status
    non_mat = await client.put(
        f"/api/v1/projects/{project_id}",
        headers=c_headers,
        json={"qualifications": "Licensed Wireman Class A"},
    )
    assert non_mat.status_code == 200
    assert non_mat.json()["lifecycle_status"] == "PUBLISHED"
    assert non_mat.json()["reverted_to_review"] is False

    # BR-001 Material edit reverts PUBLISHED -> UNDER_REVIEW and records audit log
    mat = await client.put(
        f"/api/v1/projects/{project_id}",
        headers=c_headers,
        json={"scope_of_work": "Supply, install, earth-test, and commission 400A MCCB panel."},
    )
    assert mat.status_code == 200
    assert mat.json()["lifecycle_status"] == "UNDER_REVIEW"
    assert mat.json()["reverted_to_review"] is True

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        br_log = (
            await sess.execute(
                select(AuditLog).where(
                    AuditLog.entity_id == uuid.UUID(project_id),
                    AuditLog.action == "project.material_edit_reversion",
                )
            )
        ).scalar_one_or_none()
        assert br_log is not None
        assert "scope_of_work" in (br_log.after_state or {}).get("changed_fields", [])
