declare module '*.jsx' {
  import * as React from 'react';
  const Component: React.ComponentType<unknown>;
  export default Component;
}

declare module '*.js' {
  import * as React from 'react';
  const Component: React.ComponentType<unknown>;
  export default Component;
}
