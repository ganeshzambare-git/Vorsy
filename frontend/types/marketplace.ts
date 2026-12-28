export interface CategoryResponse {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  service_mode: string;
  is_active: boolean;
  sort_order: number;
}

export interface AttachmentSummaryResponse {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  scan_status: "pending" | "scanning" | "clean" | "infected" | "failed" | string;
  is_downloadable: boolean;
  watermark_applied?: boolean;
  sponsor_co_branded?: boolean;
  processed_preview_available?: boolean;
  width: number | null;
  height: number | null;
  scanned_at: string | null;
}

export interface ClientProfileResponse {
  id: string;
  user_id: string;
  display_name: string;
  company_name: string | null;
  contact_person: string | null;
  email: string | null;
  phone_e164: string | null;
  client_type: "individual" | "business" | "agency" | string;
  business_type: string | null;
  bio: string | null;
  country_code: string;
  region_state: string | null;
  city: string | null;
  postal_code: string | null;
  business_address: string | null;
  website_url: string | null;
  gstin_masked: string | null;
  tax_id_type: string | null;
  tax_id_last4: string | null;
  gstin_verification_status: string;
  avatar_attachment_id: string | null;
  verification_status: string;
  share_phone_on_apply: boolean;
  share_address_on_apply: boolean;
  avg_rating: string | number;
  total_reviews: number;
  created_at: string;
  updated_at: string;
}

export interface FreelancerProfileResponse {
  id: string;
  user_id: string;
  full_name: string;
  headline: string;
  bio: string | null;
  primary_category_id: string | null;
  worker_specialization?: string | null;
  specialization_locked?: boolean;
  experience_years: number;
  availability_status: "available" | "limited" | "unavailable" | string;
  kyc_status: string;
  avatar_attachment_id: string | null;
  country_code: string;
  region_state: string | null;
  city: string | null;
  postal_code: string | null;
  service_radius_km: number | null;
  is_remote: boolean;
  avg_rating: string | number;
  total_reviews: number;
  completed_contracts_count: number;
  created_at: string;
  updated_at: string;
}

export interface FreelancerSkillResponse {
  skill_id: string;
  slug: string;
  name: string;
  category_id: string | null;
  proficiency: "beginner" | "intermediate" | "advanced" | "expert" | string;
  years_experience: number;
}

export interface PortfolioItemResponse {
  id: string;
  freelancer_id: string;
  category_id: string | null;
  title: string;
  description: string;
  external_url: string | null;
  cover_attachment_id: string | null;
  display_order: number;
  is_published: boolean;
  attachments: AttachmentSummaryResponse[];
  has_unscanned_or_unsafe_files: boolean;
  created_at: string;
  updated_at: string;
}

export interface DraftMilestoneItem {
  title: string;
  description?: string | null;
  due_date?: string | null;
  amount_minor?: number;
  sequence_no: number;
}

export interface ProjectClientContactResponse {
  display_name: string;
  company_name: string | null;
  city: string | null;
  region_state: string | null;
  country_code: string;
  share_phone_on_apply: boolean;
  share_address_on_apply: boolean;
  email: string | null;
  phone_e164: string | null;
  business_address: string | null;
}

