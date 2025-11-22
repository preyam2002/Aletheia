"use client";

import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";

interface SearchInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  onSearch?: (value: string) => void;
  debounceMs?: number;
  showClearButton?: boolean;
  onClear?: () => void;
}

export function SearchInput({
  onSearch,
  debounceMs = 300,
  showClearButton = false,
  onClear,
  className,
  value,
  onChange,
  ...inputProps
}: SearchInputProps) {
  const [internalValue, setInternalValue] = useState(value || "");
  const hasValue = (value || internalValue)?.toString().length > 0;

  useEffect(() => {
    if (value !== undefined) {
      setInternalValue(value);
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setInternalValue(newValue);
    onChange?.(e);
    
    if (onSearch) {
      const timeoutId = setTimeout(() => {
        onSearch(newValue);
      }, debounceMs);
      return () => clearTimeout(timeoutId);
    }
  };

  const handleClear = () => {
    setInternalValue("");
    if (onChange) {
      const event = {
        target: { value: "" },
      } as React.ChangeEvent<HTMLInputElement>;
      onChange(event);
    }
    onClear?.();
    onSearch?.("");
  };

  return (
    <div className="relative flex-1">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input
        {...inputProps}
        value={value !== undefined ? value : internalValue}
        onChange={handleChange}
        className={cn(
          "pl-10",
          showClearButton && hasValue && "pr-10",
          className
        )}
      />
      {showClearButton && hasValue && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

