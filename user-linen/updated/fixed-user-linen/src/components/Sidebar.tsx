import React from "react";
import { Activity, Layers, ShieldCheck, GitBranch } from "lucide-react";

type Props = {
  onNavigate?: (page: string) => void;
  page?: string;
  mobileOpen?: boolean;
  onClose?: () => void;
};

export default function Sidebar({ onNavigate, page, mobileOpen, onClose }: Props): React.ReactElement {
  const items: { icon: React.ReactNode; text: string; page: string }[] = [
    { icon: <Activity />, text: "Clinical User Desk", page: "home" },
    { icon: <GitBranch />, text: "Workflow Pipeline", page: "pipeline" },
    { icon: <Layers />, text: "Linen Fleet Grid", page: "fleet" },
    { icon: <ShieldCheck />, text: "Patient Management", page: "patients" },
    { icon: <ShieldCheck />, text: "Investigations", page: "investigations" },
    { icon: <ShieldCheck />, text: "My Requests", page: "requests" },
  ];

  return (
    <>
      <aside className="hidden md:block w-64 bg-white border-r min-h-screen p-5">
      <div className="mb-8">
        <div className="text-xl font-bold text-teal-700">👕 LMS LINEN OPS</div>
        <div className="text-xs text-gray-400">RFID REAL-TIME SUPPLY CHAIN</div>
      </div>

      <nav>
        {items.map((it) => (
          <Menu
            key={it.text}
            icon={it.icon}
            text={it.text}
            active={page === it.page}
            onClick={() => onNavigate && onNavigate(it.page)}
          />
        ))}
      </nav>

      <div className="mt-10 border rounded-xl p-4 text-sm">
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

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <aside className="relative w-64 bg-white min-h-screen p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-xl font-bold text-teal-700">👕 LMS LINEN OPS</div>
                <div className="text-xs text-gray-400">RFID REAL-TIME SUPPLY CHAIN</div>
              </div>
              <button onClick={onClose} className="px-2 py-1 rounded hover:bg-gray-100">Close</button>
            </div>

            <nav>
              {items.map((it) => (
                <Menu
                  key={it.text}
                  icon={it.icon}
                  text={it.text}
                  active={page === it.page}
                  onClick={() => {
                    onNavigate && onNavigate(it.page);
                    onClose && onClose();
                  }}
                />
              ))}
            </nav>
          </aside>
        </div>
      )}
    </>
  );
}

function Menu({ icon, text, active, onClick }: { icon: React.ReactNode; text: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`w-full text-left flex gap-3 items-center p-3 rounded-lg ${active ? 'bg-teal-50 font-semibold' : 'hover:bg-teal-50'}`}>
      {icon}
      <span>{text}</span>
    </button>
  );
}
