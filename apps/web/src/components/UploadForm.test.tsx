import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { UploadForm } from "./UploadForm";

describe("UploadForm", () => {
  const mockOnUpload = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders file input and submit button", () => {
    render(<UploadForm onUpload={mockOnUpload} />);
    
    expect(screen.getByLabelText(/select one or more files/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /upload and process/i })).toBeInTheDocument();
  });

  it("disables submit button when no files selected", () => {
    render(<UploadForm onUpload={mockOnUpload} />);
    
    const submitButton = screen.getByRole("button", { name: /upload and process/i });
    expect(submitButton).toBeDisabled();
  });

  it("enables submit button when files are selected", () => {
    render(<UploadForm onUpload={mockOnUpload} />);
    
    const fileInput = screen.getByLabelText(/select one or more files/i);
    const file = new File(["test content"], "test.pdf", { type: "application/pdf" });
    
    fireEvent.change(fileInput, { target: { files: [file] } });
    
    const submitButton = screen.getByRole("button", { name: /upload and process/i });
    expect(submitButton).not.toBeDisabled();
  });

  it("shows selected files list", () => {
    render(<UploadForm onUpload={mockOnUpload} />);
    
    const fileInput = screen.getByLabelText(/select one or more files/i);
    const file = new File(["test content"], "invoice.pdf", { type: "application/pdf" });
    
    fireEvent.change(fileInput, { target: { files: [file] } });
    
    expect(screen.getByText(/invoice\.pdf/)).toBeInTheDocument();
  });

  it("calls onUpload with files when submitted", async () => {
    render(<UploadForm onUpload={mockOnUpload} />);
    
    const fileInput = screen.getByLabelText(/select one or more files/i);
    const file = new File(["test content"], "test.pdf", { type: "application/pdf" });
    
    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: /upload and process/i }));
    
    await waitFor(() => {
      expect(mockOnUpload).toHaveBeenCalledWith([file]);
    });
  });

  it("shows error when onUpload fails", async () => {
    mockOnUpload.mockRejectedValueOnce(new Error("Upload failed"));
    render(<UploadForm onUpload={mockOnUpload} />);
    
    const fileInput = screen.getByLabelText(/select one or more files/i);
    const file = new File(["test content"], "test.pdf", { type: "application/pdf" });
    
    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: /upload and process/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/upload failed/i)).toBeInTheDocument();
    });
  });

  it("shows uploading state during upload", async () => {
    let resolveUpload: (value: void) => void;
    mockOnUpload.mockImplementationOnce(() => new Promise((resolve) => {
      resolveUpload = resolve;
    }));
    
    render(<UploadForm onUpload={mockOnUpload} />);
    
    const fileInput = screen.getByLabelText(/select one or more files/i);
    const file = new File(["test content"], "test.pdf", { type: "application/pdf" });
    
    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: /upload and process/i }));
    
    expect(screen.getByRole("button", { name: /uploading.../i })).toBeInTheDocument();
    
    resolveUpload!();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /upload and process/i })).toBeInTheDocument();
    });
  });

  it("respects maxFiles prop", () => {
    render(<UploadForm onUpload={mockOnUpload} maxFiles={2} />);
    
    const fileInput = screen.getByLabelText(/select one or more files/i);
    const files = [
      new File(["1"], "a.pdf", { type: "application/pdf" }),
      new File(["2"], "b.pdf", { type: "application/pdf" }),
      new File(["3"], "c.pdf", { type: "application/pdf" }),
    ];
    
    fireEvent.change(fileInput, { target: { files: files } });
    
    expect(screen.getByText(/maximum 2 files allowed/i)).toBeInTheDocument();
  });

  it("respects disabled prop", () => {
    render(<UploadForm onUpload={mockOnUpload} disabled />);
    
    const submitButton = screen.getByRole("button", { name: /upload and process/i });
    expect(submitButton).toBeDisabled();
  });
});