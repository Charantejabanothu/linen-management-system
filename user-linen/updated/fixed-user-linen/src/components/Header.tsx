import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Menu as MenuIcon } from "lucide-react";

export default function Header({ onNavigate, onToggleSidebar }: { onNavigate?: (page: string) => void; onToggleSidebar?: () => void }): React.ReactElement {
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
    <header ref={ref as any} className="h-16 bg-white border-b flex items-center justify-between px-8 relative">
      <div className="font-semibold text-gray-700">Linen Management System</div>

      <div className="flex items-center gap-6">
        <div className="md:hidden">
          <button onClick={() => onToggleSidebar && onToggleSidebar()} className="p-2 rounded bg-gray-100">
            <MenuIcon size={18} />
          </button>
        </div>

        <div className="text-sm text-gray-500">ROLE SIMULATION SYSTEM</div>

        <div className="relative">
          <button
            aria-expanded={open}
            onClick={() => setOpen((s) => !s)}
            className="bg-gray-100 px-4 py-2 rounded-lg flex gap-2 items-center"
          >
            Sarah Jenkins, RN
            <ChevronDown size={16} />
          </button>

          {open && (
            <ul role="menu" className="absolute right-0 mt-2 w-48 bg-white border rounded-md shadow-lg z-50">
              <li
                role="menuitem"
                tabIndex={0}
                onClick={() => {
                  setOpen(false);
                  onNavigate && onNavigate('profile');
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
                  onNavigate && onNavigate('settings');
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
                  onNavigate && onNavigate('signout');
                }}
                className="px-4 py-2 hover:bg-gray-50 cursor-pointer"
              >
                Sign out
              </li>
            </ul>
          )}
        </div>
      </div>
    </header>
  );
}