export interface ProjectResponse {
  id: string;
  project_ref: string;
  client_id: string;
  category_id: string;
  subcategory_id: string | null;
  title: string;
  description: string;
  scope_of_work: string | null;
  objectives: string | null;
  service_mode: "remote" | "onsite" | "hybrid" | string;
  country_code: string;
  region_state: string | null;
  city: string | null;
  postal_code: string | null;
  address_line: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  location_confirmed: boolean;
  estimated_start_date: string | null;
  expected_completion_date: string | null;
  application_deadline_at: string | null;
  required_skills: string[];
  experience_level: "entry" | "intermediate" | "expert" | string | null;
  qualifications: string | null;
  additional_requirements: string | null;
  draft_milestones: DraftMilestoneItem[];
  completed_steps: number[];
  privacy_acknowledged: boolean;
  terms_acknowledged: boolean;
  lifecycle_status: string;
  status: string;
  moderation_status: string;
  submitted_at: string | null;
  published_at: string | null;
  required_workers?: number;
  filled_workers?: number;
  available_workers?: number;
  staffing_status?: "OPEN" | "PARTIALLY_FILLED" | "FULLY_STAFFED" | string;
  version: number;
  attachments: AttachmentSummaryResponse[];
  client_contact: ProjectClientContactResponse | null;
  latest_moderation_note: string | null;
  reverted_to_review: boolean;
  assigned_reviewer_id?: string | null;
  assigned_reviewer_name?: string | null;
  assigned_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminProjectResponse extends ProjectResponse {
  budget_type: "fixed" | "hourly" | "milestone" | string;
  budget_min_minor: number;
  budget_max_minor: number;
  currency_code: string;
}

export interface ProjectListResponse {
  items: ProjectResponse[];
  total: number;
  page: number;
  page_size: number;
  counts_by_status: Record<string, number>;
}

export interface UploadPresignResponse {
  upload_id: string;
  storage_bucket: string;
  object_key: string;
  upload_url: string;
  method: "PUT";
  required_headers: Record<string, string>;
  expires_in_seconds: number;
  scan_status: string;
}

export interface UploadStatusResponse {
  id: string;
  entity_type: string;
  entity_id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256_checksum: string;
  scan_status: "pending" | "scanning" | "clean" | "infected" | "failed" | string;
  is_downloadable: boolean;
  width: number | null;
  height: number | null;
  scan_details: string | null;
  scanned_at: string | null;
  created_at: string;
}

export interface UploadDownloadResponse {
  upload_id: string;
  download_url: string;
  expires_in_seconds: number;
  original_filename: string;
  mime_type: string;
}

export interface ModerationQueueItemResponse {
  id: string;
  project_ref: string;
  title: string;
  category_id: string;
  category_name: string;
  client_name: string;
  lifecycle_status: string;
  status: string;
  moderation_status: string;
  submitted_at: string | null;
  sla_hours_elapsed: number;
  sla_breached: boolean;
  attachment_count: number;
  all_attachments_clean: boolean;
  assigned_reviewer_id?: string | null;
  assigned_reviewer_name?: string | null;
  assigned_at?: string | null;
  version: number;
}

export interface ModerationQueueListResponse {
  items: ModerationQueueItemResponse[];
  total: number;
  page: number;
  page_size: number;
  counts_by_status: Record<string, number>;
}

export interface ModerationActionRecordResponse {
  id: string;
  moderator_id: string;
  moderator_name: string | null;
  decision: string;
  reason_code: string;
  notes: string | null;
  created_at: string;
}

export interface AdminAuditEventResponse {
  id: string;
  actor_user_id: string | null;
  actor_role: string;
  action: string;
  reason: string | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminProjectHistoryResponse {
  project_id: string;
  project_ref: string;
  moderation_actions: ModerationActionRecordResponse[];
  audit_events: AdminAuditEventResponse[];
}

export interface AdminOverviewResponse {
  counts_by_status: Record<string, number>;
  sla_breached_count: number;
  pending_user_kyc_count: number;
  total_audit_events_24h: number;
  oldest_pending_projects: ModerationQueueItemResponse[];
}

export interface AdminAuditLogItemResponse {
  id: string;
  actor_user_id: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  request_id: string | null;
  reason: string | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminAuditLogListResponse {
  items: AdminAuditLogItemResponse[];
  total: number;
  page: number;
  page_size: number;
  allowed_scopes: string[];
}

export interface ProjectPublicOut {
  id: string;
  project_ref: string;
  title: string;
  description_excerpt: string;
  category_id: string;
  category_name: string;
  service_mode: string;
  country_code: string;
  region_state: string | null;
  city: string | null;
  postal_code: string | null;
  experience_level: string | null;
  required_skills: string[];
  required_workers: number;
  filled_workers: number;
  available_workers: number;
  staffing_status: "OPEN" | "PARTIALLY_FILLED" | "FULLY_STAFFED" | string;
  published_at: string | null;
  application_deadline_at: string | null;
  client_display_name: string;
}

export interface ProjectPublicDetailOut extends ProjectPublicOut {
  description: string;
  scope_of_work: string | null;
  objectives: string | null;
  qualifications: string | null;
  additional_requirements: string | null;
  estimated_start_date: string | null;
  expected_completion_date: string | null;
  attachments: AttachmentSummaryResponse[];
}

export interface ProjectPublicListResponse {
  items: ProjectPublicOut[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ApplicationResponse {
  id: string;
  project_id: string;
  project_ref: string;
  project_title: string;
  freelancer_id: string;
  freelancer_name: string;
  freelancer_headline: string;
  freelancer_city: string | null;
  freelancer_experience_years: number;
  freelancer_rating: string;
  freelancer_skills: string[];
  cover_letter: string;
  estimated_days: number;
  availability_note: string | null;
  status: string;
  submitted_at: string;
  reviewed_at: string | null;
  assignment_id: string | null;
  contract_id: string | null;
}

export interface ClientProjectApplicantsResponse {
  project_id: string;
  project_ref: string;
  project_title: string;
  required_workers: number;
  filled_workers: number;
  available_workers: number;
  staffing_status: "OPEN" | "PARTIALLY_FILLED" | "FULLY_STAFFED";
  project_version: number;
  items: ApplicationResponse[];
}

export interface ContactRevealResponse {
  application_id: string;
  project_id: string;
  project_ref: string;
  client_display_name: string;
  company_name: string | null;
  city: string | null;
  region_state: string | null;
  country_code: string;
  share_phone_on_apply: boolean;
  share_address_on_apply: boolean;
  email: string | null;
  phone_e164: string | null;
  business_address: string | null;
  revealed_fields: string[];
  logged_at: string;
}

export interface AssignmentSummaryOut {
  id: string;
  project_id: string;
  application_id: string | null;
  freelancer_id: string;
  status: string;
  accepted_at: string | null;
}

export interface ContractSummaryOut {
  id: string;
  contract_number: string;
  project_id: string;
  assignment_id: string;
  title: string;
  status: string;
  terms_snapshot: Record<string, unknown>;
  created_at: string;
}

export interface ApplicationDecisionResponse {
  application: ApplicationResponse;
  assignment: AssignmentSummaryOut | null;
  contract: ContractSummaryOut | null;
  filled_workers: number;
  required_workers: number;
  staffing_status: "OPEN" | "PARTIALLY_FILLED" | "FULLY_STAFFED";
}

export interface MilestoneSubmissionOut {
  id: string;
  milestone_id: string;
  submission_no: number;
  summary: string;
  status: string;
  review_notes: string | null;
  reviewed_at: string | null;
  evidence_attachments: AttachmentSummaryResponse[];
  created_at: string;
}

export interface MilestoneOut {
  id: string;
  contract_id: string;
  sequence_no: number;
  title: string;
  description: string | null;
  due_at: string | null;
  status: string;
  funded_at: string | null;
  approved_at: string | null;
  released_at: string | null;
  submissions: MilestoneSubmissionOut[];
}

export interface ContractExecutionDetailOut {
  assignment_id: string;
  assignment_status: string;
  project_id: string;
  project_ref: string;
  project_title: string;
  freelancer_id: string;
  freelancer_name: string;
  freelancer_headline: string;
  client_id: string;
  client_name: string;
  contract_id: string;
  contract_number: string;
  contract_status: string;
  terms_snapshot: Record<string, unknown>;
  contract_created_at: string;
  milestones: MilestoneOut[];
}

export interface PaymentOrderResponse {
  payment_id: string;
  contract_id: string;
  milestone_id: string;
  gateway_name: string;
  gateway_order_id: string;
  gateway_key_id: string;
  payment_session_id?: string | null;
  sandbox_mode: boolean;
  gross_amount_minor: number;
  platform_fee_minor: number;
  tax_minor: number;
  net_escrow_minor: number;
  currency_code: string;
  status: string;
  fee_rule_id?: string | null;
  fee_breakdown_snapshot?: Record<string, unknown> | null;
}

export interface PaymentResponse {
  id: string;
  contract_id: string;
  milestone_id: string | null;
  payer_user_id: string;
  gateway_name: string;
  payment_method?: string | null;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  gateway_response_meta?: Record<string, unknown> | null;
  gross_amount_minor: number;
  platform_fee_minor: number;
  tax_minor: number;
  net_escrow_minor: number;
  currency_code: string;
  status: string;
  fee_rule_id?: string | null;
  fee_breakdown_snapshot?: Record<string, unknown> | null;
  captured_at: string | null;
  created_at: string;
}

export interface PayoutResponse {
  id: string;
  freelancer_id: string;
  milestone_id: string;
  gateway_name: string;
  gateway_payout_id: string | null;
  gross_amount_minor: number;
  withholding_tax_minor: number;
  net_payout_minor: number;
  currency_code: string;
  status: string;
  failure_reason: string | null;
  settled_at: string | null;
  created_at: string;
}

export interface RefundResponse {
  id: string;
  payment_id: string;
  dispute_id: string | null;
  gateway_refund_id: string | null;
  amount_minor: number;
  currency_code: string;
  reason: string;
  status: string;
  processed_at: string | null;
  created_at: string;
}

export interface LedgerEntryResponse {
  id: string;
  entry_group_id: string;
  account_scope: string;
  owner_user_id: string | null;
  payment_id: string | null;
  payout_id: string | null;
  refund_id: string | null;
  direction: "debit" | "credit" | string;
  amount_minor: number;
  currency_code: string;
  description: string;
  created_at: string;
}

export interface AdminLedgerListResponse {
  items: LedgerEntryResponse[];
  total: number;
  page: number;
  page_size: number;
  total_debits_minor: number;
  total_credits_minor: number;
  ledger_balanced: boolean;
}

export interface AdminPaymentListResponse {
  items: PaymentResponse[];
  total: number;
  page: number;
  page_size: number;
  total_captured_minor: number;
  total_pending_minor: number;
  total_failed_minor: number;
  total_refunded_minor: number;
  counts_by_status: Record<string, number>;
  counts_by_method: Record<string, number>;
}

export interface ReviewDimensions {
  quality_of_work: number;
  communication: number;
  timeliness: number;
  professionalism: number;
  value_for_money: number;
}

export interface FinanceSummaryResponse {
  total_debits_minor: number;
  total_credits_minor: number;
  ledger_balanced: boolean;
  escrow_held_minor: number;
  platform_revenue_minor: number;
  tax_payable_minor: number;
  freelancer_payable_minor: number;
  refund_clearing_minor: number;
  queued_payouts_count: number;
  open_disputes_count: number;
  recent_payments: PaymentResponse[];
  recent_payouts: PayoutResponse[];
  recent_refunds: RefundResponse[];
}

export interface DisputeResponse {
  id: string;
  contract_id: string;
  milestone_id: string | null;
  opened_by_user_id: string;
  assigned_admin_id: string | null;
  reason_code: string;
  description: string;
  status: string;
  evidence_deadline_at: string | null;
  evidence_attachments: AttachmentSummaryResponse[];
  resolution_notes: string | null;
  resolution_split_client_minor: number | null;
  resolution_split_freelancer_minor: number | null;
  resolved_at: string | null;
  created_at: string;
}

export interface ReviewResponse {
  id: string;
  contract_id: string;
  reviewer_user_id: string;
  reviewee_user_id: string;
  rating: number;
  dimensions?: ReviewDimensions | null;
  comment: string | null;
  is_published: boolean;
  moderated_status: string;
  blind_window_ends_at: string | null;
  published_at: string | null;
  created_at: string;
}

export interface NotificationResponse {
  id: string;
  category: string;
  title: string;
  body: string;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationResponse[];
  unread_count: number;
}

export interface ProductCategoryResponse {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  description: string | null;
  service_mode: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProductImageResponse {
  id: string;
  product_id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  alt_text: string | null;
  caption: string | null;
  is_primary: boolean;
  watermark_applied: boolean;
  sponsor_co_branded: boolean;
  watermark_config_id: string | null;
  watermark_version: number;
  processing_status: string;
  processing_error: string | null;
  width: number | null;
  height: number | null;
  display_order: number;
  processed_url: string;
  created_at: string;
}

export interface ProductResponse {
  id: string;
  slug: string;
  sku: string | null;
  brand: string | null;
  title: string;
  description: string;
  short_description: string | null;
  full_description: string | null;
  highlights: string | null;
  technical_specifications: string | null;
  features: string | null;
  admin_notes: string | null;
  category_id: string;
  category_slug: string;
  category_name: string;
  subcategory_id: string | null;
  watermark_config_id: string | null;
  display_order: number;
  featured: boolean;
  featured_order: number;
  featured_heading: string | null;
  featured_description: string | null;
  is_public: boolean;
  status: string;
  created_by: string;
  last_updated_by: string | null;
  created_at: string;
  updated_at: string | null;
  published_at: string | null;
  image_count: number;
  main_image_url: string | null;
  images: ProductImageResponse[];
}

export interface ProductPublicResponse {
  id: string;
  slug: string;
  brand: string | null;
  title: string;
  description: string;
  short_description: string | null;
  full_description: string | null;
  highlights: string | null;
  technical_specifications: string | null;
  features: string | null;
  category_slug: string;
  category_name: string;
  featured: boolean;
  featured_order: number;
  featured_heading: string | null;
  featured_description: string | null;
  published_at: string | null;
  main_image_url: string | null;
  images: ProductImageResponse[];
}

export interface ProductListResponse {
  items: ProductResponse[];
  total: number;
  page: number;
  page_size: number;
}

export interface ProductDashboardStatsResponse {
  total_products: number;
  published_products: number;
  draft_products: number;
  archived_products: number;
  featured_products: number;
  unpublished_products: number;
  missing_images_count: number;
  watermark_errors_count: number;
  recently_updated_count: number;
}

export interface ProductCreatePayload {
  category_id: string;
  subcategory_id?: string | null;
  watermark_config_id?: string | null;
  sku?: string | null;
  brand?: string | null;
  title: string;
  description: string;
  short_description?: string | null;
  full_description?: string | null;
  highlights?: string | null;
  technical_specifications?: string | null;
  features?: string | null;
  admin_notes?: string | null;
  display_order?: number;
  status?: "draft" | "published" | "archived";
  featured?: boolean;
  featured_order?: number;
  featured_heading?: string | null;
  featured_description?: string | null;
  is_public?: boolean;
}

export type ProductUpdatePayload = Partial<ProductCreatePayload>;

export interface WatermarkLayerSettings {
  text: string;
  font_family: "sans" | "mono" | "serif";
  font_size: number;
  font_weight: "normal" | "bold";
  text_color: string;
  alignment: "left" | "center" | "right";
  logo_asset: "vorksy-full-watermark.png" | "vorksy-logo-dark.png";
  sponsor_enabled: boolean;
  sponsor_name: string;
  sponsor_position: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
  sponsor_opacity: number;
  repeat_pattern: boolean;
}

export interface WatermarkConfigResponse {
  id: string;
  name: string;
  watermark_type: "text" | "logo" | "sponsor" | "combined";
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
  opacity: number;
  width_ratio: number;
  height_ratio: number;
  margin_x: number;
  margin_y: number;
  rotation: number;
  is_enabled: boolean;
  application_scope: "product" | "service" | "showcase";
  service_slug: "electrical" | "media-production" | "it-solutions" | null;
  publication_status: "draft" | "active" | "inactive";
  version: number;
  layers: Partial<WatermarkLayerSettings>;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WatermarkConfigCreatePayload {
  name: string;
  watermark_type: "text" | "logo" | "sponsor" | "combined";
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
  opacity: number;
  width_ratio: number;
  height_ratio?: number;
  margin_x: number;
  margin_y: number;
  rotation: number;
  is_enabled: boolean;
  application_scope: "product" | "service" | "showcase";
  service_slug?: "electrical" | "media-production" | "it-solutions" | null;
  publication_status: "draft" | "active" | "inactive";
  layers: WatermarkLayerSettings;
}

export interface WatermarkPreviewResponse {
  original_data_url: string;
  watermarked_data_url: string;
  watermark_applied: boolean;
  sponsor_co_branded: boolean;
  sponsor_asset_missing: boolean;
}

export interface ReprocessResponse {
  affected_count: number;
  processed_count: number;
  failed_count: number;
  config_version: number;
  confirmed: boolean;
}
