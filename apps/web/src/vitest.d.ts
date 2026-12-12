/// <reference types="vitest/globals" />
/// <reference types="@testing-library/jest-dom" />

import '@testing-library/jest-dom';

declare global {
  namespace Vi {
    interface Assertion<T = any> {
      toBeInTheDocument(): T;
      toBeDisabled(): T;
      toHaveClass(className: string): T;
      toHaveValue(value: string | number): T;
      toHaveAttribute(name: string, value?: string): T;
      toBeChecked(): T;
    }
  }
}