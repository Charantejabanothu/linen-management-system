import React, { useState, useRef, useEffect } from "react";
import { Bell, ChevronDown, ClipboardPenLine, Layers, LogOut, Menu, UserRound } from "lucide-react";
import type { Page } from "../App";

type Props = {
  title: string;
  userName: string;
  userRole: string;
  onMenuOpen?: () => void;
  onNavigate?: (page: Page) => void;
  onLogout?: () => void;
  notificationCount?: number;
};

export default function Header({
  title,
  userName,
  userRole,
  onMenuOpen,
  onNavigate,
  onLogout,
  notificationCount = 0,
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
    <header ref={ref} className="user-header relative z-30 flex min-h-20 items-center justify-between gap-3 border-b border-[#bfdbfe] bg-white px-4 py-3 shadow-[0_2px_18px_rgba(37,99,235,0.10)] sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-4 lg:flex-none">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={onMenuOpen}
          className="user-header-menu-button rounded-lg p-2 text-[#2563eb] hover:bg-[#eff6ff] lg:hidden"
        >
          <Menu size={22} />
        </button>
        <span className="user-header-logo inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg shadow-[0_10px_22px_rgba(37,99,235,0.22)]">
          <Layers size={25} />
        </span>
        <span className="user-header-brand truncate text-lg font-bold text-[#17213d] sm:text-2xl">
          Linen Management System
        </span>
      </div>

      <div className="user-header-title hidden min-w-0 flex-1 items-center justify-center gap-3 text-center text-base font-bold text-[#2563eb] lg:absolute lg:left-1/2 lg:flex lg:max-w-[36%] lg:-translate-x-1/2 lg:text-xl">
        <ClipboardPenLine size={28} />
        <h1 className="truncate">{title}</h1>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          className="user-header-bell relative hidden h-11 w-11 items-center justify-center rounded-full text-[#52627f] hover:bg-[#f4f6ff] sm:inline-flex"
          aria-label={notificationCount > 0 ? `${notificationCount} notifications` : "Open notifications"}
          onClick={() => onNavigate?.("notifications")}
        >
            <Bell size={24} />
            {notificationCount > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563eb] px-1 text-[11px] font-bold text-white">
                {notificationCount}
              </span>
            )}
        </button>
        <div className="relative">
          <button
            aria-expanded={open}
            onClick={() => setOpen((s) => !s)}
            className="user-header-user-button flex max-w-[42vw] items-center gap-3 rounded-full border border-[#93c5fd] bg-[#f8fbff] px-2.5 py-1.5 text-sm text-[#17213d] shadow-sm hover:bg-[#eef6ff] sm:max-w-none sm:px-3.5"
          >
            <span className="user-header-avatar inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#d9edff]">
              <UserRound size={24} />
            </span>
            <span className="hidden min-w-0 text-left sm:block">
              <span className="block truncate text-base font-bold leading-5">{userName}</span>
              <span className="block text-xs font-semibold uppercase tracking-wide text-[#56627e]">
                {userRole}
              </span>
            </span>
            <ChevronDown size={18} className="text-[#52627f]" />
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
