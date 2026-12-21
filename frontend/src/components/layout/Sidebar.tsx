// Primary navigation. Collapses to icons on desktop and slides in on mobile.
import { NavLink } from 'react-router-dom';
import { Navigation, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useSidebarCollapsed } from '../../hooks/useSidebarCollapsed';
import { NAV_GROUPS } from './navigation';

export function Sidebar({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  // The mobile drawer is always full width
  const hideWhenCollapsed = collapsed && 'lg:sr-only';

  return (
    <aside
      className={clsx(
        'flex flex-col h-full w-64 flex-shrink-0 bg-noir z-30 transition-all duration-300',
        'fixed lg:static lg:translate-x-0',
        collapsed && 'lg:w-[4.5rem]',
        // invisible keeps the closed mobile drawer out of the tab order
        isOpen ? 'translate-x-0' : '-translate-x-full invisible lg:visible'
      )}
    >
      <div className={clsx('flex items-center justify-between h-16 px-5 border-b border-white/10', collapsed && 'lg:justify-center lg:px-0')}>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-md bg-cherry flex items-center justify-center">
            <Navigation className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <div className={clsx(hideWhenCollapsed)}>
            <span className="font-heading font-extrabold text-white text-lg tracking-[0.18em]">NAVORA</span>
            <p className="text-[10px] text-eggshell/70 leading-none mt-0.5">Intelligence in Every Move</p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="lg:hidden text-eggshell/80 hover:text-white p-1 rounded" aria-label="Close navigation">
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-3 overflow-y-auto" aria-label="Main">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="mb-3">
            <p className={clsx('px-3 py-1.5 text-[10px] font-semibold text-eggshell/60 uppercase tracking-widest', collapsed && 'lg:hidden')}>
              {group.title}
            </p>
            {collapsed && <div className="hidden lg:block mx-2 mb-2 border-t border-white/10" />}
            <ul className="space-y-0.5">
              {group.items.map(({ label, icon: Icon, to }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    onClick={onClose}
                    title={collapsed ? label : undefined}
                    className={({ isActive }) =>
                      clsx(
                        'relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                        collapsed && 'lg:justify-center lg:px-0',
                        isActive ? 'bg-cherry text-white font-semibold' : 'text-eggshell font-medium hover:bg-iron'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-gold" />}
                        <Icon className={'w-[18px] h-[18px] flex-shrink-0'} aria-hidden="true" />
                        <span className={clsx(hideWhenCollapsed)}>{label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : undefined}
        className={clsx('hidden lg:flex items-center gap-3 px-6 py-4 border-t border-white/10 text-xs text-eggshell/70 hover:text-white', collapsed && 'justify-center !px-0')}
      >
        {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <><PanelLeftClose className="w-4 h-4" /> Collapse</>}
      </button>
    </aside>
  );
}
