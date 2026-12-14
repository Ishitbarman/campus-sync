import { useEffect, useState, type ComponentType, type SVGProps, createContext, useContext } from 'react';
import {
  AttendanceIcon,
  BrandMark,
  CompareIcon,
  DashboardIcon,
  InspectorIcon,
  LectureIcon,
  PresentIcon,
  TheoryIcon,
} from './components/Icons';
import { Compare } from './pages/Compare';
import { Dashboard } from './pages/Dashboard';
import { Inspector } from './pages/Inspector';
import { Theory } from './pages/Theory';
import { Upload } from './pages/Upload';

interface NavItem {
  path: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const NAV: NavItem[] = [
  { path: '', label: 'Dashboard', Icon: DashboardIcon },
  { path: 'attendance', label: 'Attendance Upload', Icon: AttendanceIcon },
  { path: 'lecture', label: 'Lecture Upload', Icon: LectureIcon },
  { path: 'compare', label: 'Compare', Icon: CompareIcon },
  { path: 'inspector', label: 'Transfer Inspector', Icon: InspectorIcon },
  { path: 'theory', label: 'Theory', Icon: TheoryIcon },
];

function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => setRoute(read());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

interface PresentationContextValue {
  presenting: boolean;
  setPresenting: (v: boolean) => void;
}

const PresentationContext = createContext<PresentationContextValue | null>(null);

export function usePresentation() {
  const ctx = useContext(PresentationContext);
  if (!ctx) throw new Error('usePresentation must be used within PresentationProvider');
  return ctx;
}

export function App() {
  const [page = '', param] = useRoute();
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        setPresenting((prev) => !prev);
      } else if (event.key === 'Escape' && presenting) {
        setPresenting(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presenting]);

  return (
    <PresentationContext.Provider value={{ presenting, setPresenting }}>
      <div className={`app-shell${presenting ? ' presenting' : ''}`}>
        {!presenting && (
          <aside className="sidebar" aria-label="Primary navigation">
            <a href="#/" className="brand-block">
              <BrandMark className="brand-icon" />
              <div>
                <span className="brand-name">CampusSync</span>
                <span className="brand-tagline">Reliable campus uploads</span>
              </div>
            </a>

            <nav className="nav-list">
              {NAV.map(({ path, label, Icon }) => {
                const active = page === path;
                return (
                  <a
                    key={path}
                    href={`#/${path}`}
                    className={`nav-link${active ? ' active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon width={19} height={19} />
                    <span>{label}</span>
                  </a>
                );
              })}
            </nav>

            <div className="sidebar-footer">
              <button
                type="button"
                className="btn-present"
                onClick={() => setPresenting(true)}
                title="Hide sidebar for projector demo (F)"
              >
                <PresentIcon width={17} height={17} />
                <span>Presentation mode</span>
                <kbd>F</kbd>
              </button>
            </div>
          </aside>
        )}

        <div className="main-wrap">
          {presenting && (
            <div className="present-bar">
              <span className="present-title">
                <BrandMark width={20} height={20} className="brand-icon" />
                CampusSync · Presentation mode
              </span>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setPresenting(false)}>
                Exit presentation <kbd>F</kbd>
              </button>
            </div>
          )}

          <main className="main-content">
            {page === 'attendance' ? (
              <Upload key="attendance" kind="attendance" />
            ) : page === 'lecture' ? (
              <Upload key="lecture" kind="lecture" />
            ) : page === 'compare' ? (
              <Compare />
            ) : page === 'inspector' ? (
              <Inspector id={param} presenting={presenting} />
            ) : page === 'theory' ? (
              <Theory />
            ) : (
              <Dashboard />
            )}
          </main>
        </div>
      </div>
    </PresentationContext.Provider>
  );
}