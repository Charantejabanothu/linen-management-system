import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, LogOut, Menu } from "lucide-react";
import type { Page } from "../App";

type Props = {
  title: string;
  userName: string;
  userRole: string;
  onMenuOpen?: () => void;
  onNavigate?: (page: Page) => void;
  onLogout?: () => void;
};

export default function Header({
  title,
  userName,
  userRole,
  onMenuOpen,
  onNavigate,
  onLogout,
}: Props): React.ReactElement {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!ref.current) return;
      if (!(e.target instanceof Node)) return;
      if (ref.current.contains(e.target)) return;
      setOpen(false);
    }
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  return (
    <header ref={ref} className="user-header min-h-16 bg-blue-600 border-b border-blue-700 flex items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 relative">
      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={onMenuOpen}
          className="user-header-menu-button rounded-lg p-2 text-white hover:bg-blue-700"
        >
          <Menu size={22} />
        </button>
        <span className="user-header-brand text-sm font-bold text-white sm:text-base">
          Linen Management System
        </span>
      </div>

      <h1 className="user-header-title hidden min-w-0 flex-1 truncate text-center text-base font-semibold text-white sm:block sm:text-lg md:absolute md:left-1/2 md:max-w-[45%] md:-translate-x-1/2">
        {title}
      </h1>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
        <div className="relative">
          <button
            aria-expanded={open}
            onClick={() => setOpen((s) => !s)}
            className="user-header-user-button flex max-w-[42vw] items-center gap-2 rounded-lg border border-blue-400 bg-blue-700 px-3 py-2 text-sm text-white hover:bg-blue-800 sm:max-w-none sm:px-4"
          >
            <span className="truncate">{userName}</span>
            <span className="hidden text-xs font-medium uppercase text-gray-500 sm:inline">
              {userRole}
            </span>
            <ChevronDown size={16} />
          </button>

          {open && (
            <ul role="menu" className="absolute right-0 mt-2 w-48 bg-white border rounded-md shadow-lg z-50">
              <li
                role="menuitem"
                tabIndex={0}
                onClick={() => {
                  setOpen(false);
                  onNavigate?.('profile');
                }}
                className="px-4 py-2 hover:bg-gray-50 cursor-pointer"
              >
                Profile
              </li>
              <li
                role="menuitem"
                tabIndex={0}
                onClick={() => {
                  setOpen(false);
                  onNavigate?.('settings');
                }}
                className="px-4 py-2 hover:bg-gray-50 cursor-pointer"
              >
                Settings
              </li>
              <li
                role="menuitem"
                tabIndex={0}
                onClick={() => {
                  setOpen(false);
                  onLogout?.();
                }}
                className="flex cursor-pointer items-center gap-2 px-4 py-2 text-red-700 hover:bg-red-50"
              >
                <LogOut size={16} />
                Logout
              </li>
            </ul>
          )}
        </div>
      </div>
    </header>
  );
}
