import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DocumentTable, DocumentStats } from "./DocumentTable";

const mockDocuments = [
  {
    id: "doc-1",
    original_name: "invoice-001.pdf",
    filename: "abc123.pdf",
    mime_type: "application/pdf",
    file_size: 1024,
    status: "completed",
    created_at: "2024-01-15T10:00:00Z",
    processed_at: "2024-01-15T10:01:00Z",
    error_reason: null,
  },
  {
    id: "doc-2",
    original_name: "receipt.jpg",
    filename: "def456.jpg",
    mime_type: "image/jpeg",
    file_size: 2048,
    status: "needs_review",
    created_at: "2024-01-16T10:00:00Z",
    processed_at: "2024-01-16T10:02:00Z",
    error_reason: "Missing required field",
  },
  {
    id: "doc-3",
    original_name: "failed.csv",
    filename: "ghi789.csv",
    mime_type: "text/csv",
    file_size: 512,
    status: "failed",
    created_at: "2024-01-17T10:00:00Z",
    processed_at: null,
    error_reason: "Processing error",
  },
];

describe("DocumentTable", () => {
  it("renders loading state", () => {
    render(<DocumentTable documents={[]} loading />);
    expect(screen.getByText(/loading documents/i)).toBeInTheDocument();
  });

  it("renders empty state", () => {
    render(<DocumentTable documents={[]} />);
    expect(screen.getByText(/no documents yet/i)).toBeInTheDocument();
  });

  it("renders documents with correct data", () => {
    render(<DocumentTable documents={mockDocuments} />);
    
    expect(screen.getByText("invoice-001.pdf")).toBeInTheDocument();
    expect(screen.getByText("receipt.jpg")).toBeInTheDocument();
    expect(screen.getByText("failed.csv")).toBeInTheDocument();
  });

  it("shows status badges with correct classes", () => {
    render(<DocumentTable documents={mockDocuments} />);
    
    const completedBadge = screen.getByText("completed");
    const reviewBadge = screen.getByText("needs_review");
    const failedBadge = screen.getByText("failed");
    
    expect(completedBadge).toHaveClass("border-green-200");
    expect(reviewBadge).toHaveClass("border-amber-200");
    expect(failedBadge).toHaveClass("border-red-200");
  });

  it("shows error reason when present", () => {
    render(<DocumentTable documents={mockDocuments} />);
    
    expect(screen.getByText("Missing required field")).toBeInTheDocument();
    expect(screen.getByText("Processing error")).toBeInTheDocument();
  });

  it("shows document IDs as monospace", () => {
    render(<DocumentTable documents={mockDocuments} />);
    
    expect(screen.getByText("doc-1")).toHaveClass("font-mono");
  });

  it("renders links to document detail pages", () => {
    render(<DocumentTable documents={mockDocuments} />);
    
    const links = screen.getAllByRole("link", { name: /open/i });
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAttribute("href", "/documents/doc-1");
    expect(links[1]).toHaveAttribute("href", "/documents/doc-2");
    expect(links[2]).toHaveAttribute("href", "/documents/doc-3");
  });
});

describe("DocumentStats", () => {
  it("renders correct counts", () => {
    render(<DocumentStats total={10} completed={5} review={3} failed={2} />);
    
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("renders correct labels", () => {
    render(<DocumentStats total={10} completed={5} review={3} failed={2} />);
    
    expect(screen.getByText("Documents")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
  });
});