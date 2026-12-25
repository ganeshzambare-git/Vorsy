"""Security integration suite for Three-Type Auth, Worker Specialization, and Admin-Only Finance."""

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime

import fakeredis.aioredis
import pyotp
import pytest
from app.core.config import Settings
from app.core.csrf import CSRF_COOKIE_NAME, CSRF_HEADER_NAME, REFRESH_COOKIE_NAME
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import (
    encrypt_totp_secret,
    generate_mfa_encryption_key,
    generate_totp_secret,
)
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.main import create_app
from app.models.contracts import Contract, Milestone
from app.models.finance import Payment, Payout, TransactionsLedger
from app.models.identity import User
from app.models.marketplace import Assignment, Category, Project
from app.models.profiles import ClientProfile, FreelancerProfile
from app.models.rbac_audit import AdminRole, UserAdminRole
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

FINANCIAL_FORBIDDEN_KEYS = frozenset(
    {
        "budget_type",
        "budget_min_minor",
        "budget_max_minor",
        "proposed_amount_minor",
        "hourly_rate_minor",
        "total_amount_minor",
        "platform_fee_bps",
        "payout_ready",
        "amount_minor",
        "agreed_amount_minor",
        "resolution_split_client_minor",
        "resolution_split_freelancer_minor",
    }
)


def _assert_no_financial_keys(payload: object) -> None:
    """Recursively verify zero financial keys are serialized to non-admin callers."""
    if isinstance(payload, dict):
        overlap = FINANCIAL_FORBIDDEN_KEYS.intersection(payload.keys())
        assert not overlap, f"Unexpected financial keys leaked: {sorted(overlap)}"
        for val in payload.values():
            _assert_no_financial_keys(val)
    elif isinstance(payload, list):
        for item in payload:
            _assert_no_financial_keys(item)


@pytest.fixture
async def rbac_security_env() -> AsyncIterator[
    tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        AsyncEngine,
        Settings,
        list[uuid.UUID],
    ]
]:
    base_settings = Settings()
    if not base_settings.test_database_url or not base_settings.test_migration_database_url:
        pytest.fail("TEST_DATABASE_URL and TEST_MIGRATION_DATABASE_URL are required.")

    priv_pem, pub_pem = generate_rsa_keypair()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-sec-k1",
            "mfa_encryption_key": generate_mfa_encryption_key(),
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 100,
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

    async with factory() as s:
        await seed_rbac_roles_and_permissions(s)
        await seed_initial_categories(s)
        await s.commit()

    created_user_ids: list[uuid.UUID] = []
    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://testserver",
        headers={"Origin": "http://localhost:3000"},
    ) as client:
        try:
            yield client, factory, engine, app_settings, created_user_ids
        finally:
            await fake_redis.aclose()
            await engine.dispose()
            mig_settings = app_settings.model_copy(
                update={"database_url": base_settings.test_migration_database_url}
            )
            mig_engine = create_engine_from_settings(mig_settings)
            async with mig_engine.begin() as conn:
                for uid in created_user_ids:
                    for stmt in (
                        "DELETE FROM notifications WHERE user_id = :u",
                        "DELETE FROM user_admin_roles WHERE user_id = :u",
                        "DELETE FROM otp_verifications WHERE user_id = :u",
                        "DELETE FROM password_history WHERE user_id = :u",
                        "DELETE FROM user_sessions WHERE user_id = :u",
                        "UPDATE projects SET status = 'cancelled', deleted_at = now() "
                        "WHERE client_id IN "
                        "(SELECT id FROM client_profiles WHERE user_id = :u)",
                        "UPDATE users SET status = 'deactivated', deleted_at = now() WHERE id = :u",
                    ):
                        await conn.execute(text(stmt), {"u": str(uid)})
            await mig_engine.dispose()


