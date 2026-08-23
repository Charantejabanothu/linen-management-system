// Minimal shims to satisfy TypeScript when @types/react is missing
declare module 'react/jsx-runtime';

declare module 'react' {
  export type FormEvent = any;
  export type ReactNode = any;

  export function useState<T>(initialState: T | (() => T)):
    [T, (value: T | ((prev: T) => T)) => void];

  export function useEffect(callback: () => void | (() => void), deps?: any[]): void;

  export function useMemo<T>(factory: () => T, deps?: any[]): T;

  export function useRef<T>(initialValue: T): { current: T };

  export const Fragment: any;
  export const StrictMode: any;
  const React: any;
  export default React;
}

declare namespace React {
  type ChangeEvent<T = Element> = any;
  type FormEvent<T = Element> = any;
}

declare namespace JSX {
  type Element = any;

  interface IntrinsicElements {
    [elemName: string]: any;
  }
  interface HTMLAttributes<T> {
    onChange?: (e: any) => any;
    onClick?: (e: any) => any;
    onSubmit?: (e: any) => any;
  }
}
