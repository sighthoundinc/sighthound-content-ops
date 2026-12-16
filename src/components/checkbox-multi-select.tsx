"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { AppIcon } from "@/lib/icons";

type MultiSelectOption = {
  value: string;
  label: string;
  selectedLabel?: string;
};

export function CheckboxMultiSelect({
  label,
  options,
  selectedValues,
  onChange,
}: {
  label: string;
  options: MultiSelectOption[];
  selectedValues: string[];
  onChange: (nextValues: string[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  useEffect(() => {
    const handleGlobalPopoverClose = () => {
      setIsOpen(false);
    };
    const handleOtherDropdownOpened = (
      event: CustomEvent<{ id?: string }>
    ) => {
      if (event.detail?.id === dropdownId) {
        return;
      }
      setIsOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener(
      "app:close-popovers",
      handleGlobalPopoverClose as EventListener
    );
    window.addEventListener(
      "app:dropdown-opened",
      handleOtherDropdownOpened as EventListener
    );
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener(
        "app:close-popovers",
        handleGlobalPopoverClose as EventListener
      );
      window.removeEventListener(
        "app:dropdown-opened",
        handleOtherDropdownOpened as EventListener
      );
      window.removeEventListener("keydown", handleEscape);
    };
  }, [dropdownId]);

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);
  const selectedLabels = useMemo(
    () =>
      options
        .filter((option) => selectedSet.has(option.value))
        .map((option) => option.selectedLabel ?? option.label),
    [options, selectedSet]
  );

  const triggerText =
    selectedLabels.length === 0
      ? label
      : selectedLabels.length <= 2
        ? `${label}: ${selectedLabels.join(", ")}`
        : `${label}: ${selectedLabels.length} selected`;

  const toggleValue = (value: string) => {
    if (selectedSet.has(value)) {
      onChange(selectedValues.filter((nextValue) => nextValue !== value));
      return;
    }
    onChange([...selectedValues, value]);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className="flex w-full items-center justify-between rounded-md border border-[color:var(--sh-gray-200)] bg-white px-3 py-2 text-left text-sm text-navy-500"
        onClick={() => {
          setIsOpen((previous) => {
            const nextIsOpen = !previous;
            if (nextIsOpen) {
              window.dispatchEvent(
                new CustomEvent("app:dropdown-opened", {
                  detail: { id: dropdownId },
                })
              );
            }
            return nextIsOpen;
          });
        }}
      >
        <span className="truncate">{triggerText}</span>
        <AppIcon
          name={isOpen ? "chevronUp" : "chevronDown"}
          boxClassName="ml-3 h-3 w-3"
          size={12}
          className="text-navy-500"
        />
      </button>

      {isOpen ? (
        <div className="menu-pop origin-top absolute z-30 mt-1 w-full min-w-56 rounded-md border border-[color:var(--sh-gray-200)] bg-white p-2 shadow-brand-md">
          <div className="mb-2 flex items-center justify-between border-b border-[color:var(--sh-gray)] pb-2">
            <button
              type="button"
              className="text-xs font-medium text-navy-500 hover:text-ink"
              onClick={() => {
                onChange(options.map((option) => option.value));
              }}
            >
              Select all
            </button>
            <button
              type="button"
              className="text-xs font-medium text-navy-500 hover:text-ink"
              onClick={() => {
                onChange([]);
              }}
            >
              Clear
            </button>
          </div>
          <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {options.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-navy-500 hover:bg-blurple-50"
              >
                <input
                  type="checkbox"
                  checked={selectedSet.has(option.value)}
                  onChange={() => {
                    toggleValue(option.value);
                  }}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
