import * as React from "react";

import { cn } from "@/lib/utils";
import { fieldClass } from "./field-styles";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          fieldClass,
          "flex h-12 py-2 file:mr-3 file:h-8 file:rounded-full file:border-0 file:bg-card file:px-3 file:text-sm file:font-medium file:text-foreground",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
