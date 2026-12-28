import { apiRequest } from "@/lib/apiclient";
import type {
  ProductCategoryResponse,
  ProductCreatePayload,
  ProductDashboardStatsResponse,
  ProductImageResponse,
  ProductListResponse,
  ProductPublicResponse,
  ProductResponse,
  ProductUpdatePayload,
  ReprocessResponse,
  WatermarkConfigCreatePayload,
  WatermarkConfigResponse,
  WatermarkLayerSettings,
  WatermarkPreviewResponse,
} from "@/types/marketplace";

export const productsApi = {
  getStats(): Promise<ProductDashboardStatsResponse> {
    return apiRequest<ProductDashboardStatsResponse>("/admin/products/stats");
  },

  listCategories(): Promise<ProductCategoryResponse[]> {
    return apiRequest<ProductCategoryResponse[]>("/admin/products/categories");
  },

  listProducts(
    params: {
      search?: string;
      status?: string;
      featured?: boolean;
      category_id?: string;
      sort_by?: string;
      page?: number;
      page_size?: number;
    } = {},
  ): Promise<ProductListResponse> {
    const sp = new URLSearchParams();
    if (params.search) sp.set("search", params.search);
    if (params.status) sp.set("status_filter", params.status);
    if (params.featured !== undefined) sp.set("featured_filter", String(params.featured));
    if (params.category_id) sp.set("category_id", params.category_id);
    if (params.sort_by) sp.set("sort_by", params.sort_by);
    if (params.page) sp.set("page", String(params.page));
    if (params.page_size) sp.set("page_size", String(params.page_size));
    const qs = sp.toString();
    return apiRequest<ProductListResponse>(`/admin/products${qs ? `?${qs}` : ""}`);
  },

  getProduct(productId: string): Promise<ProductResponse> {
    return apiRequest<ProductResponse>(`/admin/products/${productId}`);
  },

  createProduct(payload: ProductCreatePayload): Promise<ProductResponse> {
    return apiRequest<ProductResponse>("/admin/products", {
      method: "POST",
      body: payload,
    });
  },

  updateProduct(productId: string, payload: ProductUpdatePayload): Promise<ProductResponse> {
    return apiRequest<ProductResponse>(`/admin/products/${productId}`, {
      method: "PATCH",
      body: payload,
    });
  },

  publishProduct(productId: string): Promise<ProductResponse> {
    return apiRequest<ProductResponse>(`/admin/products/${productId}/publish`, {
      method: "POST",
    });
  },

  unpublishProduct(productId: string): Promise<ProductResponse> {
    return apiRequest<ProductResponse>(`/admin/products/${productId}/unpublish`, {
      method: "POST",
    });
  },

  archiveProduct(productId: string): Promise<ProductResponse> {
    return apiRequest<ProductResponse>(`/admin/products/${productId}/archive`, {
      method: "POST",
    });
  },

  featureProduct(productId: string): Promise<ProductResponse> {
    return apiRequest<ProductResponse>(`/admin/products/${productId}/feature`, {
      method: "POST",
    });
  },

  unfeatureProduct(productId: string): Promise<ProductResponse> {
    return apiRequest<ProductResponse>(`/admin/products/${productId}/unfeature`, {
      method: "POST",
    });
  },

  uploadProductImage(
    productId: string,
    file: File,
    opts: { alt_text?: string; caption?: string; is_primary?: boolean; display_order?: number } = {},
  ): Promise<ProductImageResponse> {
    const fd = new FormData();
    fd.append("file", file);
    if (opts.alt_text) fd.append("alt_text", opts.alt_text);
    if (opts.caption) fd.append("caption", opts.caption);
    fd.append("is_primary", String(Boolean(opts.is_primary)));
    fd.append("display_order", String(opts.display_order ?? 0));
    return apiRequest<ProductImageResponse>(`/admin/products/${productId}/images`, {
      method: "POST",
      body: fd,
    });
  },

  setPrimaryImage(productId: string, imageId: string): Promise<ProductImageResponse> {
    return apiRequest<ProductImageResponse>(
      `/admin/products/${productId}/images/${imageId}/primary`,
      { method: "POST" },
    );
  },

  deleteProductImage(productId: string, imageId: string): Promise<void> {
    return apiRequest<void>(`/admin/products/${productId}/images/${imageId}`, {
      method: "DELETE",
    });
  },

  listPublicProducts(
    params: { category_slug?: string; featured_only?: boolean; search?: string; limit?: number } = {},
  ): Promise<ProductPublicResponse[]> {
    const sp = new URLSearchParams();
    if (params.category_slug) sp.set("category_slug", params.category_slug);
    if (params.featured_only) sp.set("featured_only", "true");
    if (params.search) sp.set("search", params.search);
    if (params.limit) sp.set("limit", String(params.limit));
    const qs = sp.toString();
    return apiRequest<ProductPublicResponse[]>(`/products${qs ? `?${qs}` : ""}`);
  },

  getPublicProduct(idOrSlug: string): Promise<ProductPublicResponse> {
    return apiRequest<ProductPublicResponse>(`/products/${encodeURIComponent(idOrSlug)}`);
  },
};

export const watermarksApi = {
  listConfigs(): Promise<WatermarkConfigResponse[]> {
    return apiRequest<WatermarkConfigResponse[]>("/admin/watermarks/configs");
  },

  createConfig(payload: WatermarkConfigCreatePayload): Promise<WatermarkConfigResponse> {
    return apiRequest<WatermarkConfigResponse>("/admin/watermarks/configs", {
      method: "POST",
      body: payload,
    });
  },

  updateConfig(
    configId: string,
    payload: Partial<WatermarkConfigCreatePayload>,
  ): Promise<WatermarkConfigResponse> {
    return apiRequest<WatermarkConfigResponse>(`/admin/watermarks/configs/${configId}`, {
      method: "PATCH",
      body: payload,
    });
  },

  activateConfig(configId: string): Promise<WatermarkConfigResponse> {
    return apiRequest<WatermarkConfigResponse>(`/admin/watermarks/configs/${configId}/activate`, {
      method: "POST",
    });
  },

  deactivateConfig(configId: string): Promise<WatermarkConfigResponse> {
    return apiRequest<WatermarkConfigResponse>(`/admin/watermarks/configs/${configId}/deactivate`, {
      method: "POST",
    });
  },

  preview(payload: {
    sample_image_id?: string | null;
    service_slug?: "electrical" | "media-production" | "it-solutions" | null;
    watermark_type: "text" | "logo" | "sponsor" | "combined";
    position: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
    opacity: number;
    width_ratio: number;
    margin_x: number;
    margin_y: number;
    rotation: number;
    is_enabled: boolean;
    layers: WatermarkLayerSettings;
  }): Promise<WatermarkPreviewResponse> {
    return apiRequest<WatermarkPreviewResponse>("/admin/watermarks/preview", {
      method: "POST",
      body: payload,
    });
  },

  reprocess(payload: {
    config_id: string;
    confirm: boolean;
    product_ids?: string[];
  }): Promise<ReprocessResponse> {
    return apiRequest<ReprocessResponse>("/admin/watermarks/reprocess", {
      method: "POST",
      body: payload,
    });
  },
};
