/**
 * Database types for supabase-js, matching supabase/migrations.
 * You can regenerate them later with:
 *   npx supabase gen types typescript --project-id <project-ref> > src/lib/database.types.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type ArticleStatus = "draft" | "pending_approval" | "approved" | "rejected" | "scheduled" | "published";
export type ApprovalStatus = "not_submitted" | "pending" | "approved" | "rejected";
export type ArticleKind = "news" | "guide" | "review" | "esports";
export type Role = "user" | "admin" | "automation";
export type CandidateStatus = "queued" | "processing" | "drafted" | "duplicate" | "needs_review" | "rejected" | "failed" | "expired";

type ProfileRow = {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  role: Role;
  created_at: string;
};

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
};

type ArticleRow = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featured_image: string | null;
  image_alt: string | null;
  image_info: Json | null;
  category_id: string;
  author_id: string | null;
  article_type: ArticleKind;
  seo_title: string | null;
  meta_description: string | null;
  status: ArticleStatus;
  approval_status: ApprovalStatus;
  rejection_reason: string | null;
  tags: string[];
  approved_by: string | null;
  approved_at: string | null;
  scheduled_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

type SourceRow = {
  id: string;
  article_id: string;
  source_name: string;
  source_url: string;
  source_published_at: string | null;
  created_at: string;
};

type RevisionRow = {
  id: string;
  article_id: string;
  editor_id: string | null;
  previous_title: string | null;
  previous_content: string | null;
  revision_note: string;
  created_at: string;
};

type PublishLogRow = {
  id: number;
  article_id: string | null;
  ran_at: string;
  success: boolean;
  error: string | null;
  trigger_source: "cron" | "manual";
};

type PublishedArticleRow = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featured_image: string | null;
  article_type: ArticleKind;
  seo_title: string | null;
  meta_description: string | null;
  published_at: string;
  updated_at: string;
  category_slug: string;
  category_name: string;
  author_name: string;
  reading_minutes: number;
  tags: string[];
  image_alt: string | null;
};

type AutomationSettingsRow = {
  id: boolean;
  enabled: boolean;
  daily_limit: number;
  research_time: string;
  writing_time: string;
  publish_slots: string[];
  daily_budget: number;
  monthly_budget: number;
  budget_warn_percent: number;
  growth_enabled: boolean;
  growth_time: string;
  social_drafts: boolean;
  newsletter_drafts: boolean;
  newsletter_weekday: number;
  newsletter_time: string;
  newsletter_address: string | null;
  ads_enabled: boolean;
  updated_at: string;
};

type AgentRow = { name: AgentName; enabled: boolean; last_seen_at: string | null; updated_at: string };

type GeneratedImageRow = {
  id: string;
  article_id: string | null;
  candidate_id: string | null;
  url: string | null;
  path: string | null;
  alt: string;
  info: Json | null;
  license_note: string | null;
  status: "ready" | "approved" | "failed";
  error: string | null;
  approved_at: string | null;
  approved_by: string | null;
  created_at: string;
};

type TrustedSourceRow = {
  id: string;
  name: string;
  domain: string;
  kind: "official" | "press";
  is_active: boolean;
  feed_url: string | null;
  created_at: string;
};

type CandidateRow = {
  id: string;
  headline: string;
  summary: string;
  category_id: string;
  source_url: string;
  source_key: string;
  source_name: string | null;
  published_on: string | null;
  queued_at: string;
  duplicate_of: string | null;
  progress: Json | null;
  image_brief: Json | null;
  image_error: string | null;
  confidence: number | null;
  seo: Json | null;
  status: CandidateStatus;
  reason: string | null;
  verification: Json | null;
  attempts: number;
  locked_at: string | null;
  article_id: string | null;
  drafted_at: string | null;
  created_at: string;
  updated_at: string;
};

type AutomationRunRow = {
  id: string;
  task: "research" | "process" | "growth" | "social" | "newsletter";
  trigger_source: "cron" | "manual";
  status: "running" | "ok" | "failed";
  summary: string | null;
  error: string | null;
  input_tokens: number;
  output_tokens: number;
  web_searches: number;
  cost_usd: number;
  started_at: string;
  finished_at: string | null;
};

export type AgentName = "research" | "verification" | "writing" | "seo" | "image" | "duplicate" | "approval" | "scheduling" | "monitoring" | "growth" | "social" | "newsletter";

type AutomationStepRow = {
  id: string;
  run_id: string | null;
  agent: AgentName;
  candidate_id: string | null;
  article_id: string | null;
  status: "running" | "ok" | "failed";
  detail: string | null;
  error: string | null;
  retry_count: number;
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  web_searches: number;
  images: number;
  cost_usd: number;
  started_at: string;
  finished_at: string | null;
};

export type NotificationKind =
  | "approval_needed"
  | "automation_failed"
  | "research_completed"
  | "daily_report"
  | "image_failed"
  | "verification_failed"
  | "duplicate_detected"
  | "publish_failed"
  | "budget_warning"
  | "budget_reached"
  | "growth_report"
  | "social_ready"
  | "social_failed"
  | "newsletter_ready"
  | "newsletter_failed";

type NotificationRow = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  article_id: string | null;
  read_at: string | null;
  created_at: string;
};

export type ProgramStatus = "not_applied" | "pending" | "approved" | "rejected" | "suspended";
export type AvailabilityStatus = "in_stock" | "limited" | "out_of_stock" | "unknown";
export type PriceSourceKind = "amazon_api" | "flipkart_api" | "network_feed" | "manual";

type ProductCategoryRow = { id: string; name: string; slug: string; description: string | null; sort_order: number; is_active: boolean; created_at: string };

type AffiliateStoreRow = {
  id: string;
  store_name: string;
  provider_code: string;
  affiliate_program_status: ProgramStatus;
  logo_url: string | null;
  is_active: boolean;
  created_at: string;
  allowed_domains: string[];
  tracking_id: string | null;
  price_policy: "api_only" | "any";
  price_max_age_hours: number;
  disclosure: string | null;
};

type AffiliateProductRow = {
  id: string;
  product_name: string;
  slug: string;
  brand: string;
  description: string;
  category_id: string;
  store_id: string;
  store_name: string;
  external_id: string | null;
  product_image_url: string | null;
  image_source: "upload" | "api" | null;
  image_license: string | null;
  image_updated_at: string | null;
  affiliate_url: string | null;
  current_price: number | null;
  original_price: number | null;
  currency: string;
  discount_percentage: number | null;
  availability_status: AvailabilityStatus;
  price_source: PriceSourceKind | null;
  price_updated_at: string | null;
  price_error: string | null;
  price_checked_at: string | null;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
type AffiliateProductWrite = Omit<AffiliateProductRow, "id" | "store_name" | "discount_percentage" | "created_at" | "updated_at" | "image_updated_at" | "price_error" | "price_checked_at">;

type AffiliateClickRow = {
  id: number;
  product_id: string | null;
  store_id: string | null;
  clicked_at: string;
  anonymous_session_id: string | null;
  campaign_source: string | null;
  destination_provider: string;
};

type ConversionReportRow = {
  id: string;
  store_id: string;
  product_id: string | null;
  report_date: string;
  clicks: number | null;
  conversions: number;
  commission_amount: number;
  currency: string;
  import_source: string;
  created_at: string;
};

type StoreProductRow = {
  id: string;
  product_name: string;
  slug: string;
  brand: string;
  description: string;
  is_featured: boolean;
  created_at: string;
  updated_at: string;
  category_slug: string;
  category_name: string;
  store_name: string;
  provider_code: string;
  store_disclosure: string | null;
  product_image_url: string | null;
  image_source: "upload" | "api" | null;
  current_price: number | null;
  original_price: number | null;
  discount_percentage: number | null;
  currency: string;
  availability_status: AvailabilityStatus;
  price_source: PriceSourceKind | null;
  price_updated_at: string | null;
  trending_rank: number;
};

export type Platform = "instagram" | "facebook" | "youtube" | "x" | "pinterest";
export type SocialStatus = "draft" | "approved" | "publishing" | "published" | "failed" | "rejected";
export type NewsletterKind = "weekly" | "daily";
export type NewsletterStatus = "draft" | "approved" | "sending" | "sent" | "cancelled";
export type SubscriberStatus = "pending" | "active" | "unsubscribed" | "bounced" | "complained";
export type AdKey = "homepage_banner" | "news_listing" | "article_sidebar" | "in_article" | "footer";
export type GrowthArea = "seo" | "content" | "social" | "newsletter" | "affiliate" | "traffic";
export type RecommendationStatus = "new" | "accepted" | "done" | "dismissed";

type Stamps = { created_at: string; updated_at: string };

type CampaignRow = Stamps & {
  id: string;
  name: string;
  kind: "sponsorship" | "social" | "newsletter" | "partnership" | "other";
  partner: string | null;
  utm_campaign: string;
  notes: string | null;
  status: "draft" | "approved" | "finished" | "cancelled";
  starts_on: string | null;
  ends_on: string | null;
  approved_by: string | null;
  approved_at: string | null;
};

type RevenueRow = Stamps & {
  id: string;
  kind: "sponsorship" | "adsense" | "other";
  amount: number;
  currency: string;
  received_on: string;
  reference: string;
  campaign_id: string | null;
  created_by: string | null;
};

type SocialAccountRow = Stamps & { platform: Platform; handle: string | null; profile_url: string | null; enabled: boolean; use_api: boolean };

type SocialPostRow = Stamps & {
  id: string;
  platform: Platform;
  article_id: string;
  campaign_id: string | null;
  title: string;
  body: string;
  script: string | null;
  hashtags: string[];
  image_concept: string | null;
  link_url: string;
  written_by: "ai" | "template" | "admin";
  status: SocialStatus;
  scheduled_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  attempts: number;
  next_try_at: string | null;
  claimed_at: string | null;
  error: string | null;
  published_at: string | null;
  published_via: "api" | "manual" | null;
  external_id: string | null;
  external_url: string | null;
  metrics: Json | null;
  metrics_at: string | null;
};

type SubscriberRow = Stamps & {
  id: string;
  email: string;
  status: SubscriberStatus;
  weekly: boolean;
  daily: boolean;
  deals: boolean;
  source: string | null;
  consent_text: string;
  confirm_hash: string | null;
  confirm_sent_at: string | null;
  confirm_sends: number;
  confirmed_at: string | null;
  manage_token: string;
  unsubscribed_at: string | null;
};

type NewsletterRow = Stamps & {
  id: string;
  kind: NewsletterKind;
  issue_date: string;
  subject: string;
  preheader: string;
  content: Json;
  status: NewsletterStatus;
  html: string | null;
  body_text: string | null;
  scheduled_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  next_try_at: string | null;
  error: string | null;
  sent_at: string | null;
};

type DeliveryRow = {
  newsletter_id: string;
  subscriber_id: string;
  status: "queued" | "sending" | "sent" | "failed" | "skipped";
  error: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  bounced_at: string | null;
  created_at: string;
};

type AdPlacementRow = Stamps & { key: AdKey; enabled: boolean; ad_slot: string | null; position: number; devices: "all" | "desktop" | "mobile" };
type IndexCheckRow = { article_id: string; verdict: string; coverage_state: string | null; last_crawl_at: string | null; checked_at: string };
type ReportRow = Stamps & { id: string; kind: "daily" | "weekly" | "monthly"; period_start: string; period_end: string; data: Json; summary: string | null };
type RecommendationRow = Stamps & {
  id: string;
  area: GrowthArea;
  title: string;
  detail: string;
  evidence: Json;
  source: "ai" | "rule";
  article_id: string | null;
  fingerprint: string;
  status: RecommendationStatus;
  decided_by: string | null;
  decided_at: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: never;
        Update: Partial<Pick<ProfileRow, "display_name" | "avatar_url">>;
        Relationships: [];
      };
      game_categories: {
        Row: CategoryRow;
        Insert: Omit<CategoryRow, "id" | "created_at" | "is_active"> & { id?: string; is_active?: boolean };
        Update: Partial<Omit<CategoryRow, "id" | "created_at">>;
        Relationships: [];
      };
      news_articles: {
        Row: ArticleRow;
        Insert: Pick<ArticleRow, "title" | "slug" | "category_id"> &
          Partial<Pick<ArticleRow, "excerpt" | "content" | "featured_image" | "article_type" | "seo_title" | "meta_description" | "status" | "tags">>;
        Update: Partial<Omit<ArticleRow, "id" | "created_at" | "author_id">>;
        Relationships: [
          { foreignKeyName: "news_articles_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "game_categories"; referencedColumns: ["id"] },
          { foreignKeyName: "news_articles_author_id_fkey"; columns: ["author_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "news_articles_approved_by_fkey"; columns: ["approved_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      article_sources: {
        Row: SourceRow;
        Insert: Pick<SourceRow, "article_id" | "source_name" | "source_url"> & { source_published_at?: string | null };
        Update: Partial<Pick<SourceRow, "source_name" | "source_url" | "source_published_at">>;
        Relationships: [
          { foreignKeyName: "article_sources_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
      article_revisions: {
        Row: RevisionRow;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "article_revisions_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
          { foreignKeyName: "article_revisions_editor_id_fkey"; columns: ["editor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      publish_job_log: {
        Row: PublishLogRow;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "publish_job_log_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
      automation_settings: {
        Row: AutomationSettingsRow;
        Insert: never;
        Update: Partial<Omit<AutomationSettingsRow, "id">>;
        Relationships: [];
      };
      automation_agents: { Row: AgentRow; Insert: never; Update: Partial<Pick<AgentRow, "enabled" | "updated_at">>; Relationships: [] };
      generated_images: {
        Row: GeneratedImageRow;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "generated_images_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
      trusted_sources: {
        Row: TrustedSourceRow;
        Insert: Pick<TrustedSourceRow, "name" | "domain" | "kind"> & { feed_url?: string | null };
        Update: Partial<Pick<TrustedSourceRow, "name" | "domain" | "kind" | "is_active" | "feed_url">>;
        Relationships: [];
      };
      news_candidates: {
        Row: CandidateRow;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "news_candidates_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "game_categories"; referencedColumns: ["id"] },
          { foreignKeyName: "news_candidates_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
      automation_runs: { Row: AutomationRunRow; Insert: never; Update: never; Relationships: [] };
      automation_steps: {
        Row: AutomationStepRow;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "automation_steps_candidate_id_fkey"; columns: ["candidate_id"]; isOneToOne: false; referencedRelation: "news_candidates"; referencedColumns: ["id"] },
          { foreignKeyName: "automation_steps_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
      product_categories: {
        Row: ProductCategoryRow;
        Insert: Pick<ProductCategoryRow, "name" | "slug"> & Partial<ProductCategoryRow>;
        Update: Partial<Omit<ProductCategoryRow, "id" | "created_at">>;
        Relationships: [];
      };
      affiliate_stores: {
        Row: AffiliateStoreRow;
        Insert: Pick<AffiliateStoreRow, "store_name" | "provider_code" | "allowed_domains"> & Partial<Omit<AffiliateStoreRow, "id" | "created_at">>;
        Update: Partial<Omit<AffiliateStoreRow, "id" | "created_at" | "provider_code">>;
        Relationships: [];
      };
      affiliate_products: {
        Row: AffiliateProductRow;
        Insert: Pick<AffiliateProductRow, "product_name" | "slug" | "category_id" | "store_id"> & Partial<AffiliateProductWrite>;
        Update: Partial<AffiliateProductWrite>;
        Relationships: [
          { foreignKeyName: "affiliate_products_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "product_categories"; referencedColumns: ["id"] },
          { foreignKeyName: "affiliate_products_store_id_fkey"; columns: ["store_id"]; isOneToOne: false; referencedRelation: "affiliate_stores"; referencedColumns: ["id"] },
        ];
      };
      affiliate_clicks: { Row: AffiliateClickRow; Insert: never; Update: never; Relationships: [] };
      affiliate_conversion_reports: {
        Row: ConversionReportRow;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "affiliate_conversion_reports_store_id_fkey"; columns: ["store_id"]; isOneToOne: false; referencedRelation: "affiliate_stores"; referencedColumns: ["id"] },
          { foreignKeyName: "affiliate_conversion_reports_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "affiliate_products"; referencedColumns: ["id"] },
        ];
      };
      marketing_campaigns: {
        Row: CampaignRow;
        Insert: Pick<CampaignRow, "name" | "kind" | "utm_campaign"> & Partial<Pick<CampaignRow, "partner" | "notes" | "starts_on" | "ends_on" | "status">>;
        Update: Partial<Pick<CampaignRow, "name" | "kind" | "partner" | "notes" | "starts_on" | "ends_on" | "status">>;
        Relationships: [];
      };
      revenue_entries: {
        Row: RevenueRow;
        Insert: Pick<RevenueRow, "kind" | "amount" | "currency" | "received_on" | "reference"> & { campaign_id?: string | null };
        Update: Partial<Pick<RevenueRow, "amount" | "currency" | "received_on" | "reference" | "campaign_id">>;
        Relationships: [
          { foreignKeyName: "revenue_entries_campaign_id_fkey"; columns: ["campaign_id"]; isOneToOne: false; referencedRelation: "marketing_campaigns"; referencedColumns: ["id"] },
        ];
      };
      social_media_accounts: { Row: SocialAccountRow; Insert: never; Update: Partial<Pick<SocialAccountRow, "handle" | "profile_url" | "enabled" | "use_api">>; Relationships: [] };
      social_media_posts: {
        Row: SocialPostRow;
        Insert: Pick<SocialPostRow, "platform" | "article_id" | "body" | "link_url"> & Partial<Pick<SocialPostRow, "campaign_id" | "title" | "script" | "hashtags" | "image_concept">>;
        Update: Partial<Pick<SocialPostRow, "campaign_id" | "title" | "body" | "script" | "hashtags" | "image_concept" | "link_url" | "status" | "scheduled_at" | "external_url">>;
        Relationships: [
          { foreignKeyName: "social_media_posts_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
          { foreignKeyName: "social_media_posts_campaign_id_fkey"; columns: ["campaign_id"]; isOneToOne: false; referencedRelation: "marketing_campaigns"; referencedColumns: ["id"] },
        ];
      };
      newsletter_subscribers: { Row: SubscriberRow; Insert: never; Update: never; Relationships: [] };
      newsletters: {
        Row: NewsletterRow;
        Insert: Pick<NewsletterRow, "kind" | "subject"> & Partial<Pick<NewsletterRow, "issue_date" | "preheader" | "content" | "scheduled_at">>;
        Update: Partial<Pick<NewsletterRow, "subject" | "preheader" | "content" | "status" | "html" | "body_text" | "scheduled_at" | "issue_date">>;
        Relationships: [];
      };
      newsletter_deliveries: { Row: DeliveryRow; Insert: never; Update: never; Relationships: [] };
      advertisement_placements: { Row: AdPlacementRow; Insert: never; Update: Partial<Pick<AdPlacementRow, "enabled" | "ad_slot" | "position" | "devices">>; Relationships: [] };
      seo_index_checks: {
        Row: IndexCheckRow;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "seo_index_checks_article_id_fkey"; columns: ["article_id"]; isOneToOne: true; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
      growth_reports: { Row: ReportRow; Insert: never; Update: never; Relationships: [] };
      growth_recommendations: {
        Row: RecommendationRow;
        Insert: never;
        Update: Pick<RecommendationRow, "status">;
        Relationships: [
          { foreignKeyName: "growth_recommendations_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
      admin_notifications: {
        Row: NotificationRow;
        Insert: never;
        Update: Pick<NotificationRow, "read_at">;
        Relationships: [
          { foreignKeyName: "admin_notifications_article_id_fkey"; columns: ["article_id"]; isOneToOne: false; referencedRelation: "news_articles"; referencedColumns: ["id"] },
        ];
      };
    };
    Views: {
      store_products: { Row: StoreProductRow; Relationships: [] };
      store_disclosures: { Row: { store_name: string; provider_code: string; disclosure: string }; Relationships: [] };
      published_articles: { Row: PublishedArticleRow; Relationships: [] };
    };
    Functions: {
      social_add_drafts: { Args: { p_article_id: string; p_posts: Json; p_written_by: string }; Returns: number };
      social_claim: {
        Args: Record<string, never>;
        Returns: { id: string; platform: Platform; title: string; body: string; hashtags: string[]; link_url: string; slug: string; featured_image: string | null; image_alt: string | null }[];
      };
      social_finish: { Args: { p_id: string; p_outcome: "published" | "retry" | "failed"; p_external_id: string | null; p_external_url: string | null; p_error: string | null }; Returns: undefined };
      social_save_metrics: { Args: { p_id: string; p_metrics: Json }; Returns: undefined };
      newsletter_subscribe: {
        Args: { p_email: string; p_weekly: boolean; p_daily: boolean; p_deals: boolean; p_source: string; p_consent: string };
        Returns: { subscriber_id: string; confirm_token: string }[];
      };
      newsletter_confirm: { Args: { p_token: string }; Returns: boolean };
      newsletter_preferences: { Args: { p_token: string }; Returns: { email: string; status: SubscriberStatus; weekly: boolean; daily: boolean; deals: boolean }[] };
      newsletter_unsubscribe: { Args: { p_token: string; p_newsletter: string | null }; Returns: boolean };
      newsletter_save_preferences: { Args: { p_token: string; p_weekly: boolean; p_daily: boolean; p_deals: boolean }; Returns: boolean };
      newsletter_claim_batch: { Args: { p_limit: number }; Returns: Json };
      newsletter_finish_batch: { Args: { p_batch: string; p_outcome: "sent" | "retry" | "unknown" | "failed"; p_ids: Json; p_error: string | null }; Returns: undefined };
      newsletter_record_event: { Args: { p_newsletter: string; p_subscriber: string; p_event: string; p_at: string }; Returns: undefined };
      newsletter_add_draft: { Args: { p_kind: NewsletterKind; p_issue_date: string; p_subject: string; p_preheader: string; p_content: Json; p_scheduled_at: string | null }; Returns: string | null };
      admin_newsletter_stats: {
        Args: Record<string, never>;
        Returns: { newsletter_id: string; recipients: number; sent: number; delivered: number; opened: number; clicked: number; unsubscribed: number; bounced: number; complained: number; failed: number }[];
      };
      public_ads: { Args: Record<string, never>; Returns: { key: AdKey; ad_slot: string; position: number; devices: "all" | "desktop" | "mobile" }[] };
      public_social_profiles: { Args: Record<string, never>; Returns: { platform: string; profile_url: string }[] };
      record_web_vital: { Args: { p_metric: string; p_value: number; p_path: string; p_mobile: boolean }; Returns: undefined };
      growth_web_vitals: { Args: { p_days: number }; Returns: { metric: string; mobile: boolean; p75: number; samples: number }[] };
      growth_save_index: { Args: { p_article_id: string; p_verdict: string; p_coverage: string | null; p_crawled: string | null }; Returns: undefined };
      growth_add_recommendation: {
        Args: { p_area: GrowthArea; p_title: string; p_detail: string; p_evidence: Json; p_source: "ai" | "rule"; p_article_id: string | null; p_fingerprint: string };
        Returns: boolean;
      };
      growth_close_solved: { Args: { p_prefix: string; p_open: string[] }; Returns: undefined };
      growth_save_report: { Args: { p_kind: "daily" | "weekly" | "monthly"; p_start: string; p_end: string; p_data: Json; p_summary: string | null }; Returns: undefined };
      growth_snapshot: { Args: { p_from: string; p_to: string }; Returns: Json };
      growth_cleanup: { Args: Record<string, never>; Returns: undefined };
      growth_start_run: { Args: { p_task: string; p_trigger: string }; Returns: string | null };
      record_affiliate_click: { Args: { p_slug: string; p_session: string | null; p_source: string | null; p_count: boolean }; Returns: { affiliate_url: string; allowed_domains: string[] }[] };
      store_apply_price: {
        Args: {
          p_id: string;
          p_source: string | null;
          p_price: number | null;
          p_original: number | null;
          p_currency: string | null;
          p_availability: string | null;
          p_image_url: string | null;
          p_error: string | null;
        };
        Returns: undefined;
      };
      store_products_due: { Args: { p_hours: number; p_limit: number }; Returns: { id: string; external_id: string; provider_code: string }[] };
      admin_import_affiliate_report: { Args: { p_store_id: string; p_source: string; p_rows: Json }; Returns: number };
      admin_click_stats: { Args: { p_days: number }; Returns: Json };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      admin_run_publish_job: { Args: Record<string, never>; Returns: Json };
      is_automation: { Args: Record<string, never>; Returns: boolean };
      automation_start_run: { Args: { p_task: string; p_trigger: string }; Returns: string | null };
      automation_finish_run: {
        Args: {
          p_id: string;
          p_ok: boolean;
          p_summary: string | null;
          p_error: string | null;
          p_input_tokens: number;
          p_output_tokens: number;
          p_web_searches: number;
        };
        Returns: undefined;
      };
      automation_add_candidate: {
        Args: { p_headline: string; p_summary: string; p_category_id: string; p_source_url: string; p_source_key: string; p_source_name: string; p_published_on: string | null; p_duplicate_of: string | null };
        Returns: boolean;
      };
      automation_claim_candidate: { Args: Record<string, never>; Returns: CandidateRow[] };
      automation_close_candidate: { Args: { p_id: string; p_status: string; p_reason: string; p_verification: Json | null; p_duplicate_of: string | null }; Returns: undefined };
      automation_save_progress: { Args: { p_id: string; p_progress: Json }; Returns: undefined };
      automation_step_start: { Args: { p_run_id: string | null; p_agent: string; p_candidate_id: string | null; p_article_id: string | null; p_retry: number }; Returns: string };
      automation_step_finish: { Args: { p_id: string; p_ok: boolean; p_detail: string | null; p_error: string | null; p_article_id: string | null; p_usage: Json }; Returns: undefined };
      automation_block_reason: { Args: { p_task: string }; Returns: string | null };
      automation_record_image: { Args: { p_candidate_id: string | null; p_article_id: string | null; p_image: Json | null; p_error: string | null }; Returns: string };
      automation_take_mail: { Args: Record<string, never>; Returns: { id: string; title: string; body: string | null; article_id: string | null }[] };
      admin_use_image: { Args: { p_id: string }; Returns: undefined };
      admin_automation_usage: { Args: { p_days: number }; Returns: Json };
      admin_requeue_candidate: { Args: { p_id: string }; Returns: boolean };
      admin_dismiss_candidate: { Args: { p_id: string }; Returns: boolean };
      automation_create_article: { Args: { p_candidate_id: string; p_article: Json; p_sources: Json; p_verification: Json; p_image_brief: Json; p_image_error: string | null }; Returns: string };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type Article = ArticleRow;
export type Category = CategoryRow;
export type Source = SourceRow;
export type Revision = RevisionRow;
export type PublishLog = PublishLogRow;
export type PublishedArticle = PublishedArticleRow;
