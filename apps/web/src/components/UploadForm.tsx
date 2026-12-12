"use client";

import { useState } from "react";

interface UploadFormProps {
  onUpload: (files: File[]) => Promise<void>;
  disabled?: boolean;
  maxFiles?: number;
}

export function UploadForm({ onUpload, disabled = false, maxFiles = 10 }: UploadFormProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length > maxFiles) {
      setError(`Maximum ${maxFiles} files allowed`);
      return;
    }
    setFiles(selectedFiles);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0 || disabled) return;
    
    setUploading(true);
    setError(null);
    try {
      await onUpload(files);
      setFiles([]);
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="border border-dashed border-line bg-[#FCFAF6] p-5">
        <label htmlFor="file-input" className="block text-sm font-medium text-ink mb-2">
          Select one or more files
        </label>
        <input
          id="file-input"
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.tiff,.tif,.xlsx,.xls,.csv"
          onChange={handleFileChange}
          className="block w-full text-sm text-muted file:mr-4 file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:text-ink"
          disabled={disabled || uploading}
        />
        <p className="mt-3 text-xs text-muted">
          Supported: PDF, JPG/PNG/TIFF, CSV/XLS/XLSX. Max 50MB per file.
        </p>
        {files.length > 0 && (
          <ul className="mt-3 space-y-1 max-h-40 overflow-auto">
            {files.map((f, i) => (
              <li key={i} className="text-sm font-mono text-ink flex items-center gap-2">
                {f.name} ({(f.size / 1024).toFixed(1)} KB)
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button 
          type="submit" 
          className="btn" 
          disabled={disabled || uploading || files.length === 0}
        >
          {uploading ? "Uploading..." : "Upload and process"}
        </button>
      </div>
      {error && (
        <p className="text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2">
          {error}
        </p>
      )}
    </form>
  );
}