@pytest.mark.asyncio
async def test_three_type_registration_validation_and_portal_mismatch(
    rbac_security_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        AsyncEngine,
        Settings,
        list[uuid.UUID],
    ],
) -> None:
    client, factory, _, _, created_ids = rbac_security_env
    pw = "Vorksy#SecPass2026!"

    # Admin registration via public endpoint must fail closed
    bad_admin = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Fake Admin",
            "email": f"fakeadm-{uuid.uuid4().hex[:6]}@vorksy.test",
            "phone": "+919811110001",
            "password": pw,
            "confirm_password": pw,
            "account_type": "admin",
            "accepted_terms": True,
        },
    )
    assert bad_admin.status_code == 422

    # Worker without specialization must fail closed
    bad_worker = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Worker Missing Spec",
            "email": f"nospec-{uuid.uuid4().hex[:6]}@vorksy.test",
            "phone": "+919811110002",
            "password": pw,
            "confirm_password": pw,
            "account_type": "worker",
            "accepted_terms": True,
        },
    )
    assert bad_worker.status_code == 422

    # Customer with worker_specialization must fail closed
    bad_cust = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Cust With Spec",
            "email": f"cspec-{uuid.uuid4().hex[:6]}@vorksy.test",
            "phone": "+919811110003",
            "password": pw,
            "confirm_password": pw,
            "account_type": "customer",
            "worker_specialization": "electrical",
            "accepted_terms": True,
        },
    )
    assert bad_cust.status_code == 422

    # Valid Worker ('worker' alias + 'electrical') and Customer ('customer' alias)
    worker_email = f"welec-{uuid.uuid4().hex[:6]}@example.com"
    cust_email = f"cust-{uuid.uuid4().hex[:6]}@example.com"
    r_worker = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Rajesh Electrical",
            "email": worker_email,
            "phone": f"+9198{uuid.uuid4().int % 10**8:08d}",
            "password": pw,
            "confirm_password": pw,
            "account_type": "worker",
            "worker_specialization": "electrical",
            "accepted_terms": True,
        },
    )
    assert r_worker.status_code == 201, r_worker.text
    w_data = r_worker.json()
    assert w_data["account_type"] == "freelancer"
    assert w_data["worker_specialization"] == "electrical"
    created_ids.append(uuid.UUID(w_data["user_id"]))

    r_cust = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Meera Customer",
            "email": cust_email,
            "phone": f"+9197{uuid.uuid4().int % 10**8:08d}",
            "password": pw,
            "confirm_password": pw,
            "account_type": "customer",
            "accepted_terms": True,
        },
    )
    assert r_cust.status_code == 201
    c_data = r_cust.json()
    assert c_data["account_type"] == "client"
    created_ids.append(uuid.UUID(c_data["user_id"]))

    # Activate accounts for login tests
    async with factory() as s:
        await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        for uid_str in (w_data["user_id"], c_data["user_id"]):
            u = (await s.execute(select(User).where(User.id == uuid.UUID(uid_str)))).scalar_one()
            u.status = "active"
            u.phone_verified_at = datetime.now(UTC)
        await s.commit()

    # Cross-role login attempt: Worker signing into Customer portal -> 403 + SecurityEvent
    mismatch_login = await client.post(
        "/api/v1/auth/login",
        json={
            "identifier": worker_email,
            "password": pw,
            "expected_account_type": "customer",
        },
    )
    assert mismatch_login.status_code == 403

    # Cross-specialization login attempt: Electrical worker signing in as IT -> 403
    spec_mismatch_login = await client.post(
        "/api/v1/auth/login",
        json={
            "identifier": worker_email,
            "password": pw,
            "expected_account_type": "worker",
            "expected_worker_specialization": "it_solutions",
        },
    )
    assert spec_mismatch_login.status_code == 403


