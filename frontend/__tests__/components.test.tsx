import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Header } from "@/components/layout/header";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";

describe("VORKSY Design System & Layout Components", () => {
  it("renders Button variants and accessible loading state", () => {
    render(
      <Button variant="destructive" isLoading>
        Delete Draft
      </Button>,
    );
    const btn = screen.getByRole("button", { name: /Delete Draft/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
  });

  it("renders StatusBadge labels consistently", () => {
    render(<StatusBadge status="pending_review" />);
    expect(screen.getByText("Pending Review")).toBeInTheDocument();
  });

  it("renders DataTable rows and empty state", () => {
    const { rerender } = render(
      <DataTable
        columns={[{ key: "name", header: "Project", render: (row: { id: string; name: string }) => row.name }]}
        rows={[{ id: "1", name: "Marketplace API" }]}
        rowKey={(row) => row.id}
      />,
    );
    expect(screen.getByText("Marketplace API")).toBeInTheDocument();

    rerender(
      <DataTable
        columns={[{ key: "name", header: "Project", render: (row: { id: string; name: string }) => row.name }]}
        rows={[]}
        rowKey={(row) => row.id}
        emptyTitle="Nothing queued"
      />,
    );
    expect(screen.getByText("Nothing queued")).toBeInTheDocument();
  });

  it("renders Header navigation with Services dropdown and mobile toggle", () => {
    render(<Header role="public" />);
    expect(screen.getByText("VORKSY")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Login" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Services" }));
    expect(screen.getByRole("menuitem", { name: "Electrical" })).toHaveAttribute(
      "href",
      "/services/electrical",
    );
    expect(screen.getByRole("menuitem", { name: "Media Production" })).toHaveAttribute(
      "href",
      "/services/media-production",
    );
    expect(screen.getByRole("menuitem", { name: "AI & IT Solutions" })).toHaveAttribute(
      "href",
      "/services/it-solutions",
    );

    const menuBtn = screen.getByRole("button", { name: "Open menu" });
    fireEvent.click(menuBtn);
    expect(screen.getByLabelText("Mobile public navigation")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByLabelText("Mobile public navigation")).not.toBeInTheDocument();
  });
});
