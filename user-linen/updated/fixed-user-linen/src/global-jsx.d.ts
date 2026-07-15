import * as React from 'react';

declare global {
  namespace JSX {
    // Make JSX.Element alias React.ReactElement so existing code using JSX.Element compiles
    type Element = React.ReactElement;
    interface IntrinsicElements {
      [elemName: string]: any;
    }
  }
}

export {};
