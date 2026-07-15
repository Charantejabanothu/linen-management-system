import React from "react";
import { AlertTriangle, PackageCheck, RefreshCcw, Star, X } from "lucide-react";
import type { Page } from "../App";

type Props = {
  onNavigate?: (page: Page) => void;
  page?: Page;
  mobileOpen?: boolean;
  onClose?: () => void;
};

export default function Sidebar({ onNavigate, page, mobileOpen, onClose }: Props): React.ReactElement {
  const items: { icon: React.ReactNode; text: string; page: Page }[] = [
    { icon: <RefreshCcw size={18} />, text: "New Request", page: "raise" },
    { icon: <PackageCheck size={18} />, text: "Request History", page: "requests" },
    { icon: <AlertTriangle size={18} />, text: "Report Complaint", page: "complaint" },
    { icon: <Star size={18} />, text: "Feedback & Rating", page: "feedback" },
  ];

  return (
    <>
      {/* Hidden slide-out sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <aside className="relative min-h-screen w-[min(20rem,86vw)] overflow-y-auto border-r bg-white p-5 shadow-2xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <div className="text-xl font-bold text-teal-700">Linen Management System</div>
                <div className="text-xs text-gray-400">AIG hospitals</div>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                aria-label="Close navigation"
              >
                <X size={18} />
              </button>
            </div>

            <nav>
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

            <div className="mt-8 rounded-xl border p-4 text-sm">
              <p>
                Total Fleet:
                <b className="float-right">12 units</b>
              </p>

              <p>
                Soiled waiting:
                <b className="float-right text-orange-500">1 units</b>
              </p>

              <p>
                Self-washing:
                <b className="float-right text-purple-500">2 units</b>
              </p>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

function Menu({ icon, text, active, onClick }: { icon: React.ReactNode; text: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`w-full text-left flex gap-3 items-center p-3 rounded-lg ${active ? 'bg-teal-50 font-semibold' : 'hover:bg-teal-50'}`}>
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 truncate">{text}</span>
    </button>
  );
}
