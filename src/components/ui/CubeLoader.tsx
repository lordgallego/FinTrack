/*
 * From Uiverse.io by andrew-demchenk0 - https://uiverse.io/andrew-demchenk0/new-kangaroo-60
 * MIT License, Copyright (c) andrew-demchenk0 (A)
 */

import React from 'react';
import './cube-loader.css';

interface CubeLoaderProps {
  label?: string;
}

export const CubeLoader: React.FC<CubeLoaderProps> = ({ label }) => {
  return (
    <div className="flex flex-col items-center justify-center gap-12" role="status" aria-live="polite">
      <div className="uiv-cube-loader" aria-hidden="true">
        <div className="uiv-cube-top" />
        <div className="uiv-cube-wrapper">
          <span style={{ '--i': 0 } as React.CSSProperties} className="uiv-cube-span" />
          <span style={{ '--i': 1 } as React.CSSProperties} className="uiv-cube-span" />
          <span style={{ '--i': 2 } as React.CSSProperties} className="uiv-cube-span" />
          <span style={{ '--i': 3 } as React.CSSProperties} className="uiv-cube-span" />
        </div>
      </div>
      {label && (
        <p className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
      )}
    </div>
  );
};
