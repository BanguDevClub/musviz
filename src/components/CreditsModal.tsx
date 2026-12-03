import { useEffect } from 'react';
import { SAMPLE_OFFICIAL_URL } from '../audio/sample-track.ts';
import { GitHubIcon, InfoIcon } from './Icons.tsx';

interface CreditsModalProps {
  open: boolean;
  onClose: () => void;
}

interface CreditEntry {
  name: string;
  license: string;
  role: string;
  url: string;
}

const OPEN_SOURCE_LIBRARIES: CreditEntry[] = [
  {
    name: 'Mediabunny',
    license: 'MPL-2.0',
    role: 'Pure TypeScript media toolkit for WebCodecs container demuxing, decoding, encoding, and muxing.',
    url: 'https://mediabunny.dev/',
  },
  {
    name: 'React & React DOM',
    license: 'MIT',
    role: 'Declarative UI runtime and concurrent component rendering.',
    url: 'https://react.dev/',
  },
  {
    name: 'Catppuccin Palettes',
    license: 'MIT',
    role: 'Official color palettes for Latte, Frappé, Macchiato, and Mocha themes.',
    url: 'https://catppuccin.com/',
  },
  {
    name: 'Vite, TypeScript, Vitest, ESLint & Prettier',
    license: 'MIT / Apache-2.0',
    role: 'Development bundler (Rolldown), strict static typing, V8 test coverage, linting, and formatting.',
    url: 'https://vite.dev/',
  },
];

export function CreditsModal({ open, onClose }: CreditsModalProps) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="credits-modal-title"
      >
        <div className="modal-header">
          <h2 id="credits-modal-title" className="modal-title">
            <InfoIcon size={18} />
            <span>Credits &amp; Open-Source Licenses</span>
          </h2>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="modal-body">
          <div className="credit-hero">
            <div className="credit-item-top">
              <strong>MusViz — Music Visualizer Studio</strong>
              <span className="brand-badge">MIT License • BanguDevClub</span>
            </div>
            <p className="credit-item-desc" style={{ margin: 0 }}>
              Created and maintained by <strong>BanguDevClub</strong> under the{' '}
              <strong>MIT License</strong>. Built with zero server dependencies for 100% client-side
              audio visualization and WebCodecs video exporting.
            </p>
            <div>
              <a
                href="https://github.com/BanguDevClub/musviz"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
              >
                <GitHubIcon size={14} />
                <span>github.com/BanguDevClub/musviz</span>
              </a>
            </div>
          </div>

          <div className="section-block">
            <h3 className="section-title">Sample Music &amp; Artwork</h3>
            <div className="credit-item">
              <div className="credit-item-top">
                <strong>Multifaros — &ldquo;The Factory&rdquo;</strong>
                <span className="pill pill-accent">CC BY 3.0 US</span>
              </div>
              <p className="credit-item-desc" style={{ margin: 0 }}>
                Bundled sample track (<em>Multifaros - The Factory.mp3</em>) and cover artwork (
                <em>The Factory.webp</em>) from the album <em>The Factory</em> (Chip Music),
                licensed under Creative Commons Attribution 3.0 United States.
              </p>
              <div className="chip-row" style={{ marginTop: '0.35rem' }}>
                <a
                  href={SAMPLE_OFFICIAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  Official Download (Free Music Archive)
                </a>
                <a
                  href="https://creativecommons.org/licenses/by/3.0/us/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  CC BY 3.0 US License
                </a>
              </div>
            </div>
          </div>

          <div className="section-block">
            <h3 className="section-title">Open-Source Libraries &amp; Resources</h3>
            <div className="credit-list">
              {OPEN_SOURCE_LIBRARIES.map((lib) => (
                <div key={lib.name} className="credit-item">
                  <div className="credit-item-top">
                    <a
                      href={lib.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="footer-link"
                    >
                      {lib.name}
                    </a>
                    <span className="pill">{lib.license}</span>
                  </div>
                  <span className="credit-item-desc">{lib.role}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
