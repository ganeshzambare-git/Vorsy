import { SITE_CONFIG } from "@/config/navigation";
import { apiRequest } from "@/lib/apiclient";
import { useAuthStore } from "@/stores/use-auth-store";
import type {
  AdminAuditLogListResponse,
  AdminLedgerListResponse,
  AdminOverviewResponse,
  AdminPaymentListResponse,
  AdminProjectHistoryResponse,
  AdminProjectResponse,
  ApplicationDecisionResponse,
  ApplicationResponse,
  CategoryResponse,
  ClientProfileResponse,
  ClientProjectApplicantsResponse,
  ContactRevealResponse,
  ContractExecutionDetailOut,
  DisputeResponse,
  DraftMilestoneItem,
  FinanceSummaryResponse,
  FreelancerProfileResponse,
  FreelancerSkillResponse,
  LedgerEntryResponse,
  MilestoneOut,
  ModerationQueueListResponse,
  NotificationListResponse,
  NotificationResponse,
  PaymentOrderResponse,
  PaymentResponse,
  PayoutResponse,
  PortfolioItemResponse,
  ProjectListResponse,
  ProjectPublicDetailOut,
  ProjectPublicListResponse,
  ProjectResponse,
  RefundResponse,
  ReviewDimensions,
  ReviewResponse,
  UploadDownloadResponse,
  UploadPresignResponse,
  UploadStatusResponse,
} from "@/types/marketplace";

