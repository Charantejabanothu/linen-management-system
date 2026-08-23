import React from "react";
import {
  ClipboardCheck,
  ClipboardPenLine,
  FileText,
  LogOut,
  Star,
  X,
} from "lucide-react";
import type { Page } from "../App";

type Props = {
  onNavigate?: (page: Page) => void;
  page?: Page;
  mobileOpen?: boolean;
  onClose?: () => void;
  onLogout?: () => void;
};

export default function Sidebar({ onNavigate, page, mobileOpen, onClose, onLogout }: Props): React.ReactElement {
  const items: { icon: React.ReactNode; text: string; page: Page }[] = [
    { icon: <ClipboardPenLine size={24} />, text: "Raise Request", page: "raise" },
    { icon: <FileText size={24} />, text: "My Requests", page: "requests" },
    { icon: <ClipboardCheck size={24} />, text: "Collect Dirty Linen", page: "dirtyCollection" },
    { icon: <Star size={24} />, text: "Feedback", page: "feedback" },
  ];

  const content = (
    <>
      <nav className="user-sidebar-nav">
        {items.map((it) => (
          <Menu
            key={it.text}
            icon={it.icon}
            text={it.text}
            active={page === it.page}
            onClick={() => {
              onNavigate?.(it.page);
              onClose?.();
            }}
          />
        ))}
      </nav>
      <button
        type="button"
        onClick={() => {
          onClose?.();
          onLogout?.();
        }}
        className="user-sidebar-logout mt-5 flex w-full items-center gap-3 rounded-lg px-5 py-3 text-left text-base font-semibold text-[#cf3d65] hover:bg-[#fff0f4]"
      >
        <LogOut size={21} />
        <span>Logout</span>
      </button>
    </>
  );

  return (
    <>
      <aside className="user-sidebar hidden w-[240px] shrink-0 border-r border-[#bfdbfe] bg-white/78 px-4 py-7 lg:block">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <aside className="relative min-h-screen w-[min(17rem,82vw)] overflow-y-auto border-r bg-white p-4 shadow-2xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <div className="text-xl font-bold text-[#17213d]">Linen Management System</div>
                <div className="text-xs text-[#2563eb]">User portal</div>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                aria-label="Close navigation"
              >
                <X size={18} />
              </button>
            </div>
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

function Menu({ icon, text, active, onClick }: { icon: React.ReactNode; text: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`user-sidebar-item flex w-full items-center gap-3 rounded-lg px-5 py-3 text-left text-base font-semibold transition ${active ? 'is-active' : ''}`}>
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 truncate">{text}</span>
    </button>
  );
}
