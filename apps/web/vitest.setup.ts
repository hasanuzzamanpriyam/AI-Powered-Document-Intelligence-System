// Vitest setup for Web tests
import React from 'react';
import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Make React available globally for JSX transform
global.React = React;

// Mock Next.js router
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  useParams: () => ({ id: 'test-id' }),
  usePathname: () => '/documents/test-id',
  useSearchParams: () => new URLSearchParams(),
}));

// Mock fetch for API calls
global.fetch = vi.fn();

// Mock environment
process.env.NEXT_PUBLIC_API_URL = 'http://localhost:3000/api';