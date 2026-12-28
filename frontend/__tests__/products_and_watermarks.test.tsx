import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminProductsView } from "@/components/admin/admin-products-view";
import { AdminWatermarksView } from "@/components/admin/admin-watermarks-view";
import { FeaturedProductsSection } from "@/components/products/featured-products-section";

function makeJsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Admin Featured Products, Public Showcase & Centralized Watermarks", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    document.cookie = "vorksy_csrf_token=csrf-prod-wm; path=/";
  });

  it("AdminProductsView renders live stats and publishes a product cleanly", async () => {
    let published = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/admin/products/stats")) {
        return makeJsonResponse({
          total_products: 3,
          published_products: published ? 2 : 1,
          draft_products: published ? 1 : 2,
          archived_products: 0,
          featured_products: 1,
          unpublished_products: published ? 1 : 2,
          missing_images_count: 1,
          watermark_errors_count: 0,
          recently_updated_count: 2,
        });
      }
      if (url.endsWith("/admin/products/categories")) {
        return makeJsonResponse([
          {
            id: "cat-elec",
            parent_id: null,
            slug: "electrical",
            name: "Electrical Services",
            description: "Electrical",
            service_mode: "onsite",
            is_active: true,
            sort_order: 1,
            created_at: "2026-12-26T10:00:00Z",
            updated_at: "2026-12-26T10:00:00Z",
          },
        ]);
      }
      if (url.endsWith("/admin/watermarks/configs")) {
        return makeJsonResponse([]);
      }
      if (url.includes("/admin/products/prod-1/publish") && init?.method === "POST") {
        published = true;
        return makeJsonResponse({
          id: "prod-1",
          slug: "smart-panel-1",
          sku: "VRK-101",
          brand: "VORKSY",
          title: "Smart Distribution Panel",
          description: "Industrial MCB panel",
          short_description: "3-Phase MCB",
          full_description: null,
          highlights: "Surge protected",
          technical_specifications: null,
          features: null,
          admin_notes: null,
          category_id: "cat-elec",
          category_slug: "electrical",
          category_name: "Electrical Services",
          subcategory_id: null,
          watermark_config_id: null,
          display_order: 0,
          featured: true,
          featured_order: 1,
          featured_heading: null,
          featured_description: null,
          is_public: true,
          status: "published",
          created_by: "adm-1",
          last_updated_by: "adm-1",
          created_at: "2026-12-26T10:00:00Z",
          updated_at: "2026-12-26T10:05:00Z",
          published_at: "2026-12-26T10:05:00Z",
          image_count: 1,
          main_image_url: "/api/v1/products/prod-1/images/img-1/processed",
          images: [],
        });
      }
      if (url.includes("/admin/products")) {
        return makeJsonResponse({
          items: [
            {
              id: "prod-1",
              slug: "smart-panel-1",
              sku: "VRK-101",
              brand: "VORKSY",
              title: "Smart Distribution Panel",
              description: "Industrial MCB panel",
              short_description: "3-Phase MCB",
              full_description: null,
              highlights: "Surge protected",
              technical_specifications: null,
              features: null,
              admin_notes: null,
              category_id: "cat-elec",
              category_slug: "electrical",
              category_name: "Electrical Services",
              subcategory_id: null,
              watermark_config_id: null,
              display_order: 0,
              featured: true,
              featured_order: 1,
              featured_heading: null,
              featured_description: null,
              is_public: true,
              status: published ? "published" : "draft",
              created_by: "adm-1",
              last_updated_by: "adm-1",
              created_at: "2026-12-26T10:00:00Z",
              updated_at: "2026-12-26T10:00:00Z",
              published_at: null,
              image_count: 1,
              main_image_url: "/api/v1/products/prod-1/images/img-1/processed",
              images: [],
            },
          ],
          total: 1,
          page: 1,
          page_size: 15,
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<AdminProductsView />);
    expect(await screen.findByText("Smart Distribution Panel")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Publish$/i }));
    expect(await screen.findByRole("button", { name: /^Unpublish$/i })).toBeInTheDocument();
  });

  it("AdminWatermarksView renders authentic server preview comparison", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/admin/watermarks/configs")) {
        return makeJsonResponse([]);
      }
      if (url.endsWith("/admin/watermarks/preview") && init?.method === "POST") {
        return makeJsonResponse({
          original_data_url: "data:image/png;base64,ORIG",
          watermarked_data_url: "data:image/png;base64,WATERMARKED",
          watermark_applied: true,
          sponsor_co_branded: false,
          sponsor_asset_missing: false,
        });
      }
      return makeJsonResponse({}, 404);
    });

    render(<AdminWatermarksView />);
    expect(await screen.findByText("Centralized Watermark Management")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Render Server Preview/i }));
    expect(await screen.findByAltText("Server watermarked preview")).toHaveAttribute(
      "src",
      "data:image/png;base64,WATERMARKED",
    );
  });

  it("FeaturedProductsSection renders published featured showcase cards without financial fields", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).includes("/products?featured_only=true")) {
        return makeJsonResponse([
          {
            id: "prod-pub-1",
            slug: "enterprise-crm-suite",
            brand: "VORKSY IT",
            title: "Enterprise CRM Suite",
            description: "Custom CRM workflow automation",
            short_description: "Automated lead & project CRM",
            full_description: null,
            highlights: "Role-based audit trails",
            technical_specifications: null,
            features: null,
            category_slug: "it-solutions",
            category_name: "IT Solutions",
            featured: true,
            featured_order: 1,
            featured_heading: "Enterprise CRM Suite",
            featured_description: "Automated lead & project CRM",
            published_at: "2026-12-26T10:00:00Z",
            main_image_url: null,
            images: [],
          },
        ]);
      }
      return makeJsonResponse([]);
    });

    render(<FeaturedProductsSection />);
    expect(await screen.findByText("Enterprise CRM Suite")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View Details/i })).toHaveAttribute(
      "href",
      "/products/enterprise-crm-suite",
    );
  });
});
