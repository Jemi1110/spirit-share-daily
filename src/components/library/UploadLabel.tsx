import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface UploadLabelProps {
  isUploading: boolean;
  onUpload: (file: File) => void;
  className?: string;
  children: ReactNode;
}

/** Anything that opens the file picker when pressed */
export const UploadLabel = ({ isUploading, onUpload, className, children }: UploadLabelProps) => (
  <label className={cn('relative cursor-pointer focus-within:ring-2 focus-within:ring-ring', isUploading && 'pointer-events-none opacity-50', className)}>
    {children}
    <input
      type="file"
      accept=".pdf,.epub,.txt,.json,.xml"
      disabled={isUploading}
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = ''; // So the same file can be chosen again
        if (file) onUpload(file);
      }}
      className="sr-only"
    />
  </label>
);
