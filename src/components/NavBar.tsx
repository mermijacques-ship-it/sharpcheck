import type { ReactElement } from 'react';
import type { DeviceType } from '../types';

export type AppTab = 'today' | 'history' | 'data';

interface NavBarProps {
  activeTab: AppTab;
  device: DeviceType;
  onChangeTab: (tab: AppTab) => void;
}

function TodayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3v18h18" />
      <path d="m7 14 4-4 4 3 5-6" />
    </svg>
  );
}

function DataIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
      <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </svg>
  );
}

export function NavBar({ activeTab, device, onChangeTab }: NavBarProps) {
  const items: Array<{ id: AppTab; label: string; icon: ReactElement }> = [
    { id: 'today', label: "Aujourd'hui", icon: <TodayIcon /> },
    { id: 'history', label: 'Évolution', icon: <HistoryIcon /> },
    { id: 'data', label: 'Données', icon: <DataIcon /> },
  ];

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand">
            <svg className="brand-mark" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="8" fill="#131A26" stroke="#2E3C54" strokeWidth="1.5" />
              <path
                d="M6 17h4.5l2.8-7 3.2 12 2.8-8 2 3H26"
                stroke="#10B981"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>SharpCheck</span>
            <span className="device-pill">
              {device === 'mobile' ? 'Mobile (+45 ms)' : 'PC'}
            </span>
          </div>

          <nav className="desktop-nav" aria-label="Navigation principale">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${activeTab === item.id ? 'is-active' : ''}`}
                onClick={() => onChangeTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <nav className="mobile-nav" aria-label="Navigation mobile">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${activeTab === item.id ? 'is-active' : ''}`}
            onClick={() => onChangeTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