export const marketplaceApi = {
  listCategories(includeInactive = false): Promise<CategoryResponse[]> {
    const query = includeInactive ? "?include_inactive=true" : "";
    return apiRequest<CategoryResponse[]>(`/categories${query}`, { skipAuth: true });
  },

  getCategory(categoryId: string): Promise<CategoryResponse> {
    return apiRequest<CategoryResponse>(`/categories/${categoryId}`, { skipAuth: true });
  },

  // --- Client Profile ---
  getClientProfile(): Promise<ClientProfileResponse> {
    return apiRequest<ClientProfileResponse>("/clients/profile");
  },

  createClientProfile(payload: Record<string, unknown>): Promise<ClientProfileResponse> {
    return apiRequest<ClientProfileResponse>("/clients/profile", {
      method: "POST",
      body: payload,
    });
  },

  updateClientProfile(payload: Record<string, unknown>): Promise<ClientProfileResponse> {
    return apiRequest<ClientProfileResponse>("/clients/profile", {
      method: "PUT",
      body: payload,
    });
  },

  updateClientPrivacy(payload: {
    share_phone_on_apply: boolean;
    share_address_on_apply: boolean;
  }): Promise<ClientProfileResponse> {
    return apiRequest<ClientProfileResponse>("/clients/profile/privacy", {
      method: "PATCH",
      body: payload,
    });
  },

  // --- Freelancer Profile, Skills & Portfolio ---
  getFreelancerProfile(): Promise<FreelancerProfileResponse> {
    return apiRequest<FreelancerProfileResponse>("/freelancers/profile");
  },

  createFreelancerProfile(payload: Record<string, unknown>): Promise<FreelancerProfileResponse> {
    return apiRequest<FreelancerProfileResponse>("/freelancers/profile", {
      method: "POST",
      body: payload,
    });
  },

  updateFreelancerProfile(payload: Record<string, unknown>): Promise<FreelancerProfileResponse> {
    return apiRequest<FreelancerProfileResponse>("/freelancers/profile", {
      method: "PUT",
      body: payload,
    });
  },

  getFreelancerSkills(): Promise<FreelancerSkillResponse[]> {
    return apiRequest<FreelancerSkillResponse[]>("/freelancers/skills");
  },

  updateFreelancerSkills(
    skills: Array<{
      skill_id?: string | null;
      name?: string | null;
      category_id?: string | null;
      proficiency: string;
      years_experience: number;
    }>,
  ): Promise<FreelancerSkillResponse[]> {
    return apiRequest<FreelancerSkillResponse[]>("/freelancers/skills", {
      method: "PUT",
      body: { skills },
    });
  },

  listFreelancerPortfolio(): Promise<PortfolioItemResponse[]> {
    return apiRequest<PortfolioItemResponse[]>("/freelancers/portfolio");
  },

  createPortfolioItem(payload: Record<string, unknown>): Promise<PortfolioItemResponse> {
    return apiRequest<PortfolioItemResponse>("/freelancers/portfolio", {
      method: "POST",
      body: payload,
    });
  },

  updatePortfolioItem(itemId: string, payload: Record<string, unknown>): Promise<PortfolioItemResponse> {
    return apiRequest<PortfolioItemResponse>(`/freelancers/portfolio/${itemId}`, {
      method: "PUT",
      body: payload,
    });
  },

  deletePortfolioItem(itemId: string): Promise<void> {
    return apiRequest<void>(`/freelancers/portfolio/${itemId}`, { method: "DELETE" });
  },

  // --- Projects & 8-Step Wizard ---
  listMyProjects(params: {
    status?: string;
    search?: string;
    page?: number;
    page_size?: number;
  }): Promise<ProjectListResponse> {
    const sp = new URLSearchParams();
    if (params.status && params.status !== "ALL") sp.set("status", params.status);
    if (params.search?.trim()) sp.set("search", params.search.trim());
    if (params.page) sp.set("page", String(params.page));
    if (params.page_size) sp.set("page_size", String(params.page_size));
    const qs = sp.toString();
    return apiRequest<ProjectListResponse>(`/projects/my${qs ? `?${qs}` : ""}`);
  },

  createProjectDraft(payload: {
    title: string;
    category_id: string;
    subcategory_id?: string | null;
    service_mode: string;
    description?: string | null;
  }): Promise<ProjectResponse> {
    return apiRequest<ProjectResponse>("/projects", {
      method: "POST",
      body: payload,
    });
  },

  getProject(projectId: string): Promise<ProjectResponse> {
    return apiRequest<ProjectResponse>(`/projects/${projectId}`);
  },

  patchProjectStep(
    projectId: string,
    step: number,
    payload: Record<string, unknown>,
  ): Promise<ProjectResponse> {
    return apiRequest<ProjectResponse>(`/projects/${projectId}/steps/${step}`, {
      method: "PATCH",
      body: payload,
    });
  },

  saveMilestonesStep(
    projectId: string,
    milestones: DraftMilestoneItem[],
    expectedVersion?: number,
  ): Promise<ProjectResponse> {
    return apiRequest<ProjectResponse>(`/projects/${projectId}/steps/6`, {
      method: "PATCH",
      body: {
        milestones,
        ...(expectedVersion ? { expected_version: expectedVersion } : {}),
      },
    });
  },

  submitProject(
    projectId: string,
    payload: {
      privacy_acknowledged?: boolean;
      terms_acknowledged?: boolean;
      expected_version?: number;
    },
  ): Promise<ProjectResponse> {
    return apiRequest<ProjectResponse>(`/projects/${projectId}/submit`, {
      method: "POST",
      body: payload,
    });
  },

  // --- Uploads (Quarantine -> Scan -> Clean Download) ---
  presignUpload(payload: {
    entity_type: "project" | "portfolio" | "application" | "milestone_submission" | "dispute" | "kyc_verification";
    entity_id?: string | null;
    filename: string;
    mime_type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
    size_bytes: number;
  }): Promise<UploadPresignResponse> {
    return apiRequest<UploadPresignResponse>("/uploads/presign", {
      method: "POST",
      body: payload,
    });
  },

  async uploadBytesToPresignedUrl(presign: UploadPresignResponse, file: File): Promise<void> {
    const response = await fetch(presign.upload_url, {
      method: "PUT",
      headers: presign.required_headers,
      body: file,
    });
    if (!response.ok) {
      throw new Error(`Storage upload failed with HTTP ${response.status}.`);
    }
  },

  completeUpload(uploadId: string, expectedSha256?: string | null): Promise<UploadStatusResponse> {
    return apiRequest<UploadStatusResponse>(`/uploads/${uploadId}/complete`, {
      method: "POST",
      body: expectedSha256 ? { expected_sha256: expectedSha256 } : {},
    });
  },

  getUploadStatus(uploadId: string): Promise<UploadStatusResponse> {
    return apiRequest<UploadStatusResponse>(`/uploads/${uploadId}/status`);
  },

  getUploadDownload(uploadId: string): Promise<UploadDownloadResponse> {
    return apiRequest<UploadDownloadResponse>(`/uploads/${uploadId}/download`);
  },

  getUploadProcessedPreview(uploadId: string): Promise<UploadDownloadResponse> {
    return apiRequest<UploadDownloadResponse>(`/uploads/${uploadId}/processed`);
  },

  deleteUpload(uploadId: string): Promise<void> {
    return apiRequest<void>(`/uploads/${uploadId}`, { method: "DELETE" });
  },

  // --- Admin Moderation ---
  getAdminOverview(): Promise<AdminOverviewResponse> {
    return apiRequest<AdminOverviewResponse>("/admin/overview");
  },

  listAdminAuditLogs(params: {
    entity_type?: string;
    entity_id?: string;
    action?: string;
    page?: number;
    page_size?: number;
  } = {}): Promise<AdminAuditLogListResponse> {
    const sp = new URLSearchParams();
    if (params.entity_type) sp.set("entity_type", params.entity_type);
    if (params.entity_id) sp.set("entity_id", params.entity_id);
    if (params.action) sp.set("action", params.action);
    if (params.page) sp.set("page", String(params.page));
    if (params.page_size) sp.set("page_size", String(params.page_size));
    const qs = sp.toString();
    return apiRequest<AdminAuditLogListResponse>(`/admin/audit-logs${qs ? `?${qs}` : ""}`);
  },

  listAdminProjects(params: {
    status?: string;
    search?: string;
    page?: number;
    page_size?: number;
  }): Promise<ModerationQueueListResponse> {
    const sp = new URLSearchParams();
    if (params.status) sp.set("status", params.status);
    if (params.search?.trim()) sp.set("search", params.search.trim());
    if (params.page) sp.set("page", String(params.page));
    if (params.page_size) sp.set("page_size", String(params.page_size));
    const qs = sp.toString();
    return apiRequest<ModerationQueueListResponse>(`/admin/projects/pending${qs ? `?${qs}` : ""}`);
  },

  getAdminProject(projectId: string): Promise<AdminProjectResponse> {
    return apiRequest<AdminProjectResponse>(`/admin/projects/${projectId}`);
  },

  approveAdminProject(
    projectId: string,
    payload: { notes?: string; expected_version?: number },
  ): Promise<AdminProjectResponse> {
    return apiRequest<AdminProjectResponse>(`/admin/projects/${projectId}/approve`, {
      method: "POST",
      body: payload,
    });
  },

  requestChangesAdminProject(
    projectId: string,
    payload: { reason_code?: string; notes: string; change_items: string[]; expected_version?: number },
  ): Promise<AdminProjectResponse> {
    return apiRequest<AdminProjectResponse>(`/admin/projects/${projectId}/request-changes`, {
      method: "POST",
      body: payload,
    });
  },

  rejectAdminProject(
    projectId: string,
    payload: { reason_code?: string; notes: string; expected_version?: number },
  ): Promise<AdminProjectResponse> {
    return apiRequest<AdminProjectResponse>(`/admin/projects/${projectId}/reject`, {
      method: "POST",
      body: payload,
    });
  },

  assignAdminProjectReviewer(
    projectId: string,
    payload: { reviewer_user_id?: string | null; expected_version?: number } = {},
  ): Promise<AdminProjectResponse> {
    return apiRequest<AdminProjectResponse>(`/admin/projects/${projectId}/assign`, {
      method: "POST",
      body: payload,
    });
  },

  getAdminProjectHistory(projectId: string): Promise<AdminProjectHistoryResponse> {
    return apiRequest<AdminProjectHistoryResponse>(`/admin/projects/${projectId}/history`);
  },

  // --- Block 2.1 Public Discovery, Applications, Contact Reveal, Hiring & Execution ---
  searchPublicProjects(params: {
    keyword?: string;
    category_id?: string;
    city?: string;
    pin_code?: string;
    experience_level?: string;
    staffing_status?: string;
    sort_by?: string;
    page?: number;
    page_size?: number;
  } = {}): Promise<ProjectPublicListResponse> {
    const sp = new URLSearchParams();
    if (params.keyword?.trim()) sp.set("keyword", params.keyword.trim());
    if (params.category_id) sp.set("category_id", params.category_id);
    if (params.city?.trim()) sp.set("city", params.city.trim());
    if (params.pin_code?.trim()) sp.set("pin_code", params.pin_code.trim());
    if (params.experience_level) sp.set("experience_level", params.experience_level);
    if (params.staffing_status) sp.set("staffing_status", params.staffing_status);
    if (params.sort_by) sp.set("sort_by", params.sort_by);
    if (params.page) sp.set("page", String(params.page));
    if (params.page_size) sp.set("page_size", String(params.page_size));
    const qs = sp.toString();
    return apiRequest<ProjectPublicListResponse>(`/projects${qs ? `?${qs}` : ""}`);
  },

  getPublicProjectDetail(idOrRef: string): Promise<ProjectPublicDetailOut> {
    return apiRequest<ProjectPublicDetailOut>(`/projects/public/${encodeURIComponent(idOrRef)}`);
  },

  applyToProject(
    projectId: string,
    payload: {
      cover_letter: string;
      estimated_days: number;
      availability_note?: string | null;
    },
  ): Promise<ApplicationResponse> {
    return apiRequest<ApplicationResponse>(`/freelancers/projects/${projectId}/apply`, {
      method: "POST",
      body: payload,
    });
  },

  listMyApplications(): Promise<ApplicationResponse[]> {
    return apiRequest<ApplicationResponse[]>("/freelancers/applications");
  },

  revealApplicationContact(applicationId: string): Promise<ContactRevealResponse> {
    return apiRequest<ContactRevealResponse>(`/freelancers/applications/${applicationId}/contact`);
  },

  listClientProjectApplicants(projectId: string): Promise<ClientProjectApplicantsResponse> {
    return apiRequest<ClientProjectApplicantsResponse>(`/clients/projects/${projectId}/applications`);
  },

  shortlistApplicant(applicationId: string): Promise<ApplicationDecisionResponse> {
    return apiRequest<ApplicationDecisionResponse>(`/clients/applications/${applicationId}/shortlist`, {
      method: "POST",
      body: {},
    });
  },

  acceptApplicant(
    applicationId: string,
    payload: { terms_notes?: string | null; expected_project_version?: number } = {},
  ): Promise<ApplicationDecisionResponse> {
    return apiRequest<ApplicationDecisionResponse>(`/clients/applications/${applicationId}/accept`, {
      method: "POST",
      body: payload,
    });
  },

  rejectApplicant(
    applicationId: string,
    payload: { reason?: string | null } = {},
  ): Promise<ApplicationDecisionResponse> {
    return apiRequest<ApplicationDecisionResponse>(`/clients/applications/${applicationId}/reject`, {
      method: "POST",
      body: payload,
    });
  },

  submitMilestone(
    milestoneId: string,
    payload: { summary: string; evidence_attachment_ids: string[] },
  ): Promise<MilestoneOut> {
    return apiRequest<MilestoneOut>(`/milestones/${milestoneId}/submit`, {
      method: "POST",
      body: payload,
    });
  },

  approveMilestone(
    milestoneId: string,
    payload: { notes?: string | null } = {},
  ): Promise<MilestoneOut> {
    return apiRequest<MilestoneOut>(`/milestones/${milestoneId}/approve`, {
      method: "POST",
      body: payload,
    });
  },

  requestMilestoneChanges(
    milestoneId: string,
    payload: { reason: string },
  ): Promise<MilestoneOut> {
    return apiRequest<MilestoneOut>(`/milestones/${milestoneId}/request-changes`, {
      method: "POST",
      body: payload,
    });
  },

  getClientProjectExecution(projectId: string): Promise<ContractExecutionDetailOut[]> {
    return apiRequest<ContractExecutionDetailOut[]>(`/clients/projects/${projectId}/execution`);
  },

  listFreelancerAssignments(): Promise<ContractExecutionDetailOut[]> {
    return apiRequest<ContractExecutionDetailOut[]>("/freelancers/assignments");
  },

  getFreelancerAssignment(assignmentId: string): Promise<ContractExecutionDetailOut> {
    return apiRequest<ContractExecutionDetailOut>(`/freelancers/assignments/${assignmentId}`);
  },

  // --- Phase 3 Payments, Escrow, Payouts, Refunds, Disputes, Reviews & Notifications ---
  createMilestonePaymentOrder(payload: {
    milestone_id: string;
    provider?: "razorpay" | "cashfree";
    idempotency_key?: string | null;
  }): Promise<PaymentOrderResponse> {
    const idemKey =
      payload.idempotency_key ||
      (typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `ms-${crypto.randomUUID()}`
        : `ms-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`);
    return apiRequest<PaymentOrderResponse>("/payments/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idemKey },
      body: {
        milestone_id: payload.milestone_id,
        ...(payload.provider ? { provider: payload.provider } : {}),
      },
    });
  },

  verifyPaymentCapture(payload: {
    gateway_order_id: string;
    gateway_payment_id: string;
    gateway_signature: string;
  }): Promise<PaymentResponse> {
    return apiRequest<PaymentResponse>("/payments/verify", {
      method: "POST",
      body: payload,
    });
  },

  getPaymentStatus(paymentId: string, reconcile = true): Promise<PaymentResponse> {
    return apiRequest<PaymentResponse>(
      `/payments/${paymentId}/status?reconcile=${reconcile ? "true" : "false"}`,
    );
  },

  requestFreelancerPayout(payload: {
    milestone_id: string;
    notes?: string | null;
    idempotency_key?: string;
  }): Promise<PayoutResponse> {
    const idemKey =
      payload.idempotency_key ||
      (typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `pout-${crypto.randomUUID()}`
        : `pout-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`);
    return apiRequest<PayoutResponse>("/payouts/request", {
      method: "POST",
      headers: { "Idempotency-Key": idemKey },
      body: {
        milestone_id: payload.milestone_id,
        ...(payload.notes ? { notes: payload.notes } : {}),
      },
    });
  },

  listMyPayments(): Promise<PaymentResponse[]> {
    return apiRequest<PaymentResponse[]>("/payments/my");
  },

  listMyPayouts(): Promise<PayoutResponse[]> {
    return apiRequest<PayoutResponse[]>("/payouts/my");
  },

  listMyLedger(): Promise<LedgerEntryResponse[]> {
    return apiRequest<LedgerEntryResponse[]>("/ledger/my");
  },

  requestClientRefund(payload: {
    payment_id: string;
    amount_minor?: number | null;
    reason: string;
    idempotency_key?: string;
  }): Promise<RefundResponse> {
    const idemKey =
      payload.idempotency_key ||
      (typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `rfnd-${crypto.randomUUID()}`
        : `rfnd-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`);
    return apiRequest<RefundResponse>("/refunds", {
      method: "POST",
      headers: { "Idempotency-Key": idemKey },
      body: {
        payment_id: payload.payment_id,
        amount_minor: payload.amount_minor,
        reason: payload.reason,
      },
    });
  },

  openDispute(payload: {
    contract_id: string;
    milestone_id?: string | null;
    reason_code: string;
    description: string;
    evidence_attachment_ids?: string[];
  }): Promise<DisputeResponse> {
    return apiRequest<DisputeResponse>("/disputes", {
      method: "POST",
      body: payload,
    });
  },

  listMyDisputes(): Promise<DisputeResponse[]> {
    return apiRequest<DisputeResponse[]>("/disputes/my");
  },

  attachDisputeEvidence(disputeId: string, attachmentIds: string[]): Promise<DisputeResponse> {
    return apiRequest<DisputeResponse>(`/disputes/${disputeId}/evidence`, {
      method: "POST",
      body: { attachment_ids: attachmentIds },
    });
  },

  submitDirectReview(payload: {
    contract_id: string;
    dimensions: ReviewDimensions;
    rating?: number;
    comment?: string | null;
  }): Promise<ReviewResponse> {
    return apiRequest<ReviewResponse>("/reviews", {
      method: "POST",
      body: payload,
    });
  },

  submitContractReview(
    contractId: string,
    payload: { rating?: number; dimensions?: ReviewDimensions; comment?: string | null },
  ): Promise<ReviewResponse> {
    return apiRequest<ReviewResponse>(`/contracts/${contractId}/reviews`, {
      method: "POST",
      body: payload,
    });
  },

  listContractReviews(contractId: string): Promise<ReviewResponse[]> {
    return apiRequest<ReviewResponse[]>(`/contracts/${contractId}/reviews`);
  },

  listNotifications(): Promise<NotificationListResponse> {
    return apiRequest<NotificationListResponse>("/notifications");
  },

  markNotificationRead(notificationId: string): Promise<NotificationResponse> {
    return apiRequest<NotificationResponse>(`/notifications/${notificationId}/read`, {
      method: "POST",
      body: {},
    });
  },

  markAllNotificationsRead(): Promise<{ marked_read: number }> {
    return apiRequest<{ marked_read: number }>("/notifications/read-all", {
      method: "POST",
      body: {},
    });
  },

  getAdminFinanceSummary(): Promise<FinanceSummaryResponse> {
    return apiRequest<FinanceSummaryResponse>("/admin/finance/summary");
  },

  adminListPayments(filters?: {
    search?: string;
    status?: string;
    payment_method?: string;
    gateway_name?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    page_size?: number;
  }): Promise<AdminPaymentListResponse> {
    const qs = new URLSearchParams();
    if (filters?.search?.trim()) qs.set("search", filters.search.trim());
    if (filters?.status) qs.set("status", filters.status);
    if (filters?.payment_method) qs.set("payment_method", filters.payment_method);
    if (filters?.gateway_name) qs.set("gateway_name", filters.gateway_name);
    if (filters?.date_from) qs.set("date_from", filters.date_from);
    if (filters?.date_to) qs.set("date_to", filters.date_to);
    if (filters?.page) qs.set("page", String(filters.page));
    if (filters?.page_size) qs.set("page_size", String(filters.page_size));
    const queryStr = qs.toString();
    return apiRequest<AdminPaymentListResponse>(
      `/admin/payments${queryStr ? `?${queryStr}` : ""}`,
    );
  },

  async adminDownloadPaymentsCsv(filters?: {
    search?: string;
    status?: string;
    payment_method?: string;
    gateway_name?: string;
    date_from?: string;
    date_to?: string;
  }): Promise<string> {
    const qs = new URLSearchParams();
    if (filters?.search?.trim()) qs.set("search", filters.search.trim());
    if (filters?.status) qs.set("status", filters.status);
    if (filters?.payment_method) qs.set("payment_method", filters.payment_method);
    if (filters?.gateway_name) qs.set("gateway_name", filters.gateway_name);
    if (filters?.date_from) qs.set("date_from", filters.date_from);
    if (filters?.date_to) qs.set("date_to", filters.date_to);
    const queryStr = qs.toString();
    const token = useAuthStore.getState().accessToken;
    const res = await fetch(
      `${SITE_CONFIG.apiBaseUrl}/admin/payments/export${queryStr ? `?${queryStr}` : ""}`,
      {
        method: "GET",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );
    if (!res.ok) {
      throw new Error(`Export failed with HTTP ${res.status}`);
    }
    return res.text();
  },

  adminListLedger(filters?: {
    account_scope?: string;
    direction?: string;
    payment_id?: string;
    payout_id?: string;
    refund_id?: string;
    entry_group_id?: string;
    page?: number;
    page_size?: number;
  }): Promise<AdminLedgerListResponse> {
    const qs = new URLSearchParams();
    if (filters?.account_scope) qs.set("account_scope", filters.account_scope);
    if (filters?.direction) qs.set("direction", filters.direction);
    if (filters?.payment_id) qs.set("payment_id", filters.payment_id);
    if (filters?.payout_id) qs.set("payout_id", filters.payout_id);
    if (filters?.refund_id) qs.set("refund_id", filters.refund_id);
    if (filters?.entry_group_id) qs.set("entry_group_id", filters.entry_group_id);
    if (filters?.page) qs.set("page", String(filters.page));
    if (filters?.page_size) qs.set("page_size", String(filters.page_size));
    const queryStr = qs.toString();
    return apiRequest<AdminLedgerListResponse>(
      `/admin/ledger${queryStr ? `?${queryStr}` : ""}`,
    );
  },

  adminSettlePayout(payoutId: string, notes?: string | null): Promise<PayoutResponse> {
    return apiRequest<PayoutResponse>(`/admin/payouts/${payoutId}/settle`, {
      method: "POST",
      body: notes ? { notes } : {},
    });
  },

  adminIssueRefund(payload: {
    payment_id: string;
    amount_minor?: number | null;
    reason: string;
    dispute_id?: string | null;
  }): Promise<RefundResponse> {
    return apiRequest<RefundResponse>("/admin/refunds", {
      method: "POST",
      body: payload,
    });
  },

  adminListDisputes(): Promise<DisputeResponse[]> {
    return apiRequest<DisputeResponse[]>("/admin/disputes");
  },

  adminResolveDispute(
    disputeId: string,
    payload: {
      resolution: "resolved_client" | "resolved_freelancer" | "resolved_split" | "closed";
      resolution_notes: string;
      split_client_minor?: number | null;
      split_freelancer_minor?: number | null;
    },
  ): Promise<DisputeResponse> {
    return apiRequest<DisputeResponse>(`/admin/disputes/${disputeId}/resolve`, {
      method: "POST",
      body: payload,
    });
  },

  adminModerateReview(
    reviewId: string,
    moderatedStatus: "visible" | "flagged" | "hidden",
  ): Promise<ReviewResponse> {
    return apiRequest<ReviewResponse>(`/admin/reviews/${reviewId}/moderate`, {
      method: "POST",
      body: { moderated_status: moderatedStatus },
    });
  },
};
