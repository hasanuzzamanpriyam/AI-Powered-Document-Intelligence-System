import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SearchForm, SearchResults } from "./SearchForm";

describe("SearchForm", () => {
  const mockOnSearch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders all filter fields", () => {
    render(<SearchForm onSearch={mockOnSearch} />);
    
    expect(screen.getByPlaceholderText(/e\.g\. acme hosting invoice/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/supplier name/i)).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
    // Date inputs use <label> elements
    expect(screen.getByText(/date from/i)).toBeInTheDocument();
    expect(screen.getByText(/date to/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/use semantic ranking/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /search/i })).toBeInTheDocument();
  });

  it("calls onSearch with filters when submitted", async () => {
    render(<SearchForm onSearch={mockOnSearch} />);
    
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. acme hosting invoice/i), {
      target: { value: "test query" }
    });
    fireEvent.change(screen.getByPlaceholderText(/supplier name/i), {
      target: { value: "Acme Corp" }
    });
    fireEvent.click(screen.getByRole("button", { name: /search/i }));
    
    await waitFor(() => {
      expect(mockOnSearch).toHaveBeenCalledWith(
        expect.objectContaining({
          q: "test query",
          supplier_name: "Acme Corp",
          semantic: true,
        })
      );
    });
  });

  it("disables submit button when loading", () => {
    render(<SearchForm onSearch={mockOnSearch} loading />);
    
    const button = screen.getByRole("button", { name: /searching.../i });
    expect(button).toBeDisabled();
  });

  it("shows results count when provided", () => {
    render(<SearchForm onSearch={mockOnSearch} resultsCount={5} />);
    
    expect(screen.getByText(/5 result\(s\)/i)).toBeInTheDocument();
  });

  it("includes initial filters", () => {
    render(<SearchForm onSearch={mockOnSearch} initialFilters={{ q: "initial", semantic: false }} />);
    
    expect(screen.getByPlaceholderText(/e\.g\. acme hosting invoice/i)).toHaveValue("initial");
    expect(screen.getByLabelText(/use semantic ranking/i)).not.toBeChecked();
  });
});

describe("SearchResults", () => {
  const mockResults = [
    {
      document: {
        id: "doc-1",
        original_name: "invoice-001.pdf",
        filename: "abc123.pdf",
        status: "completed",
        created_at: "2024-01-15T10:00:00Z",
      },
      invoice: {
        invoice_number: "INV-001",
        supplier_name: "Acme Corp",
        customer_name: "Buyer Inc",
        invoice_date: "2024-01-15",
        total: 1000,
        currency: "USD",
      },
      score: 0.95,
      content_summary: "Invoice from Acme Corp...",
    },
    {
      document: {
        id: "doc-2",
        original_name: "receipt.jpg",
        filename: "def456.jpg",
        status: "needs_review",
        created_at: "2024-01-16T10:00:00Z",
      },
      invoice: {
        invoice_number: "R-002",
        supplier_name: "QuickMart",
        customer_name: "John Doe",
        invoice_date: "2024-01-16",
        total: 50,
        currency: "USD",
      },
      score: 0.72,
    },
  ];

  const mockOnOpen = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading state", () => {
    render(<SearchResults results={[]} loading onOpenDocument={mockOnOpen} />);
    expect(screen.getByText(/searching/i)).toBeInTheDocument();
  });

  it("renders empty state", () => {
    render(<SearchResults results={[]} onOpenDocument={mockOnOpen} />);
    expect(screen.getByText(/no results yet/i)).toBeInTheDocument();
  });

  it("renders results with correct data", () => {
    render(<SearchResults results={mockResults} onOpenDocument={mockOnOpen} />);
    
    expect(screen.getByText("invoice-001.pdf")).toBeInTheDocument();
    expect(screen.getByText("receipt.jpg")).toBeInTheDocument();
    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getByText("QuickMart")).toBeInTheDocument();
    expect(screen.getByText("INV-001")).toBeInTheDocument();
    expect(screen.getByText("R-002")).toBeInTheDocument();
  });

  it("shows correct status badges", () => {
    render(<SearchResults results={mockResults} onOpenDocument={mockOnOpen} />);
    
    const completedBadge = screen.getByText("completed");
    const reviewBadge = screen.getByText("needs_review");
    
    expect(completedBadge).toHaveClass("border-green-200");
    expect(reviewBadge).toHaveClass("border-amber-200");
  });

  it("shows scores with 3 decimal places", () => {
    render(<SearchResults results={mockResults} onOpenDocument={mockOnOpen} />);
    
    expect(screen.getByText("0.950")).toBeInTheDocument();
    expect(screen.getByText("0.720")).toBeInTheDocument();
  });

  it("calls onOpenDocument when Open button clicked", () => {
    render(<SearchResults results={mockResults} onOpenDocument={mockOnOpen} />);
    
    // Get the first "Open" button
    const openButtons = screen.getAllByRole("button", { name: /open/i });
    fireEvent.click(openButtons[0]);
    expect(mockOnOpen).toHaveBeenCalledWith("doc-1");
  });

  it("shows content summary when available", () => {
    render(<SearchResults results={mockResults} onOpenDocument={mockOnOpen} />);
    
    expect(screen.getByText(/invoice from acme corp/i)).toBeInTheDocument();
  });

  it("shows amount with currency", () => {
    render(<SearchResults results={mockResults} onOpenDocument={mockOnOpen} />);
    
    expect(screen.getByText("1000 USD")).toBeInTheDocument();
    expect(screen.getByText("50 USD")).toBeInTheDocument();
  });
});