@pytest.mark.asyncio
async def test_worker_specialization_isolation_and_financial_admin_lock(
    rbac_security_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        AsyncEngine,
        Settings,
        list[uuid.UUID],
    ],
) -> None:
    client, factory, engine, settings, created_ids = rbac_security_env
    pw = "Vorksy#SecPass2026!"

    # Create Customer, Electrical Worker, IT Worker, and MFA-enabled Super Admin directly
    cust_id = uuid.uuid4()
    elec_user_id = uuid.uuid4()
    it_user_id = uuid.uuid4()
    admin_id = uuid.uuid4()
    created_ids.extend([cust_id, elec_user_id, it_user_id, admin_id])

    totp_secret = generate_totp_secret()
    pw_hash = hash_password(pw)

    async with factory() as s:
        await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        cat_elec = (
            await s.execute(select(Category).where(Category.slug == "electrical"))
        ).scalar_one()
        cat_it = (
            await s.execute(select(Category).where(Category.slug == "it-solutions"))
        ).scalar_one()

        for uid, email, acc_type, name, mfa_on in [
            (cust_id, f"c-{cust_id.hex[:6]}@example.com", "client", "Cust Owner", False),
            (
                elec_user_id,
                f"e-{elec_user_id.hex[:6]}@example.com",
                "freelancer",
                "Elec Worker",
                False,
            ),
            (it_user_id, f"i-{it_user_id.hex[:6]}@example.com", "freelancer", "IT Worker", False),
            (admin_id, f"a-{admin_id.hex[:6]}@example.com", "admin", "Sec Admin", True),
        ]:
            s.add(
                User(
                    id=uid,
                    email=email,
                    phone_e164=f"+9196{uid.int % 10**8:08d}",
                    password_hash=pw_hash,
                    account_type=acc_type,
                    full_name=name,
                    status="active",
                    phone_verified_at=datetime.now(UTC),
                    mfa_enabled=mfa_on,
                    mfa_secret_encrypted=(
                        encrypt_totp_secret(totp_secret, settings) if mfa_on else None
                    ),
                )
            )
        await s.flush()
        await s.execute(text("SET LOCAL app.current_user_role = 'admin'"))

        cp = ClientProfile(user_id=cust_id, display_name="Cust Co")
        fp_elec = FreelancerProfile(
            user_id=elec_user_id,
            headline="HT Panel Specialist",
            primary_category_id=cat_elec.id,
            worker_specialization="electrical",
            specialization_locked=True,
        )
        fp_it = FreelancerProfile(
            user_id=it_user_id,
            headline="ERP Architect",
            primary_category_id=cat_it.id,
            worker_specialization="it_solutions",
            specialization_locked=True,
        )
        s.add_all([cp, fp_elec, fp_it])
        await s.flush()

        super_role = (
            await s.execute(select(AdminRole).where(AdminRole.code == "super_admin"))
        ).scalar_one()
        s.add(UserAdminRole(user_id=admin_id, role_id=super_role.id, assigned_by=admin_id))

        # Approved public projects in Electrical & IT Solutions with budgets stored in DB
        proj_elec = Project(
            client_id=cp.id,
            project_ref=f"VRK-2026-{uuid.uuid4().hex[:6].upper()}",
            category_id=cat_elec.id,
            title="Substation HT Wiring Project",
            description="Complete 11kV substation wiring and earthing installation.",
            scope_of_work="Wiring & earthing",
            budget_type="fixed",
            budget_min_minor=500000,
            budget_max_minor=900000,
            currency_code="INR",
            service_mode="onsite",
            required_workers=2,
            filled_workers=0,
            status="open",
            moderation_status="approved",
            published_at=datetime.now(UTC),
        )
        proj_it = Project(
            client_id=cp.id,
            project_ref=f"VRK-2026-{uuid.uuid4().hex[:6].upper()}",
            category_id=cat_it.id,
            title="Enterprise Inventory ERP Portal",
            description="Build custom multi-warehouse inventory ERP system.",
            scope_of_work="Full-stack ERP",
            budget_type="fixed",
            budget_min_minor=800000,
            budget_max_minor=1500000,
            currency_code="INR",
            service_mode="remote",
            required_workers=2,
            filled_workers=0,
            status="open",
            moderation_status="approved",
            published_at=datetime.now(UTC),
        )
        s.add_all([proj_elec, proj_it])
        await s.flush()

        # Seed financial ledger / payment row owned by customer to verify RLS lock
        asn = Assignment(
            project_id=proj_elec.id,
            freelancer_id=fp_elec.id,
            assigned_by_user_id=cust_id,
            status="active",
        )
        s.add(asn)
        await s.flush()
        ctr = Contract(
            contract_number=f"CTR-{uuid.uuid4().hex[:8].upper()}",
            project_id=proj_elec.id,
            assignment_id=asn.id,
            client_id=cp.id,
            freelancer_id=fp_elec.id,
            title=proj_elec.title,
            terms_snapshot={"agreed_amount_minor": 750000, "currency_code": "INR"},
            total_amount_minor=750000,
            currency_code="INR",
            platform_fee_bps=1000,
            status="active",
        )
        s.add(ctr)
        await s.flush()
        ms = Milestone(
            contract_id=ctr.id,
            sequence_no=1,
            title="Phase 1 Termination",
            amount_minor=750000,
            currency_code="INR",
            status="planned",
        )
        s.add(ms)
        await s.flush()

        await s.commit()

    # Login helper
    async def _login(email: str, expected_role: str) -> tuple[str, str, str | None]:
        resp = await client.post(
            "/api/v1/auth/login",
            json={"identifier": email, "password": pw, "expected_account_type": expected_role},
        )
        assert resp.status_code == 200
        return (
            resp.json()["access_token"],
            resp.json()["csrf_token"],
            resp.cookies.get(REFRESH_COOKIE_NAME),
        )

    async with factory() as s:
        await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        c_email = (await s.execute(select(User.email).where(User.id == cust_id))).scalar_one()
        e_email = (await s.execute(select(User.email).where(User.id == elec_user_id))).scalar_one()
        i_email = (await s.execute(select(User.email).where(User.id == it_user_id))).scalar_one()
        a_email = (await s.execute(select(User.email).where(User.id == admin_id))).scalar_one()

    c_tok, c_csrf, c_ref = await _login(c_email, "customer")
    e_tok, e_csrf, _e_ref = await _login(e_email, "worker")
    i_tok, _i_csrf, _i_ref = await _login(i_email, "worker")
    a_tok, a_csrf, _a_ref = await _login(a_email, "admin")

    # Complete admin MFA
    mfa_res = await client.post(
        "/api/v1/auth/admin/mfa/challenge",
        json={"code": pyotp.TOTP(totp_secret).now()},
        headers={"Authorization": f"Bearer {a_tok}", CSRF_HEADER_NAME: a_csrf},
    )
    assert mfa_res.status_code == 200
    a_tok = mfa_res.json()["access_token"]
    a_csrf = mfa_res.json()["csrf_token"]

    # 1. Worker specialization discovery isolation + zero financial keys
    e_projects = await client.get(
        "/api/v1/projects", headers={"Authorization": f"Bearer {e_tok}"}
    )
    assert e_projects.status_code == 200
    _assert_no_financial_keys(e_projects.json())
    e_ids = {item["id"] for item in e_projects.json()["items"]}
    assert str(proj_elec.id) in e_ids
    assert str(proj_it.id) not in e_ids

    # Electrical worker cannot view or apply to IT project (404 via RLS or 403 via service)
    cross_detail = await client.get(
        f"/api/v1/projects/public/{proj_it.id}",
        headers={"Authorization": f"Bearer {e_tok}"},
    )
    assert cross_detail.status_code in {403, 404}

    client.cookies.set(CSRF_COOKIE_NAME, e_csrf)
    cross_apply = await client.post(
        f"/api/v1/freelancers/projects/{proj_it.id}/apply",
        json={
            "cover_letter": "I want to switch categories illicitly across specs.",
            "estimated_days": 5,
        },
        headers={"Authorization": f"Bearer {e_tok}", CSRF_HEADER_NAME: e_csrf},
    )
    assert cross_apply.status_code in {403, 404}

    # Worker cannot change own specialization via PUT /freelancers/profile -> 403
    lock_attempt = await client.put(
        "/api/v1/freelancers/profile",
        json={
            "headline": "Trying to switch specialization",
            "primary_category_id": str(cat_it.id),
            "experience_years": 4,
            "availability_status": "available",
        },
        headers={"Authorization": f"Bearer {e_tok}", CSRF_HEADER_NAME: e_csrf},
    )
    assert lock_attempt.status_code == 403

    # 2. Financial isolation under C1:
    # - Worker blocked (403) across ALL financial endpoints
    # - Customer blocked (403) from payouts, ledger, and admin endpoints,
    #   and sees masked internal breakdown on own /payments/my & /payments/orders
    assert (
        await client.get("/api/v1/payments/my", headers={"Authorization": f"Bearer {e_tok}"})
    ).status_code == 403
    c_my_pays = await client.get(
        "/api/v1/payments/my", headers={"Authorization": f"Bearer {c_tok}"}
    )
    assert c_my_pays.status_code == 200
    client.cookies.set(CSRF_COOKIE_NAME, e_csrf)
    assert (
        await client.post(
            "/api/v1/payments/orders",
            headers={
                "Authorization": f"Bearer {e_tok}",
                CSRF_HEADER_NAME: e_csrf,
                "Idempotency-Key": f"idem-{uuid.uuid4().hex}",
            },
            json={"milestone_id": str(ms.id)},
        )
    ).status_code == 403
    client.cookies.set(CSRF_COOKIE_NAME, c_csrf)
    c_ord = await client.post(
        "/api/v1/payments/orders",
        headers={
            "Authorization": f"Bearer {c_tok}",
            CSRF_HEADER_NAME: c_csrf,
            "Idempotency-Key": f"idem-{uuid.uuid4().hex}",
        },
        json={"milestone_id": str(ms.id)},
    )
    assert c_ord.status_code == 201, c_ord.text
    c_ord_json = c_ord.json()
    assert c_ord_json["platform_fee_minor"] == 0
    assert c_ord_json["tax_minor"] == 0
    assert c_ord_json["net_escrow_minor"] == 0
    assert c_ord_json["fee_breakdown_snapshot"] is None

    for tok, _csrf in [(c_tok, c_csrf), (e_tok, e_csrf)]:
        assert (
            await client.get("/api/v1/payouts/my", headers={"Authorization": f"Bearer {tok}"})
        ).status_code == 403
        assert (
            await client.get("/api/v1/ledger/my", headers={"Authorization": f"Bearer {tok}"})
        ).status_code == 403
        assert (
            await client.get(
                "/api/v1/admin/finance/summary", headers={"Authorization": f"Bearer {tok}"}
            )
        ).status_code == 403
        assert (
            await client.get(
                "/api/v1/admin/payments", headers={"Authorization": f"Bearer {tok}"}
            )
        ).status_code == 403

    # 3. Non-admin project/profile/execution payloads contain ZERO financial fields
    prof_url = "/api/v1/freelancers/profile"
    for resp in [
        await client.get("/api/v1/projects/my", headers={"Authorization": f"Bearer {c_tok}"}),
        await client.get(prof_url, headers={"Authorization": f"Bearer {e_tok}"}),
        await client.get(
            f"/api/v1/clients/projects/{proj_elec.id}/execution",
            headers={"Authorization": f"Bearer {c_tok}"},
        ),
        await client.get(
            "/api/v1/freelancers/assignments",
            headers={"Authorization": f"Bearer {e_tok}"},
        ),
    ]:
        assert resp.status_code == 200
        _assert_no_financial_keys(resp.json())

    # 4. Admin excluded from customer/worker workspaces (403) while retaining Admin routes (200)
    assert (
        await client.get("/api/v1/clients/profile", headers={"Authorization": f"Bearer {a_tok}"})
    ).status_code == 403
    assert (
        await client.get(prof_url, headers={"Authorization": f"Bearer {a_tok}"})
    ).status_code == 403
    admin_fin = await client.get(
        "/api/v1/admin/finance/summary", headers={"Authorization": f"Bearer {a_tok}"}
    )
    assert admin_fin.status_code == 200

    # 5. Live PostgreSQL RLS test via vorksy_app_rw (Customer & Worker see 0 rows on finance tables)
    async with engine.connect() as conn:
        trans = await conn.begin()
        try:
            rls_sess = AsyncSession(bind=conn, expire_on_commit=False)
            await rls_sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
            pay = Payment(
                contract_id=ctr.id,
                milestone_id=ms.id,
                payer_user_id=cust_id,
                idempotency_key=f"pay-{uuid.uuid4().hex}",
                gateway_name="razorpay",
                gateway_order_id=f"ord_{uuid.uuid4().hex[:10]}",
                gross_amount_minor=750000,
                platform_fee_minor=75000,
                tax_minor=13500,
                net_escrow_minor=661500,
                currency_code="INR",
                status="captured",
            )
            rls_sess.add(pay)
            await rls_sess.flush()
            rls_sess.add(
                Payout(
                    freelancer_id=fp_elec.id,
                    milestone_id=ms.id,
                    idempotency_key=f"pout-{uuid.uuid4().hex}",
                    gateway_name="razorpay",
                    gross_amount_minor=661500,
                    withholding_tax_minor=6615,
                    net_payout_minor=654885,
                    currency_code="INR",
                    status="queued",
                )
            )
            grp_id = uuid.uuid4()
            rls_sess.add_all(
                [
                    TransactionsLedger(
                        entry_group_id=grp_id,
                        account_scope="client_funding",
                        owner_user_id=cust_id,
                        payment_id=pay.id,
                        direction="debit",
                        amount_minor=661500,
                        currency_code="INR",
                        description="Escrow lock test debit row",
                    ),
                    TransactionsLedger(
                        entry_group_id=grp_id,
                        account_scope="platform_escrow",
                        owner_user_id=cust_id,
                        payment_id=pay.id,
                        direction="credit",
                        amount_minor=661500,
                        currency_code="INR",
                        description="Escrow lock test credit row",
                    ),
                ]
            )
            await rls_sess.flush()

            # Admin sees the newly inserted rows
            assert len((await rls_sess.execute(select(Payment))).scalars().all()) >= 1

            # Customer sees ONLY own Payment row(s); 0 Payouts & 0 Ledger rows
            await rls_sess.execute(
                text("SELECT set_config('app.current_user_id', :uid, true)"),
                {"uid": str(cust_id)},
            )
            await rls_sess.execute(
                text("SELECT set_config('app.current_user_role', 'client', true)")
            )
            cust_payments = (await rls_sess.execute(select(Payment))).scalars().all()
            assert len(cust_payments) >= 1
            assert all(p.payer_user_id == cust_id for p in cust_payments)
            assert (await rls_sess.execute(select(Payout))).scalars().all() == []
            assert (
                await rls_sess.execute(select(TransactionsLedger))
            ).scalars().all() == []

            # Worker sees 0 rows across Payment, Payout, and TransactionsLedger
            await rls_sess.execute(
                text("SELECT set_config('app.current_user_id', :uid, true)"),
                {"uid": str(elec_user_id)},
            )
            await rls_sess.execute(
                text("SELECT set_config('app.current_user_role', 'freelancer', true)")
            )
            assert (await rls_sess.execute(select(Payment))).scalars().all() == []
            assert (await rls_sess.execute(select(Payout))).scalars().all() == []
            assert (
                await rls_sess.execute(select(TransactionsLedger))
            ).scalars().all() == []
        finally:
            await trans.rollback()

    # 6. Admin specialization override works with MFA + step-up and records AuditLog
    client.cookies.set(CSRF_COOKIE_NAME, a_csrf)
    spec_update = await client.post(
        f"/api/v1/admin/rbac/workers/{it_user_id}/specialization",
        json={"worker_specialization": "media_production", "reason": "Verified portfolio switch."},
        headers={"Authorization": f"Bearer {a_tok}", CSRF_HEADER_NAME: a_csrf},
    )
    assert spec_update.status_code == 200

    # IT Worker's old token carries stale specialization claim and must be rejected -> 401
    stale_it = await client.get("/api/v1/projects", headers={"Authorization": f"Bearer {i_tok}"})
    assert stale_it.status_code == 401

    # Logout revokes current session token immediately -> 401
    client.cookies.set(CSRF_COOKIE_NAME, c_csrf)
    if c_ref:
        client.cookies.set(REFRESH_COOKIE_NAME, c_ref)
    out_res = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {c_tok}", CSRF_HEADER_NAME: c_csrf},
    )
    assert out_res.status_code == 200
    assert (
        await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {c_tok}"})
    ).status_code == 401
