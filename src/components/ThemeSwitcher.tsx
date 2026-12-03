import { useEffect, useRef, useState } from 'react';
import { THEME_LIST, THEMES, type ThemeId } from '../themes/themes.ts';
import { PaletteIcon } from './Icons.tsx';

interface ThemeSwitcherProps {
  themeId: ThemeId;
  onChange: (id: ThemeId) => void;
}

export function ThemeSwitcher({ themeId, onChange }: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const current = THEMES[themeId];

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className="theme-dropdown" ref={containerRef}>
      <button
        type="button"
        className="btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title="Switch Studio Theme"
      >
        <PaletteIcon size={15} />
        <span>{current.shortName}</span>
        <span className="theme-swatches" aria-hidden="true">
          {current.swatches.slice(2).map((color, idx) => (
            <span key={idx} className="theme-swatch-dot" style={{ backgroundColor: color }} />
          ))}
        </span>
      </button>

      {open && (
        <div className="theme-menu" role="listbox" aria-label="Theme selection">
          {THEME_LIST.map((theme) => {
            const active = theme.id === themeId;
            return (
              <button
                key={theme.id}
                type="button"
                role="option"
                aria-selected={active}
                className={`theme-option${active ? ' active' : ''}`}
                onClick={() => {
                  onChange(theme.id);
                  setOpen(false);
                }}
              >
                <span>{theme.name}</span>
                <span className="theme-swatches" aria-hidden="true">
                  {theme.swatches.map((color, idx) => (
                    <span
                      key={idx}
                      className="theme-swatch-dot"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
